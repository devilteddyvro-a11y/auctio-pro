import React, { useState, useEffect } from "react";
import {
  Eye, Radio, Users, Shield, Clock, Layers,
  Activity, CheckCircle2, XCircle, ArrowUpRight, Award,
  ChevronRight, Sparkles, ArrowLeftRight, Lock, ArrowRight,
  Copy, Check, Play, Pause, ShieldCheck, AlertOctagon, ArrowLeft, LogOut
} from "lucide-react";
import { PlayerSetsPanel } from "./PlayerSetsPanel";

export function SpectatorDashboard({
  room,
  hostUrls = null,
  teams = [],
  participants = [],
  trades = [],
  liveAuction = {},
  playerSets = [],
  activityLog = [],
  bids = [],
  mySessionId = null,
  onMoveToPlayer = null,
  onStartTrading = null,
  onAdvanceToRetention = null,
  onStartAuction = null,
  onTogglePauseAuction = null,
  onLeaveRoom = null,
  onAbandonRoom = null
}) {
  // "live" automatically tracks current room phase (LOBBY -> TRADING -> RETENTION -> AUCTION)
  const [activeTab, setActiveTab] = useState("live");
  const [inspectTeam, setInspectTeam] = useState(null);
  const [tradeFilter, setTradeFilter] = useState("ALL"); // "ALL" | "PENDING" | "ACCEPTED" | "REJECTED"
  const [copiedInvite, setCopiedInvite] = useState(false);

  const phase = room?.phase || "LOBBY";
  const isHost = Boolean(mySessionId && participants.find(p => p.session_id === mySessionId)?.is_host === 1);

  // Auto-return to "live" stage view whenever the room transitions to a new phase
  useEffect(() => {
    setActiveTab("live");
  }, [phase]);

  // Countdown timer for TRADING phase
  const [tradeTimeLeft, setTradeTimeLeft] = useState(0);
  useEffect(() => {
    if (!room?.phase_ends_at || phase !== "TRADING") {
      setTradeTimeLeft(0);
      return;
    }
    const updateClock = () => {
      const remaining = Math.max(0, Math.floor((room.phase_ends_at - Date.now()) / 1000));
      setTradeTimeLeft(remaining);
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, [room?.phase_ends_at, phase]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Live Auction fields
  const currentPlayer = liveAuction?.currentPlayer;
  const currentBid = liveAuction?.currentBid || currentPlayer?.base_price || 0.30;
  const highestBidderTeamId = liveAuction?.highestBidderTeamId;
  const timer = liveAuction?.timer ?? 10;
  const announcement =
    phase === "LOBBY"
      ? "Waiting for franchise owners to claim teams and host to launch the Pre-Auction Trade Window..."
      : phase === "TRADING"
        ? `Pre-Auction Trade Window is LIVE! Franchises are negotiating player swaps & cash deals (${trades.length} proposals).`
        : phase === "RETENTION"
          ? "Franchise Retention Phase is LIVE! Teams are locking up to 6 retained players before the auction begins."
          : liveAuction?.announcement || "Connecting to live auction feed...";

  const highestBidderTeam = teams.find(t => t.id === highestBidderTeamId);

  const currentPlayerBids = bids.filter(
    b => currentPlayer && (b.player_id === currentPlayer.player_id || b.player_id === currentPlayer.id)
  );

  // Room participant / spectator counts
  const spectatorCount = participants.filter(p => p.is_spectator === 1).length;
  const claimedTeams = teams.filter(t => t.claimed);
  const confirmedRetentionTeams = claimedTeams.filter(t => t.retentionConfirmed);
  const allRetentionsConfirmed = claimedTeams.length > 0 && confirmedRetentionTeams.length === claimedTeams.length;

  const isLocalOrigin = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  const inviteBase = isLocalOrigin
    ? (hostUrls?.publicUrl || hostUrls?.lanUrl || window.location.origin)
    : window.location.origin;
  const inviteUrl = `${inviteBase.replace(/\/+$/, "")}/?room=${room?.room_code || ""}`;

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  // Trade summary counts
  const pendingTradesCount = trades.filter(t => t.status === "PENDING").length;
  const acceptedTradesCount = trades.filter(t => t.status === "ACCEPTED").length;
  const rejectedOrExpiredCount = trades.filter(t => t.status === "REJECTED" || t.status === "EXPIRED").length;

  const filteredTrades = trades.filter(tr => {
    if (tradeFilter === "ALL") return true;
    if (tradeFilter === "REJECTED") return tr.status === "REJECTED" || tr.status === "EXPIRED";
    return tr.status === tradeFilter;
  });

  // Helper to resolve player names cleanly even if enriched array wasn't populated
  const getTradePlayerList = (playersList, fallbackIdsJson, teamObj) => {
    if (Array.isArray(playersList) && playersList.length > 0) {
      return playersList;
    }
    try {
      const ids = JSON.parse(fallbackIdsJson || "[]");
      return (teamObj?.squad || []).filter(p => ids.includes(p.id));
    } catch {
      return [];
    }
  };

  // Reusable Trades Broadcast Section
  const renderTradesBroadcast = () => (
    <div className="space-y-5">
      {/* Trade Window Banner */}
      <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <ArrowLeftRight className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-bold text-amber-400">
                Pre-Auction Trade Desk
              </span>
              {phase === "TRADING" ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse">
                  WINDOW OPEN
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                  WINDOW CLOSED
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
              Live Franchise Trade Proposals & Deals
            </h2>
            <p className="text-xs text-slate-400">
              Watch every trade offer, sender & receiver franchise, player swaps, cash adjustments, and real-time status.
            </p>
          </div>
        </div>

        {phase === "TRADING" && (
          <div className="px-4 py-2.5 rounded-2xl bg-slate-950/80 border border-amber-500/30 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Window Closes In</div>
            <div className="text-2xl font-black text-amber-400 font-mono">
              {formatTime(tradeTimeLeft)}
            </div>
          </div>
        )}
      </div>

      {/* Trade KPI Summary + Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 min-w-[280px]">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Total Trades</div>
            <div className="text-xl font-black text-white">{trades.length}</div>
          </div>
          <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-3">
            <div className="text-[11px] text-amber-400">Pending Offers</div>
            <div className="text-xl font-black text-amber-300">{pendingTradesCount}</div>
          </div>
          <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3">
            <div className="text-[11px] text-emerald-400">Accepted Deals</div>
            <div className="text-xl font-black text-emerald-300">{acceptedTradesCount}</div>
          </div>
          <div className="bg-rose-950/20 border border-rose-800/40 rounded-xl p-3">
            <div className="text-[11px] text-rose-400">Rejected / Expired</div>
            <div className="text-xl font-black text-rose-300">{rejectedOrExpiredCount}</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
          {["ALL", "PENDING", "ACCEPTED", "REJECTED"].map(statusKey => (
            <button
              key={statusKey}
              onClick={() => setTradeFilter(statusKey)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${tradeFilter === statusKey
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              {statusKey === "ALL" ? "All" : statusKey.charAt(0) + statusKey.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Trade Cards List */}
      {filteredTrades.length === 0 ? (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl py-16 px-4 text-center">
          <ArrowLeftRight className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-300">
            {trades.length === 0 ? "No Trade Proposals Yet" : "No trades match this filter"}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {phase === "TRADING"
              ? "As soon as a franchise proposes a trade, it will appear here instantaneously."
              : "No trades were recorded under this filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTrades.map(trade => {
            const sender = trade.fromTeam || teams.find(t => t.id === trade.from_team_id) || { short_name: trade.from_team_id, name: trade.from_team_id };
            const receiver = trade.toTeam || teams.find(t => t.id === trade.to_team_id) || { short_name: trade.to_team_id, name: trade.to_team_id };

            const offeredPlayers = getTradePlayerList(trade.offeredPlayers, trade.offered_player_ids, sender);
            const requestedPlayers = getTradePlayerList(trade.requestedPlayers, trade.requested_player_ids, receiver);

            let statusStyle = "bg-amber-500/15 text-amber-300 border-amber-500/40";
            let cardBorder = "border-amber-500/30 bg-slate-900";
            if (trade.status === "ACCEPTED") {
              statusStyle = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
              cardBorder = "border-emerald-500/40 bg-emerald-950/10";
            } else if (trade.status === "REJECTED") {
              statusStyle = "bg-rose-500/15 text-rose-300 border-rose-500/30";
              cardBorder = "border-slate-800 bg-slate-900/70";
            } else if (trade.status === "EXPIRED") {
              statusStyle = "bg-slate-800 text-slate-400 border-slate-700";
              cardBorder = "border-slate-800 bg-slate-900/50 opacity-75";
            }

            const createdTime = trade.created_at
              ? new Date(trade.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
              : "";

            return (
              <div key={trade.id} className={`rounded-2xl border p-4 shadow-lg space-y-3.5 transition ${cardBorder}`}>
                {/* Sender -> Receiver Header + Status */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    {/* Sender */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-sm">{sender.logo_text || "🏏"}</span>
                      <div>
                        <div className="text-xs font-extrabold text-white leading-tight">{sender.short_name}</div>
                        <div className="text-[9px] text-slate-400 uppercase">Sender</div>
                      </div>
                    </div>

                    <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />

                    {/* Receiver */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-sm">{receiver.logo_text || "🏏"}</span>
                      <div>
                        <div className="text-xs font-extrabold text-white leading-tight">{receiver.short_name}</div>
                        <div className="text-[9px] text-slate-400 uppercase">Receiver</div>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border inline-flex items-center gap-1 ${statusStyle}`}>
                      {trade.status === "PENDING" && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />}
                      {trade.status}
                    </span>
                    <div className="text-[10px] text-slate-500 font-mono mt-1">{createdTime}</div>
                  </div>
                </div>

                {/* Deal Breakdown: Offered vs Requested */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Sender Offers */}
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      {sender.short_name} Sends (To {receiver.short_name})
                    </div>
                    {offeredPlayers.length === 0 && (!trade.offered_cash || trade.offered_cash <= 0) ? (
                      <div className="text-slate-500 italic text-[11px]">No players/cash</div>
                    ) : (
                      <div className="space-y-1">
                        {offeredPlayers.map(p => (
                          <div key={p.id} className="flex items-center justify-between text-slate-200 font-medium">
                            <span className="truncate">
                              {p.name} {p.is_overseas === 1 ? "✈️" : ""}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-1">
                              ₹{Number(p.price || 0).toFixed(2)}Cr
                            </span>
                          </div>
                        ))}
                        {trade.offered_cash > 0 && (
                          <div className="pt-1 text-emerald-400 font-bold font-mono text-[11px]">
                            + ₹{Number(trade.offered_cash).toFixed(2)} Cr Cash
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Sender Requests */}
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      {receiver.short_name} Sends (To {sender.short_name})
                    </div>
                    {requestedPlayers.length === 0 && (!trade.requested_cash || trade.requested_cash <= 0) ? (
                      <div className="text-slate-500 italic text-[11px]">Cash-only / One-way deal</div>
                    ) : (
                      <div className="space-y-1">
                        {requestedPlayers.map(p => (
                          <div key={p.id} className="flex items-center justify-between text-slate-200 font-medium">
                            <span className="truncate">
                              {p.name} {p.is_overseas === 1 ? "✈️" : ""}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-1">
                              ₹{Number(p.price || 0).toFixed(2)}Cr
                            </span>
                          </div>
                        ))}
                        {trade.requested_cash > 0 && (
                          <div className="pt-1 text-emerald-400 font-bold font-mono text-[11px]">
                            + ₹{Number(trade.requested_cash).toFixed(2)} Cr Cash
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Owner Footnote */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>
                    Proposed by <strong className="text-slate-200">{sender.ownerName || sender.name}</strong>
                  </span>
                  <span>
                    To <strong className="text-slate-200">{receiver.ownerName || receiver.name}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Reusable Retentions Broadcast Section
  const renderRetentionsBroadcast = () => (
    <div className="space-y-5">
      {/* Retention Phase Header */}
      <div className="bg-slate-900 border border-purple-500/30 rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-bold text-purple-400">
                Official Franchise Retentions
              </span>
              {phase === "RETENTION" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 animate-pulse">
                  PHASE LIVE
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
              Franchise Retention Lists & Auction Purse Impact
            </h2>
            <p className="text-xs text-slate-400">
              Each franchise can retain up to 6 players (max 5 Capped + 1 Uncapped). Released players enter the Mega Auction Pool.
            </p>
          </div>
        </div>

        <div className="px-4 py-2.5 rounded-2xl bg-slate-950/80 border border-purple-500/30 text-center">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Teams Confirmed</div>
          <div className="text-2xl font-black text-emerald-400 font-mono">
            {confirmedRetentionTeams.length} / {claimedTeams.length || 10}
          </div>
        </div>
      </div>

      {/* 10 Franchise Retention Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {teams.map(team => {
          const isConfirmed = team.retentionConfirmed;
          const isClaimed = team.claimed;
          const squad = team.squad || [];
          const purseLeft = team.purse?.purse_remaining ?? 125.0;
          const deductions = team.purse?.contract_deductions ?? 0;

          // If auction already started/completed, only show players that were retained (or if in RETENTION and confirmed, squad IS retained players)
          const retainedPlayers =
            phase === "AUCTION" || phase === "COMPLETED"
              ? squad.filter(p => !p.auction_order)
              : isConfirmed
                ? squad
                : [];

          return (
            <div
              key={team.id}
              className={`rounded-2xl border p-4 shadow-lg flex flex-col justify-between transition ${isConfirmed
                  ? "bg-slate-900 border-emerald-500/40"
                  : isClaimed
                    ? "bg-slate-900 border-amber-500/30"
                    : "bg-slate-900/60 border-slate-800 opacity-80"
                }`}
            >
              <div>
                {/* Franchise Header */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-lg font-bold shrink-0"
                      style={{
                        backgroundColor: `${team.color}25`,
                        color: team.color,
                        border: `1px solid ${team.color}50`
                      }}
                    >
                      {team.logo_text || team.short_name}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-sm truncate">{team.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Owner: <strong className="text-slate-300">{team.ownerName || "Unclaimed"}</strong>
                      </div>
                    </div>
                  </div>

                  {isConfirmed || phase === "AUCTION" || phase === "COMPLETED" ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                      ✓ LOCKED
                    </span>
                  ) : isClaimed ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse shrink-0">
                      DECIDING...
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                      UNCLAIMED
                    </span>
                  )}
                </div>

                {/* Purse & Deductions */}
                <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                  <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Purse Remaining</span>
                    <span className="font-bold text-emerald-400 font-mono text-sm">
                      ₹{Number(purseLeft).toFixed(2)} Cr
                    </span>
                  </div>
                  <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Retention Cost</span>
                    <span className="font-bold text-amber-300 font-mono text-sm">
                      ₹{Number(deductions).toFixed(2)} Cr
                    </span>
                  </div>
                </div>

                {/* Retained Players List or Deciding Notice */}
                {isConfirmed || phase === "AUCTION" || phase === "COMPLETED" ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                      <span>Retained ({retainedPlayers.length}/6)</span>
                      <span className="text-slate-500">{team.releasedCount || 0} Released</span>
                    </div>
                    {retainedPlayers.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/60">
                        0 Players Retained (Full Purse Strategy)
                      </div>
                    ) : (
                      <div className="space-y-1 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                        {retainedPlayers.map(p => (
                          <div
                            key={p.id}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80 flex items-center justify-between text-xs"
                          >
                            <div className="truncate pr-2">
                              <span className="font-semibold text-white">{p.name}</span>{" "}
                              {p.is_overseas === 1 && <span className="text-[10px]">✈️</span>}
                              <span className="text-[10px] text-slate-400 block">{p.role}</span>
                            </div>
                            <span className="font-mono font-bold text-emerald-400 shrink-0 text-[11px]">
                              ₹{Number(p.price || 0).toFixed(2)} Cr
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-6 px-3 text-center rounded-xl bg-slate-950/50 border border-slate-800/70 space-y-1">
                    <Clock className="w-5 h-5 text-amber-400 mx-auto animate-pulse" />
                    <div className="text-xs font-semibold text-slate-300">
                      {isClaimed ? "Owner is selecting retentions..." : "No owner assigned"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Current pre-retention roster: {squad.length} players
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => setInspectTeam(team)}
                className="mt-3 w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition border border-slate-700/60"
              >
                Inspect Current Roster ({squad.length})
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  // Reusable Lobby Broadcast Section
  const renderLobbyBroadcast = () => (
    <div className="space-y-5">
      <div className="bg-slate-900 border border-purple-500/30 rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider font-bold text-purple-400 mb-1">
            Pre-Auction Lobby Live
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
            Waiting for Franchises to Claim Teams ({claimedTeams.length} / 10 Claimed)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Your screen will automatically switch to the Trade Window, Retentions, Live Bidding, and Final Squads as the host advances each phase!
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Owners</div>
            <div className="text-xl font-black text-amber-400">{claimedTeams.length}/10</div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Spectators</div>
            <div className="text-xl font-black text-purple-400">{spectatorCount}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {teams.map(team => (
          <div
            key={team.id}
            onClick={() => setInspectTeam(team)}
            className={`p-4 rounded-2xl border cursor-pointer transition ${team.claimed
                ? "bg-slate-900 border-emerald-500/40 hover:border-emerald-400"
                : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-2xl">{team.logo_text || "🏏"}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${team.claimed
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-slate-800 text-slate-400"
                  }`}
              >
                {team.claimed ? "CLAIMED" : "OPEN"}
              </span>
            </div>
            <div className="font-bold text-white text-sm">{team.short_name}</div>
            <div className="text-[11px] text-slate-400 truncate">{team.name}</div>
            <div className="mt-3 pt-2 border-t border-slate-800 text-[11px] text-slate-300 truncate">
              {team.claimed ? `👤 ${team.ownerName}` : "Awaiting Owner..."}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // Reusable Live Bidding Floor Section
  const renderBiddingBroadcast = () => (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Section A: Current Player on the Block (8 Cols) */}
      <div className="lg:col-span-8 space-y-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
          <div
            className="absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-20 pointer-events-none"
            style={{ backgroundColor: highestBidderTeam?.color || "#8B5CF6" }}
          />

          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className="relative shrink-0">
              <img
                src={currentPlayer?.image_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(currentPlayer?.name || "Player")}`}
                alt={currentPlayer?.name || "Auction Player"}
                className="w-32 h-32 md:w-40 md:h-40 rounded-2xl bg-slate-800 object-cover border-2 border-slate-700 shadow-xl"
              />
              {currentPlayer?.is_overseas === 1 && (
                <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-xs font-bold bg-sky-500 text-white shadow">
                  ✈️ Overseas
                </span>
              )}
              <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-amber-400 border border-slate-700 shadow shrink-0 whitespace-nowrap">
                {currentPlayer?.set_name || "Set 1: Marquee"} • #{currentPlayer?.set_order || 1}
              </span>
            </div>

            <div className="flex-1 text-center md:text-left min-w-0">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {currentPlayer?.role || "All-Rounder"}
                </span>
                <span className="text-xs text-slate-400">
                  {currentPlayer?.country || "India"}
                </span>
              </div>

              <h2 className="text-2xl md:text-3xl font-extrabold text-white truncate">
                {currentPlayer?.name || "Awaiting Next Player..."}
              </h2>

              <p className="text-xs text-slate-400 mt-1">
                Base Price: <strong className="text-white">₹{Number(currentPlayer?.base_price || 0.30).toFixed(2)} Cr</strong>
              </p>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-800">
                <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                  <div className="text-[11px] text-slate-400">Current Highest Bid</div>
                  <div className="text-xl font-black text-emerald-400">
                    ₹{currentBid.toFixed(2)} Cr
                  </div>
                </div>

                <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                  <div className="text-[11px] text-slate-400">Highest Bidding Team</div>
                  <div className="text-sm font-bold text-white truncate flex items-center justify-center md:justify-start gap-1.5 mt-1">
                    {highestBidderTeam ? (
                      <>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: highestBidderTeam.color }}
                        />
                        <span className="truncate">{highestBidderTeam.name}</span>
                      </>
                    ) : (
                      <span className="text-slate-500 font-normal">Opening base</span>
                    )}
                  </div>
                </div>

                <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-slate-400">Hammer Clock</div>
                  <div className={`text-xl font-black flex items-center justify-center md:justify-start gap-1 ${timer <= 3 ? "text-rose-400 animate-ping" : "text-amber-400"
                    }`}>
                    <Clock className="w-4 h-4" />
                    <span>{timer}s</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 p-2.5 rounded-xl bg-purple-950/30 border border-purple-800/30 flex items-center justify-between text-xs text-purple-300">
            <span className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-purple-400 shrink-0" />
              You are spectating live. Real-time bids and timer sync automatically.
            </span>
            <span className="text-slate-400 font-mono text-[11px]">
              Read-Only
            </span>
          </div>
        </div>

        {/* Section B: Live Bidding Stream */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              Live Bidding Action
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-normal">
                {currentPlayerBids.length} bids placed
              </span>
            </h3>
            <span className="text-xs text-slate-400">
              Highest: <strong className="text-emerald-400">₹{currentBid.toFixed(2)} Cr</strong>
            </span>
          </div>

          {highestBidderTeam && (
            <div
              className="mb-4 p-3.5 rounded-xl border flex items-center justify-between shadow-lg"
              style={{
                backgroundColor: `${highestBidderTeam.color}15`,
                borderColor: `${highestBidderTeam.color}60`
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">{highestBidderTeam.logo_text || "🏏"}</span>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> CURRENT HIGHEST BIDDER
                  </div>
                  <div className="font-extrabold text-white text-sm">
                    {highestBidderTeam.name} ({highestBidderTeam.short_name})
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-black text-emerald-400">
                  ₹{currentBid.toFixed(2)} Cr
                </div>
                <div className="text-[10px] text-slate-400">15s countdown on</div>
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {currentPlayerBids.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                No bids yet for this player. Clock running for 10 seconds.
              </div>
            ) : (
              currentPlayerBids.map((bid, idx) => {
                const isTopBid = idx === 0;
                const bidderTeam = teams.find(t => t.id === bid.team_id);

                return (
                  <div
                    key={bid.id || idx}
                    className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition ${isTopBid
                        ? "bg-slate-800/90 border-emerald-500/40 text-white font-medium"
                        : "bg-slate-950/40 border-slate-800/60 text-slate-400"
                      }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: bidderTeam?.color || "#cbd5e1" }}
                      />
                      <span className="font-bold text-slate-200">
                        {bidderTeam?.short_name || bid.team_id}
                      </span>
                      <span className="text-[11px] text-slate-400">placed bid</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono">
                      <span className="font-bold text-emerald-400">
                        ₹{Number(bid.bid_amount).toFixed(2)} Cr
                      </span>
                      {isTopBid && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/20 text-emerald-300 font-bold uppercase">
                          Leader
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Mini 10-Franchise Standings & Sets Peek (4 Cols) */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              Franchises & Purse
            </h3>
            <button
              onClick={() => setActiveTab("teams")}
              className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1 font-medium"
            >
              View All Squads <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
            {teams.map((t) => {
              const remainingPurse = t.purse?.purse_remaining ?? 125.0;
              const squadCount = t.squad?.length || 0;
              const overseas = t.overseasCount || 0;

              return (
                <div
                  key={t.id}
                  onClick={() => setInspectTeam(t)}
                  className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 cursor-pointer transition flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: t.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {t.short_name} - {t.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {squadCount} players ({overseas} OS)
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-bold text-emerald-400 font-mono">
                      ₹{Number(remainingPurse).toFixed(2)} Cr
                    </div>
                    <div className="text-[10px] text-slate-500">Purse Left</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              Auction Sets
            </h3>
            <button
              onClick={() => setActiveTab("sets")}
              className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 font-medium"
            >
              Open Sets Viewer <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {playerSets.filter(s => s.isCompleted).length} of {playerSets.length} sets completed. All players structured from Marquee to Accelerated.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => setActiveTab("sets")}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl transition text-center border border-slate-700"
            >
              Explore Complete Auction Sets
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation & Stage Progression Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-bold text-white text-base sm:text-lg tracking-wide">
                  TATA IPL 2027 Mega Auction
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping" />
                  Spectator Broadcast
                </span>
              </div>
              <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                <span>Room: <strong className="text-amber-400 font-mono">{room?.room_code || "LIVE"}</strong></span>
                <span>•</span>
                <span>Stage: <strong className="text-emerald-400 uppercase">{phase}</strong></span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs Across All Phases */}
          <div className="flex items-center flex-wrap justify-center bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs gap-1">
            <button
              onClick={() => setActiveTab("live")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "live"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Live Stage ({phase})
            </button>
            <button
              onClick={() => setActiveTab("trades")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "trades"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Trades
              {trades.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/20 text-amber-300 font-bold">
                  {trades.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("retentions")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "retentions"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Retentions
            </button>
            <button
              onClick={() => setActiveTab("sets")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "sets"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Player Sets
            </button>
            <button
              onClick={() => setActiveTab("teams")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "teams"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <Users className="w-3.5 h-3.5" />
              10 Franchises
            </button>
            <button
              onClick={() => setActiveTab("activity")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${activeTab === "activity"
                  ? "bg-purple-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
                }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Activity
            </button>
          </div>

          {/* Role / Leave / Host Header Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {phase === "LOBBY" && onMoveToPlayer && (
              <button
                onClick={onMoveToPlayer}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
                title="Return to team claiming screen to pick a franchise"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Switch to Player</span>
              </button>
            )}

            {onLeaveRoom && (
              <button
                onClick={() => {
                  const msg = isHost
                    ? "Are you sure you want to leave this room? Admin control will automatically pass to the next participant who joined after you (FCFS)."
                    : "Are you sure you want to leave this room?";
                  if (window.confirm(msg)) {
                    onLeaveRoom();
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
                title="Leave this room"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
                <span>Leave Room</span>
              </button>
            )}

            {isHost && onAbandonRoom && (
              <button
                onClick={() => {
                  if (window.confirm("⚠️ Are you sure you want to ABANDON this room?\n\nThis will immediately end the auction for ALL participants and return everyone to the home screen.")) {
                    onAbandonRoom();
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 hover:bg-rose-500/25 text-xs font-bold flex items-center gap-1.5 transition"
                title="End and abandon this room for everyone"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>Abandon</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Admin / Host Control Bar (So Admin in Spectator Mode retains full event control) */}
        {isHost && (
          <div className="bg-gradient-to-r from-amber-500/10 via-slate-900 to-purple-500/10 border border-amber-400/40 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shrink-0">
                Admin Host Controls
              </span>
              <div className="text-xs text-slate-300 truncate">
                {phase === "LOBBY" && "Share the invite link and launch Trading or Retentions when teams are ready."}
                {phase === "TRADING" && "Pre-Auction Trade Window is live. Advance to Retentions whenever ready."}
                {phase === "RETENTION" && (allRetentionsConfirmed
                  ? "All claimed franchises have locked retentions! Launch the live auction."
                  : `Waiting for ${claimedTeams.length - confirmedRetentionTeams.length} franchise(s) to confirm retentions.`)}
                {phase === "AUCTION" && "Automated Auctioneer is live. You are spectating & moderating."}
                {phase === "POST_AUCTION_TRADING" && "3-Minute Post-Auction Trade Window is live before Final Squads."}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {phase === "LOBBY" && (
                <>
                  <button
                    onClick={handleCopyInvite}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{copiedInvite ? "Copied Invite Link!" : "Copy Invite Link"}</span>
                  </button>
                  {onStartTrading && (
                    <button
                      onClick={onStartTrading}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Start Trading Window</span>
                    </button>
                  )}
                  {onAdvanceToRetention && (
                    <button
                      onClick={onAdvanceToRetention}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow transition"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Advance to Retentions</span>
                    </button>
                  )}
                </>
              )}

              {phase === "TRADING" && onAdvanceToRetention && (
                <button
                  onClick={onAdvanceToRetention}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Advance to Retentions</span>
                </button>
              )}

              {phase === "RETENTION" && onStartAuction && (
                <button
                  onClick={onStartAuction}
                  disabled={!allRetentionsConfirmed}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${allRetentionsConfirmed
                      ? "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg shadow-amber-500/25 animate-pulse"
                      : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                    }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{allRetentionsConfirmed ? "Launch Live Mega-Auction" : "Launch Auction (Locked Until All Confirm)"}</span>
                </button>
              )}

              {phase === "AUCTION" && onTogglePauseAuction && (
                <button
                  onClick={onTogglePauseAuction}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow transition ${liveAuction?.isPaused
                      ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 animate-pulse"
                      : "bg-amber-400 hover:bg-amber-300 text-slate-950"
                    }`}
                >
                  {liveAuction?.isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{liveAuction?.isPaused ? "Resume Auction" : "Pause Auction"}</span>
                </button>
              )}
            </div>
          </div>
        )}
        {/* Phase Progression Stepper + Live Announcer */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold shrink-0 text-[11px]">
              LIVE DESK
            </span>
            <span className="text-slate-200 truncate font-medium">
              {announcement}
            </span>
          </div>

          {/* Visual Stage Indicator */}
          <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold uppercase">
            {["LOBBY", "TRADING", "RETENTION", "AUCTION", "POST_AUCTION_TRADING", "COMPLETED"].map((step, i) => {
              const active = phase === step;
              return (
                <React.Fragment key={step}>
                  <span
                    className={`px-2 py-0.5 rounded ${active
                        ? "bg-amber-400 text-slate-950 shadow"
                        : "bg-slate-800/80 text-slate-500"
                      }`}
                  >
                    {step === "COMPLETED" ? "FINAL XI" : step === "POST_AUCTION_TRADING" ? "POST-TRADE" : step}
                  </span>
                  {i < 5 && <span className="text-slate-700">→</span>}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Active View Routing */}
        {activeTab === "live" && (
          <>
            {phase === "LOBBY" && renderLobbyBroadcast()}
            {phase === "TRADING" && renderTradesBroadcast()}
            {phase === "RETENTION" && renderRetentionsBroadcast()}
            {phase === "AUCTION" && renderBiddingBroadcast()}
            {phase === "POST_AUCTION_TRADING" && renderTradesBroadcast()}
          </>
        )}

        {activeTab === "trades" && renderTradesBroadcast()}
        {activeTab === "retentions" && renderRetentionsBroadcast()}

        {activeTab === "sets" && (
          <div className="h-[750px]">
            <PlayerSetsPanel
              playerSets={playerSets}
              currentPlayerId={currentPlayer?.id}
            />
          </div>
        )}

        {activeTab === "teams" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-white">All 10 IPL Franchises</h2>
              <p className="text-xs text-slate-400">Full squads, remaining purse, and overseas player breakdown</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {teams.map((team) => {
                const purseLeft = team.purse?.purse_remaining ?? 125.0;
                const squad = team.squad || [];
                const overseasCount = team.overseasCount || squad.filter(p => p.is_overseas === 1).length;

                return (
                  <div
                    key={team.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg hover:border-slate-700 transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg font-bold shadow"
                            style={{ backgroundColor: `${team.color}25`, color: team.color, border: `1px solid ${team.color}50` }}
                          >
                            {team.logo_text || team.short_name.slice(0, 2)}
                          </span>
                          <div>
                            <h3 className="font-bold text-white text-sm">{team.name}</h3>
                            <span className="text-[11px] text-slate-400 font-mono">
                              Owner: {team.ownerName || "Open"}
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-300">
                          {team.short_name}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                        <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[11px] text-slate-400 block">Purse Left</span>
                          <span className="font-bold text-emerald-400 text-sm font-mono">
                            ₹{Number(purseLeft).toFixed(2)} Cr
                          </span>
                        </div>
                        <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-[11px] text-slate-400 block">Squad Size</span>
                          <span className="font-bold text-white text-sm">
                            {squad.length} <span className="text-slate-400 font-normal">({overseasCount} OS)</span>
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 custom-scrollbar text-xs">
                        {squad.slice(0, 4).map(p => (
                          <div key={p.id} className="p-1.5 rounded bg-slate-950/40 flex items-center justify-between text-[11px]">
                            <span className="truncate text-slate-300 font-medium">{p.name}</span>
                            <span className="text-slate-400 shrink-0">₹{Number(p.price || 0.30).toFixed(2)} Cr</span>
                          </div>
                        ))}
                        {squad.length > 4 && (
                          <div className="text-center text-[10px] text-slate-500 italic">
                            + {squad.length - 4} more players
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => setInspectTeam(team)}
                      className="mt-4 w-full py-2 bg-slate-800 hover:bg-slate-700 text-purple-300 text-xs font-semibold rounded-xl transition border border-slate-700/60 flex items-center justify-center gap-1.5"
                    >
                      Inspect Complete Squad ({squad.length})
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "activity" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl max-w-4xl mx-auto">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-400" />
                  Chronological Auction & Trade Activity Feed
                </h3>
                <p className="text-xs text-slate-400">
                  Every trade proposal, trade outcome, retention lock, bid, and sale logged in real time
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
                {activityLog.length} Events Logged
              </span>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
              {activityLog.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs">
                  No activity events logged yet. Events appear automatically as trades, retentions, and bidding progress.
                </div>
              ) : (
                activityLog.map((event) => {
                  let badge = <Activity className="w-4 h-4 text-slate-400" />;
                  let title = "Event";
                  let detail = "";
                  let bgCard = "bg-slate-950/60 border-slate-800";

                  if (event.eventType === "AUCTION_SOLD") {
                    badge = <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
                    title = `SOLD: ${event.payload?.player?.name || "Player"}`;
                    detail = `Purchased by ${event.teamName || "Team"} for ₹${Number(event.payload?.price || 0).toFixed(2)} Cr${event.payload?.viaRTM ? " (RTM)" : ""}`;
                    bgCard = "bg-emerald-950/20 border-emerald-800/40 text-emerald-200";
                  } else if (event.eventType === "AUCTION_UNSOLD") {
                    badge = <XCircle className="w-4 h-4 text-rose-400" />;
                    title = `UNSOLD: ${event.payload?.player?.name || "Player"}`;
                    detail = "No franchise bids placed within the 10-second hammer countdown.";
                    bgCard = "bg-rose-950/20 border-rose-900/40 text-rose-200";
                  } else if (event.eventType === "BID_PLACED") {
                    badge = <ArrowUpRight className="w-4 h-4 text-amber-400" />;
                    title = `New Bid: ₹${Number(event.payload?.amount || 0).toFixed(2)} Cr`;
                    detail = `${event.payload?.teamName || "Franchise"} for ${event.payload?.player?.name || "Player"}`;
                    bgCard = "bg-slate-900 border-slate-800";
                  } else if (event.eventType === "SET_COMPLETED") {
                    badge = <Award className="w-4 h-4 text-purple-400" />;
                    title = `Set Completed: ${event.payload?.setName || "Auction Set"}`;
                    detail = "All players in this set have concluded. Moving to next set immediately.";
                    bgCard = "bg-purple-950/20 border-purple-800/40 text-purple-200";
                  } else if (event.eventType === "TRADE_PROPOSED") {
                    badge = <ArrowLeftRight className="w-4 h-4 text-amber-400" />;
                    title = `Trade Proposed: ${event.teamShortName || event.payload?.fromTeamId} → ${event.payload?.toTeamName || event.payload?.toTeamId}`;
                    detail = `Offered ${event.payload?.offeredCount || 0} player(s)${event.payload?.offeredCash ? ` + ₹${event.payload.offeredCash} Cr` : ""} for ${event.payload?.requestedCount || 0} player(s).`;
                    bgCard = "bg-amber-950/20 border-amber-800/40";
                  } else if (event.eventType === "TRADE_ACCEPTED") {
                    badge = <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
                    title = `Trade Accepted: ${event.payload?.fromTeamId} ⇄ ${event.teamShortName || event.payload?.toTeamId}`;
                    detail = `Official trade completed between ${event.payload?.fromTeamName || event.payload?.fromTeamId} and ${event.teamName || event.payload?.toTeamId}.`;
                    bgCard = "bg-emerald-950/20 border-emerald-800/40";
                  } else if (event.eventType === "TRADE_REJECTED") {
                    badge = <XCircle className="w-4 h-4 text-rose-400" />;
                    title = `Trade Rejected by ${event.teamShortName || event.payload?.toTeamId}`;
                    detail = `Proposal from ${event.payload?.fromTeamName || event.payload?.fromTeamId} was declined.`;
                    bgCard = "bg-rose-950/15 border-rose-900/40";
                  } else if (event.eventType === "RETENTION_CONFIRMED") {
                    badge = <Lock className="w-4 h-4 text-purple-400" />;
                    title = `Retentions Locked: ${event.teamName || event.actorTeamId}`;
                    detail = `Retained ${event.payload?.retainedCount || 0} player(s) (₹${Number(event.payload?.retainedCost || 0).toFixed(2)} Cr deducted) • Released ${event.payload?.releasedCount || 0}.`;
                    bgCard = "bg-purple-950/20 border-purple-800/40";
                  }

                  const timeStr = new Date(event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

                  return (
                    <div
                      key={event.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition ${bgCard}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
                          {badge}
                        </span>
                        <div>
                          <div className="font-bold text-white text-xs">{title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{detail}</div>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono shrink-0">
                        {timeStr}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modal: Team Squad Inspector */}
      {inspectTeam && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-3">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold"
                  style={{ backgroundColor: `${inspectTeam.color}30`, color: inspectTeam.color }}
                >
                  {inspectTeam.logo_text || inspectTeam.short_name}
                </span>
                <div>
                  <h3 className="font-bold text-white text-base">{inspectTeam.name} Squad</h3>
                  <p className="text-xs text-slate-400">
                    Purse Remaining: <strong className="text-emerald-400 font-mono">₹{Number(inspectTeam.purse?.purse_remaining ?? 125.0).toFixed(2)} Cr</strong> • {inspectTeam.squad?.length || 0} Players
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectTeam(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-2 flex-1 custom-scrollbar">
              {(!inspectTeam.squad || inspectTeam.squad.length === 0) ? (
                <div className="text-center py-12 text-slate-500 text-xs">
                  This team has no players in their squad right now.
                </div>
              ) : (
                inspectTeam.squad.map((player) => (
                  <div
                    key={player.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={player.image_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(player.name)}`}
                        alt={player.name}
                        className="w-9 h-9 rounded-full bg-slate-800 object-cover border border-slate-700"
                      />
                      <div>
                        <div className="font-semibold text-white flex items-center gap-1.5">
                          {player.name}
                          {player.is_overseas === 1 && <span className="text-[10px]">✈️</span>}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {player.role} • {player.country || "India"}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-emerald-400 font-mono">
                        ₹{Number(player.price || 0.30).toFixed(2)} Cr
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {player.orig_acq || "Squad"}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
