import React, { useState, useEffect, useRef, useCallback } from "react";
import { socket, apiUrl, getOrCreateSessionId, getSavedUserName, saveUserName } from "./utils/socket";
import { Header } from "./components/Header";
import { LandingPage } from "./components/LandingPage";
import { Lobby } from "./components/Lobby";
import { TradeWindow } from "./components/TradeWindow";
import { RetentionStage } from "./components/RetentionStage";
import { LiveAuctionFloor } from "./components/LiveAuctionFloor";
import { SquadTransparencyModal } from "./components/SquadTransparencyModal";
import { GlobalChatBox } from "./components/GlobalChatBox";
import { FinalLineupBoard } from "./components/FinalLineupBoard";
import { SpectatorDashboard } from "./components/SpectatorDashboard";

function recomputeSetFlags(set) {
  const allDone = set.players.length > 0 && set.players.every(p => p.auctionStatus === "Sold" || p.auctionStatus === "Unsold");
  const hasActive = set.players.some(p => p.auctionStatus === "Currently Auctioning");
  const progress = allDone ? "Completed" : hasActive ? "Active" : "Upcoming";
  return {
    ...set,
    progress,
    isCompleted: allDone,
    isActive: hasActive,
    isUpcoming: !allDone && !hasActive
  };
}

export default function App() {
  const [sessionId] = useState(getOrCreateSessionId);
  const [userName, setUserName] = useState(getSavedUserName);
  const [roomData, setRoomData] = useState(null);
  const [liveAuction, setLiveAuction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [spectatorPrompt, setSpectatorPrompt] = useState(null);
  const [squadModalOpen, setSquadModalOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [socketConnected, setSocketConnected] = useState(socket.connected);

  // Track monotonic server state sequence, server clock offset, and active joined room per socket.id
  const seqRef = useRef(0);
  const clockOffsetRef = useRef(0);
  const activeRoomIdRef = useRef(localStorage.getItem("ipl_auction_room_id") || null);
  const joinedSocketKeyRef = useRef("");
  const resyncInFlightRef = useRef(false);

  // Parse room code from invite URL query string ?room=XYZ
  const [defaultRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("room") || "";
  });

  const updateClockOffset = useCallback((serverTime) => {
    if (typeof serverTime === "number" && serverTime > 0) {
      clockOffsetRef.current = serverTime - Date.now();
    }
  }, []);

  const applyFullRoomState = useCallback((data) => {
    if (!data || !data.room) return;
    if (typeof data.seq === "number") {
      seqRef.current = data.seq;
    }
    updateClockOffset(data.serverTime || data.liveAuction?.serverTime);
    activeRoomIdRef.current = data.room.id;
    setRoomData(data);
    if (data.liveAuction) {
      setLiveAuction(data.liveAuction);
    }
  }, [updateClockOffset]);

  // Authoritative full-state resync used ONLY on mount/refresh, reconnect gap, or out-of-sequence patch
  const resyncRoomState = useCallback((targetRoomId) => {
    const rId = targetRoomId || activeRoomIdRef.current;
    if (!rId || resyncInFlightRef.current) return Promise.resolve(null);
    resyncInFlightRef.current = true;
    return fetch(apiUrl(`/api/rooms/${rId}`))
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && data.room && data.room.phase !== "ENDED") {
          applyFullRoomState(data);
          return data;
        } else if (data === null) {
          localStorage.removeItem("ipl_auction_room_id");
          activeRoomIdRef.current = null;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        resyncInFlightRef.current = false;
      });
  }, [applyFullRoomState]);

  // Emit JOIN_ROOM at most once per (socket.id, roomId) connection lifecycle
  const emitJoinRoomOnce = useCallback((roomId, knownSeq) => {
    if (!roomId || !socket.connected) return;
    const key = `${socket.id || "pending"}:${roomId}`;
    if (joinedSocketKeyRef.current === key) return;
    joinedSocketKeyRef.current = key;
    socket.emit("JOIN_ROOM", {
      roomId,
      sessionId,
      knownSeq: typeof knownSeq === "number" ? knownSeq : (seqRef.current || undefined)
    });
  }, [sessionId]);

  // Initial page load / refresh recovery
  useEffect(() => {
    const savedRoomId = localStorage.getItem("ipl_auction_room_id");
    if (!savedRoomId) return;
    activeRoomIdRef.current = savedRoomId;

    // Fetch authoritative state once on mount, then subscribe socket without resending duplicate payload
    resyncRoomState(savedRoomId).then((data) => {
      if (data?.room?.id) {
        emitJoinRoomOnce(data.room.id, data.seq);
      }
    });
  }, [resyncRoomState, emitJoinRoomOnce]);

  // Socket Event Listeners (full state + differential patches)
  useEffect(() => {
    const verifySequence = (prevSeq, seq) => {
      if (typeof seq !== "number") return true;
      // Ignore duplicate/older sequence numbers
      if (seqRef.current > 0 && seq <= seqRef.current) return false;
      // Detect sequence gap -> fetch authoritative full state immediately
      if (seqRef.current > 0 && typeof prevSeq === "number" && prevSeq > seqRef.current) {
        resyncRoomState(activeRoomIdRef.current);
        return false;
      }
      seqRef.current = seq;
      return true;
    };

    const handleRoomStateUpdated = (state) => {
      applyFullRoomState(state);
    };

    const handleAuctionTick = (auctionState) => {
      if (!auctionState) return;
      updateClockOffset(auctionState.serverTime);
      setLiveAuction(auctionState);

      // Keep active player highlighted in PlayerSetsPanel without needing a full 160 KB room state broadcast
      const activeId = auctionState.currentPlayer?.id;
      if (activeId && auctionState.status === "BIDDING") {
        setRoomData(prev => {
          if (!prev || !Array.isArray(prev.playerSets)) return prev;
          let changed = false;
          const nextSets = prev.playerSets.map(set => {
            let setChanged = false;
            const nextPlayers = set.players.map(p => {
              if (p.id === activeId && p.auctionStatus !== "Currently Auctioning") {
                setChanged = true;
                changed = true;
                return { ...p, status: "UNDER_HAMMER", auctionStatus: "Currently Auctioning" };
              }
              if (p.id !== activeId && p.auctionStatus === "Currently Auctioning") {
                setChanged = true;
                changed = true;
                return { ...p, status: "AUCTION_POOL", auctionStatus: "Upcoming" };
              }
              return p;
            });
            return setChanged ? recomputeSetFlags({ ...set, players: nextPlayers }) : set;
          });
          return changed ? { ...prev, playerSets: nextSets } : prev;
        });
      }
    };

    const handleAuctionBidPatch = (patch) => {
      if (!patch || !verifySequence(patch.prevSeq, patch.seq)) return;
      updateClockOffset(patch.serverTime);

      setLiveAuction(prev => {
        if (!prev || (prev.currentPlayer && prev.currentPlayer.id !== patch.roomPlayerId)) {
          // Out of sync with active player -> resync full state
          resyncRoomState(activeRoomIdRef.current);
          return prev;
        }
        const existingBids = Array.isArray(prev.bids) ? prev.bids : [];
        const dedupedBids = patch.newBid
          ? [patch.newBid, ...existingBids.filter(b => b.id !== patch.newBid.id)]
          : existingBids;

        return {
          ...prev,
          currentBid: patch.currentBid,
          highestBidderTeamId: patch.highestBidderTeamId,
          highestBidderTeamName: patch.highestBidderTeamName,
          timer: patch.timer,
          deadlineAt: patch.deadlineAt,
          serverTime: patch.serverTime,
          status: patch.status,
          announcement: patch.announcement,
          bids: dedupedBids
        };
      });

      if (patch.newActivity) {
        setRoomData(prev => {
          if (!prev) return prev;
          const prevLog = Array.isArray(prev.activityLog) ? prev.activityLog : [];
          if (prevLog.some(e => e.id === patch.newActivity.id)) return prev;
          return {
            ...prev,
            seq: patch.seq,
            activityLog: [patch.newActivity, ...prevLog].slice(0, 40)
          };
        });
      }
    };

    const handleRoomPatch = (patch) => {
      if (!patch || !verifySequence(patch.prevSeq, patch.seq)) return;

      setRoomData(prev => {
        if (!prev) return prev;

        if (patch.type === "PARTICIPANT_JOINED" && patch.participant) {
          const exists = prev.participants.some(p => p.session_id === patch.participant.session_id);
          const nextParticipants = exists
            ? prev.participants.map(p => (p.session_id === patch.participant.session_id ? patch.participant : p))
            : [...prev.participants, patch.participant];
          return { ...prev, seq: patch.seq, participants: nextParticipants };
        }

        if ((patch.type === "TEAM_CLAIMED" || patch.type === "ROLE_UPDATED") && patch.participant) {
          const exists = prev.participants.some(p => p.session_id === patch.participant.session_id);
          const nextParticipants = exists
            ? prev.participants.map(p => (p.session_id === patch.participant.session_id ? patch.participant : p))
            : [...prev.participants, patch.participant];

          const nextTeams = prev.teams.map(team => {
            const claimedBy = nextParticipants.find(p => p.team_id === team.id);
            return {
              ...team,
              claimed: !!claimedBy,
              ownerName: claimedBy ? claimedBy.user_name : null,
              ownerSessionId: claimedBy ? claimedBy.session_id : null,
              retentionConfirmed: !!claimedBy && claimedBy.retention_confirmed === 1,
              hasVotedEndBidding: !!claimedBy && claimedBy.vote_end_bidding === 1
            };
          });

          const claimedParticipants = nextParticipants.filter(p => p.team_id !== null);
          const totalEligibleVoters = Math.max(1, claimedParticipants.length);
          const majorityNeeded = Math.floor(totalEligibleVoters / 2) + 1;
          const votedTeamIds = nextParticipants
            .filter(p => p.vote_end_bidding === 1 && p.team_id !== null)
            .map(p => p.team_id);

          return {
            ...prev,
            seq: patch.seq,
            participants: nextParticipants,
            teams: nextTeams,
            endBiddingVotes: {
              count: votedTeamIds.length,
              total: totalEligibleVoters,
              needed: majorityNeeded,
              votedTeamIds,
              isMajority: votedTeamIds.length >= majorityNeeded
            }
          };
        }

        if (patch.type === "VOTE_UPDATED") {
          const nextTeams = prev.teams.map(t =>
            t.id === patch.teamId ? { ...t, hasVotedEndBidding: patch.vote } : t
          );
          const nextParticipants = prev.participants.map(p =>
            p.team_id === patch.teamId ? { ...p, vote_end_bidding: patch.vote ? 1 : 0 } : p
          );
          return {
            ...prev,
            seq: patch.seq,
            teams: nextTeams,
            participants: nextParticipants,
            endBiddingVotes: patch.endBiddingVotes || prev.endBiddingVotes
          };
        }

        if (patch.type === "PLAYER_UNSOLD") {
          const nextSets = (prev.playerSets || []).map(set => {
            const hasPlayer = set.players.some(p => p.id === patch.roomPlayerId);
            if (!hasPlayer && set.setNumber !== patch.setNumber) return set;
            const nextPlayers = set.players.map(p =>
              p.id === patch.roomPlayerId
                ? { ...p, status: "UNSOLD", auctionStatus: "Unsold" }
                : p
            );
            return recomputeSetFlags({ ...set, players: nextPlayers });
          });

          const incomingActivities = Array.isArray(patch.newActivities) ? patch.newActivities : [];
          const prevLog = Array.isArray(prev.activityLog) ? prev.activityLog : [];
          const mergedLog = [
            ...incomingActivities.filter(a => !prevLog.some(e => e.id === a.id)),
            ...prevLog
          ].slice(0, 40);

          return {
            ...prev,
            seq: patch.seq,
            playerSets: nextSets,
            activityLog: mergedLog
          };
        }

        if (patch.type === "PLAYER_SOLD") {
          const nextTeams = prev.teams.map(team => {
            if (team.id !== patch.winningTeamId) return team;
            const existingSquad = Array.isArray(team.squad) ? team.squad : [];
            const nextSquad = patch.squadPlayer
              ? [...existingSquad.filter(s => s.id !== patch.squadPlayer.id), patch.squadPlayer]
              : existingSquad;
            return {
              ...team,
              squad: nextSquad,
              overseasCount: nextSquad.filter(s => s.is_overseas === 1).length,
              squadSize: nextSquad.length,
              isEligible: nextSquad.length >= 18,
              purse: patch.updatedPurse || team.purse
            };
          });

          const nextSets = (prev.playerSets || []).map(set => {
            const hasPlayer = set.players.some(p => p.id === patch.roomPlayerId);
            if (!hasPlayer && set.setNumber !== patch.setNumber) return set;
            const nextPlayers = set.players.map(p =>
              p.id === patch.roomPlayerId
                ? {
                    ...p,
                    status: "SQUAD",
                    auctionStatus: "Sold",
                    price: patch.price,
                    current_team_id: patch.winningTeamId,
                    winning_team_short: patch.winningTeamShort,
                    winning_team_name: patch.winningTeamName
                  }
                : p
            );
            return recomputeSetFlags({ ...set, players: nextPlayers });
          });

          const incomingActivities = Array.isArray(patch.newActivities) ? patch.newActivities : [];
          const prevLog = Array.isArray(prev.activityLog) ? prev.activityLog : [];
          const mergedLog = [
            ...incomingActivities.filter(a => !prevLog.some(e => e.id === a.id)),
            ...prevLog
          ].slice(0, 40);

          return {
            ...prev,
            seq: patch.seq,
            teams: nextTeams,
            playerSets: nextSets,
            activityLog: mergedLog
          };
        }

        return prev;
      });
    };

    const handleActionError = (err) => {
      alert(err);
    };

    const handleChatMessage = (msg) => {
      setChatMessages(prev => [...prev.slice(-49), msg]);
    };

    const clearLocalRoomSession = () => {
      localStorage.removeItem("ipl_auction_room_id");
      activeRoomIdRef.current = null;
      seqRef.current = 0;
      joinedSocketKeyRef.current = "";
      setRoomData(null);
      setLiveAuction(null);
      setChatMessages([]);
      window.history.replaceState({}, document.title, window.location.pathname);
    };

    const handleLeftRoom = () => {
      clearLocalRoomSession();
    };

    const handleRoomAbandoned = () => {
      clearLocalRoomSession();
      alert("The room admin has abandoned and ended the auction.");
    };

    socket.on("ROOM_STATE_UPDATED", handleRoomStateUpdated);
    socket.on("AUCTION_TICK", handleAuctionTick);
    socket.on("AUCTION_BID_PATCH", handleAuctionBidPatch);
    socket.on("ROOM_PATCH", handleRoomPatch);
    socket.on("ACTION_ERROR", handleActionError);
    socket.on("CHAT_MESSAGE", handleChatMessage);
    socket.on("LEFT_ROOM", handleLeftRoom);
    socket.on("ROOM_ABANDONED", handleRoomAbandoned);

    return () => {
      socket.off("ROOM_STATE_UPDATED", handleRoomStateUpdated);
      socket.off("AUCTION_TICK", handleAuctionTick);
      socket.off("AUCTION_BID_PATCH", handleAuctionBidPatch);
      socket.off("ROOM_PATCH", handleRoomPatch);
      socket.off("ACTION_ERROR", handleActionError);
      socket.off("CHAT_MESSAGE", handleChatMessage);
      socket.off("LEFT_ROOM", handleLeftRoom);
      socket.off("ROOM_ABANDONED", handleRoomAbandoned);
    };
  }, [applyFullRoomState, resyncRoomState, updateClockOffset]);

  // Smooth local countdown derived from server-provided deadlineAt (eliminates 1s server timer broadcasts)
  // Server remains strictly authoritative for SOLD / UNSOLD / RTM_CHECK transitions.
  useEffect(() => {
    const deadlineAt = liveAuction?.deadlineAt;
    const status = liveAuction?.status;
    if (liveAuction?.isPaused || !deadlineAt || (status !== "BIDDING" && status !== "RTM_CHECK")) return;

    const tickLocalClock = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const remainingSec = Math.max(0, Math.ceil((deadlineAt - serverNow) / 1000));

      setLiveAuction(prev => {
        if (!prev || prev.deadlineAt !== deadlineAt) return prev;
        if (prev.status === "RTM_CHECK") {
          return prev.rtmTimer === remainingSec ? prev : { ...prev, rtmTimer: remainingSec };
        }
        return prev.timer === remainingSec ? prev : { ...prev, timer: remainingSec };
      });
    };

    tickLocalClock();
    const interval = setInterval(tickLocalClock, 250);
    return () => clearInterval(interval);
  }, [liveAuction?.deadlineAt, liveAuction?.status]);

  // Socket connection lifecycle & automatic room rejoin on reconnect
  useEffect(() => {
    const handleConnect = () => {
      setSocketConnected(true);
      joinedSocketKeyRef.current = "";
      const activeRoomId = activeRoomIdRef.current || localStorage.getItem("ipl_auction_room_id");
      if (activeRoomId) {
        emitJoinRoomOnce(activeRoomId, seqRef.current || undefined);
      }
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
      joinedSocketKeyRef.current = "";
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    if (socket.connected) {
      setSocketConnected(true);
      const activeRoomId = activeRoomIdRef.current || localStorage.getItem("ipl_auction_room_id");
      if (activeRoomId) {
        emitJoinRoomOnce(activeRoomId, seqRef.current || undefined);
      }
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, [emitJoinRoomOnce]);

  // Disconnected-only fallback polling: zero periodic HTTP polling while Socket.io is connected!
  useEffect(() => {
    if (socketConnected) return;
    const activeRoomId = roomData?.room?.id || activeRoomIdRef.current;
    if (!activeRoomId) return;

    const interval = setInterval(() => {
      if (!socket.connected) {
        resyncRoomState(activeRoomId);
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [socketConnected, roomData?.room?.id, resyncRoomState]);

  // Handlers
  const handleCreateRoom = async (name) => {
    setLoading(true);
    setErrorMessage("");
    saveUserName(name);
    setUserName(name);

    try {
      const res = await fetch(apiUrl(`/api/rooms`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostName: name, sessionId })
      });
      const data = await res.json();
      if (data.roomId) {
        localStorage.setItem("ipl_auction_room_id", data.roomId);
        activeRoomIdRef.current = data.roomId;
        if (data.state) {
          applyFullRoomState(data.state);
          emitJoinRoomOnce(data.roomId, data.state.seq);
        } else {
          await resyncRoomState(data.roomId);
          emitJoinRoomOnce(data.roomId);
        }
      }
    } catch (err) {
      setErrorMessage("Failed to connect to server. Ensure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (code, name, isSpectator = false) => {
    setLoading(true);
    setErrorMessage("");
    setSpectatorPrompt(null);
    saveUserName(name);
    setUserName(name);

    try {
      const res = await fetch(apiUrl(`/api/rooms/join`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode: code, userName: name, sessionId, isSpectator })
      });
      const data = await res.json();
      if (!data.success) {
        if (data.canJoinAsSpectator && !isSpectator) {
          setSpectatorPrompt({
            roomCode: data.roomCode || code,
            userName: name,
            roomFull: Boolean(data.roomFull),
            message: data.error
          });
        } else {
          setErrorMessage(data.error || "Failed to join room.");
        }
        setLoading(false);
        return;
      }
      localStorage.setItem("ipl_auction_room_id", data.roomId);
      activeRoomIdRef.current = data.roomId;
      if (data.state) {
        applyFullRoomState(data.state);
        emitJoinRoomOnce(data.roomId, data.state.seq);
      } else {
        await resyncRoomState(data.roomId);
        emitJoinRoomOnce(data.roomId);
      }
    } catch (err) {
      setErrorMessage("Could not reach room. Check room code or server.");
    } finally {
      setLoading(false);
    }
  };

  const handleClaimTeam = (teamId) => {
    if (!roomData) return;
    socket.emit("CLAIM_TEAM", { roomId: roomData.room.id, sessionId, teamId });
  };

  const handleSetSpectatorMode = (spectator) => {
    if (!roomData) return;
    socket.emit("SET_SPECTATOR_MODE", { roomId: roomData.room.id, sessionId, isSpectator: spectator });
  };

  const handleStartTrading = () => {
    if (!roomData) return;
    socket.emit("START_TRADING", { roomId: roomData.room.id, sessionId });
  };

  const handleProposeTrade = (tradeData) => {
    if (!roomData) return;
    socket.emit("PROPOSE_TRADE", { roomId: roomData.room.id, sessionId, tradeData });
  };

  const handleRespondTrade = (tradeId, accept) => {
    if (!roomData) return;
    socket.emit("RESPOND_TRADE", { roomId: roomData.room.id, sessionId, tradeId, accept });
  };

  const handleEndTrading = () => {
    if (!roomData) return;
    socket.emit("ADVANCE_TO_RETENTION", { roomId: roomData.room.id, sessionId });
  };

  const handleEndPostAuctionTrading = () => {
    if (!roomData) return;
    socket.emit("END_POST_AUCTION_TRADING", { roomId: roomData.room.id, sessionId });
  };

  const handleSubmitRetention = (data) => {
    if (!roomData) return;
    socket.emit("SUBMIT_RETENTION", { roomId: roomData.room.id, sessionId, data });
  };

  const handleStartAuction = () => {
    if (!roomData) return;
    socket.emit("FINALIZE_RETENTION_START_AUCTION", { roomId: roomData.room.id, sessionId });
  };

  const handlePlaceBid = (teamId, teamName) => {
    if (!roomData) return;
    socket.emit("PLACE_BID", { roomId: roomData.room.id, sessionId, teamId, teamName });
  };

  const handleExerciseRTM = (teamId, teamName) => {
    if (!roomData) return;
    socket.emit("EXERCISE_RTM", { roomId: roomData.room.id, sessionId, teamId, teamName });
  };

  const handleDeclineRTM = (teamId) => {
    if (!roomData) return;
    socket.emit("DECLINE_RTM", { roomId: roomData.room.id, sessionId, teamId });
  };

  const handleResumeAuction = () => {
    if (!roomData) return;
    socket.emit("RESUME_AUCTION", { roomId: roomData.room.id, sessionId });
  };

  const handleSendChat = (text) => {
    if (!roomData || !text.trim()) return;
    socket.emit("SEND_CHAT", {
      roomId: roomData.room.id,
      sessionId,
      senderName: userName || "Owner",
      teamName: myTeam?.short_name || null,
      text
    });
  };

  const handleAbandonRoom = () => {
    if (!roomData) return;
    socket.emit("ABANDON_ROOM", { roomId: roomData.room.id, sessionId });
  };

  const handleLeaveRoom = () => {
    if (!roomData) return;
    socket.emit("LEAVE_ROOM", { roomId: roomData.room.id, sessionId });
    localStorage.removeItem("ipl_auction_room_id");
    activeRoomIdRef.current = null;
    seqRef.current = 0;
    joinedSocketKeyRef.current = "";
    setRoomData(null);
    setLiveAuction(null);
    setChatMessages([]);
    window.history.replaceState({}, document.title, window.location.pathname);
  };

  const handleTogglePauseAuction = () => {
    if (!roomData) return;
    const activeAuction = liveAuction || roomData.liveAuction;
    if (activeAuction?.isPaused) {
      socket.emit("RESUME_PAUSED_AUCTION", { roomId: roomData.room.id, sessionId });
    } else {
      socket.emit("PAUSE_AUCTION", { roomId: roomData.room.id, sessionId });
    }
  };

  const handleVoteEndBidding = (vote) => {
    if (!roomData) return;
    socket.emit("VOTE_END_BIDDING", { roomId: roomData.room.id, sessionId, vote });
  };

  const handleSubmitLineup = (lineupData) => {
    if (!roomData) return;
    socket.emit("SUBMIT_LINEUP", { roomId: roomData.room.id, sessionId, ...lineupData });
  };

  // Find user's claimed team
  const myParticipant = roomData?.participants?.find(p => p.session_id === sessionId);
  const myTeam = roomData?.teams?.find(t => t.id === myParticipant?.team_id);
  const isSpectator = Boolean(myParticipant?.is_spectator === 1);

  if (!roomData) {
    return (
      <LandingPage
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        loading={loading}
        defaultRoomCode={defaultRoomCode}
        errorMessage={errorMessage}
        spectatorPrompt={spectatorPrompt}
        onConfirmSpectatorJoin={() => spectatorPrompt && handleJoinRoom(spectatorPrompt.roomCode, spectatorPrompt.userName, true)}
        onDismissSpectatorPrompt={() => setSpectatorPrompt(null)}
      />
    );
  }

  const phase = roomData.room.phase;

  // Dedicated Spectator Route
  if (isSpectator) {
    if (phase === "COMPLETED" || phase === "LINEUP" || phase === "FINAL_SQUAD") {
      return (
        <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col">
          <FinalLineupBoard
            room={roomData.room}
            teams={roomData.teams}
            mySessionId={sessionId}
            userName={userName}
            isSpectator={true}
            onLeaveRoom={handleLeaveRoom}
            onSubmitLineup={() => {}}
          />
        </div>
      );
    }

    return (
      <SpectatorDashboard
        room={roomData.room}
        hostUrls={roomData.hostUrls}
        teams={roomData.teams}
        participants={roomData.participants || []}
        trades={roomData.trades || []}
        liveAuction={liveAuction || roomData.liveAuction}
        playerSets={roomData.playerSets || []}
        activityLog={roomData.activityLog || []}
        bids={(liveAuction || roomData.liveAuction)?.bids || []}
        mySessionId={sessionId}
        onMoveToPlayer={() => handleSetSpectatorMode(false)}
        onStartTrading={handleStartTrading}
        onAdvanceToRetention={handleEndTrading}
        onStartAuction={handleStartAuction}
        onTogglePauseAuction={handleTogglePauseAuction}
        onLeaveRoom={handleLeaveRoom}
        onAbandonRoom={handleAbandonRoom}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col">
      <Header
        room={roomData.room}
        hostUrls={roomData.hostUrls}
        participants={roomData.participants}
        mySessionId={sessionId}
        myTeam={myTeam}
        isAuctionPaused={Boolean((liveAuction || roomData.liveAuction)?.isPaused)}
        onTogglePauseAuction={handleTogglePauseAuction}
        onOpenSquadModal={() => setSquadModalOpen(true)}
        onLeaveRoom={handleLeaveRoom}
        onAbandonRoom={handleAbandonRoom}
      />

      <main className="flex-1">
        {phase === "LOBBY" && (
          <Lobby
            room={roomData.room}
            hostUrls={roomData.hostUrls}
            teams={roomData.teams}
            participants={roomData.participants}
            mySessionId={sessionId}
            onClaimTeam={handleClaimTeam}
            onMoveToSpectator={() => handleSetSpectatorMode(true)}
            onStartTrading={handleStartTrading}
            onAdvanceToRetention={handleEndTrading}
          />
        )}

        {phase === "TRADING" && (
          <TradeWindow
            room={roomData.room}
            teams={roomData.teams}
            participants={roomData.participants}
            trades={roomData.trades || []}
            mySessionId={sessionId}
            onProposeTrade={handleProposeTrade}
            onRespondTrade={handleRespondTrade}
            onEndTrading={handleEndTrading}
          />
        )}

        {phase === "RETENTION" && (
          <RetentionStage
            room={roomData.room}
            teams={roomData.teams}
            participants={roomData.participants}
            mySessionId={sessionId}
            onSubmitRetention={handleSubmitRetention}
            onStartAuction={handleStartAuction}
          />
        )}

        {phase === "AUCTION" && (
          <LiveAuctionFloor
            room={roomData.room}
            teams={roomData.teams}
            playerSets={roomData.playerSets || []}
            liveAuction={liveAuction || roomData.liveAuction}
            endBiddingVotes={roomData.endBiddingVotes}
            mySessionId={sessionId}
            userName={userName}
            chatMessages={chatMessages}
            onSendChat={handleSendChat}
            onPlaceBid={handlePlaceBid}
            onVoteEndBidding={handleVoteEndBidding}
            onExerciseRTM={handleExerciseRTM}
            onDeclineRTM={handleDeclineRTM}
            onResumeAuction={handleResumeAuction}
          />
        )}

        {phase === "POST_AUCTION_TRADING" && (
          <TradeWindow
            room={roomData.room}
            teams={roomData.teams}
            participants={roomData.participants}
            trades={roomData.trades || []}
            mySessionId={sessionId}
            onProposeTrade={handleProposeTrade}
            onRespondTrade={handleRespondTrade}
            onEndTrading={handleEndPostAuctionTrading}
          />
        )}

        {(phase === "COMPLETED" || phase === "LINEUP" || phase === "FINAL_SQUAD") && (
          <FinalLineupBoard
            room={roomData.room}
            teams={roomData.teams}
            mySessionId={sessionId}
            userName={userName}
            onSubmitLineup={handleSubmitLineup}
          />
        )}
      </main>

      <SquadTransparencyModal
        isOpen={squadModalOpen}
        onClose={() => setSquadModalOpen(false)}
        teams={roomData.teams}
        myTeamId={myTeam?.id}
      />

      {/* Universal Franchise Chat across all stages: Lobby, Trading, Retention, and Auction */}
      <GlobalChatBox
        chatMessages={chatMessages}
        onSendChat={handleSendChat}
        userName={userName}
        myTeam={myTeam}
        participants={roomData.participants}
      />
    </div>
  );
}
