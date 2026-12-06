import React, { useState } from "react";
import confetti from "canvas-confetti";
import {
  Trophy, Shield, Users, Check, AlertCircle, Sparkles, Edit3, Eye,
  Crown, Star, X, CheckCircle2, ChevronRight, AlertTriangle,
  GripVertical, ArrowUp, ArrowDown, Download, FileText, LogOut
} from "lucide-react";
import { ReviewBox } from "./ReviewBox";

// Exact 10 franchise layout sequence as drawn in user sketch:
// Row 1: CSK, RCB, MI, PBKS, RR
// Row 2: GT, LSG, SRH, DC, KKR
const ROW_1_TEAM_IDS = ["CSK", "RCB", "MI", "PBKS", "RR"];
const ROW_2_TEAM_IDS = ["GT", "LSG", "SRH", "DC", "KKR"];

export function FinalLineupBoard({
  room,
  teams = [],
  mySessionId,
  userName = "",
  isSpectator = false,
  onLeaveRoom = null,
  onSubmitLineup
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedXI, setSelectedXI] = useState([]); // Ordered array of 11 player IDs (Batting Order #1 to #11)
  const [captainId, setCaptainId] = useState(null);
  const [wicketkeeperId, setWicketkeeperId] = useState(null);
  const [selectedImpact, setSelectedImpact] = useState([]); // Array of 4 player IDs
  const [selectedSubs, setSelectedSubs] = useState([]); // Array of 2 player IDs
  const [validationError, setValidationError] = useState("");
  const [inspectSquadTeam, setInspectSquadTeam] = useState(null);

  // Drag-and-drop state inside builder modal
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [draggedPoolPlayerId, setDraggedPoolPlayerId] = useState(null);

  const myTeam = !isSpectator ? teams.find(t => t.ownerSessionId === mySessionId) : null;
  const mySquad = myTeam?.squad || [];
  const myLineup = myTeam?.lineup || null;
  const isEligible = mySquad.length >= 18;

  // Quick lookup for mySquad by player_id
  const mySquadMap = {};
  for (const p of mySquad) {
    mySquadMap[p.player_id] = p;
  }

  // Initialize or edit modal state
  const handleOpenBuilder = () => {
    if (!isEligible) {
      alert("Your squad has fewer than 18 players and is not eligible for squad selection.");
      return;
    }

    if (myLineup) {
      setSelectedXI(myLineup.playing_11_ids || []);
      setCaptainId(myLineup.captain_id || null);
      setWicketkeeperId(myLineup.wicketkeeper_id || null);
      setSelectedImpact(myLineup.impact_player_ids || []);
      setSelectedSubs(myLineup.substitute_ids || []);
    } else {
      // Auto-populate initial 11, 4 impact (max 1 OS), 2 subs with max 4 OS TOTAL across all 17 players
      const autoXI = [];
      let totalOs = 0;
      for (const p of mySquad) {
        if (autoXI.length >= 11) break;
        if (p.is_overseas === 1) {
          if (totalOs < 4) {
            autoXI.push(p.player_id);
            totalOs++;
          }
        } else {
          autoXI.push(p.player_id);
        }
      }
      for (const p of mySquad) {
        if (autoXI.length >= 11) break;
        if (!autoXI.includes(p.player_id)) {
          autoXI.push(p.player_id);
          if (p.is_overseas === 1) totalOs++;
        }
      }

      const remainingAfterXI = mySquad.filter(p => !autoXI.includes(p.player_id));
      const autoImpact = [];
      let impactOs = 0;
      for (const p of remainingAfterXI) {
        if (autoImpact.length >= 4) break;
        if (p.is_overseas === 1) {
          if (impactOs < 1 && totalOs < 4) {
            autoImpact.push(p.player_id);
            impactOs++;
            totalOs++;
          }
        } else {
          autoImpact.push(p.player_id);
        }
      }
      for (const p of remainingAfterXI) {
        if (autoImpact.length >= 4) break;
        if (!autoImpact.includes(p.player_id)) {
          autoImpact.push(p.player_id);
          if (p.is_overseas === 1) totalOs++;
        }
      }

      const remainingAfterImpact = remainingAfterXI.filter(p => !autoImpact.includes(p.player_id));
      const autoSubs = [];
      for (const p of remainingAfterImpact) {
        if (autoSubs.length >= 2) break;
        if (p.is_overseas === 1) {
          if (totalOs < 4) {
            autoSubs.push(p.player_id);
            totalOs++;
          }
        } else {
          autoSubs.push(p.player_id);
        }
      }
      for (const p of remainingAfterImpact) {
        if (autoSubs.length >= 2) break;
        if (!autoSubs.includes(p.player_id)) autoSubs.push(p.player_id);
      }

      const defaultWK = mySquad.find(p => autoXI.includes(p.player_id) && p.role === "Wicketkeeper")?.player_id || autoXI[0];
      const defaultC = autoXI.find(id => id !== defaultWK) || autoXI[0];

      setSelectedXI(autoXI);
      setSelectedImpact(autoImpact);
      setSelectedSubs(autoSubs);
      setCaptainId(defaultC);
      setWicketkeeperId(defaultWK);
    }

    setValidationError("");
    setModalOpen(true);
  };

  // Reorder helper for Batting Order array
  const reorderBattingOrder = (fromIndex, toIndex) => {
    if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
    if (toIndex < 0 || toIndex >= selectedXI.length) return;
    setSelectedXI(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  // Drag handlers for Batting Order rows inside Builder Modal
  const handleBattingDragStart = (e, index) => {
    setDraggedIdx(index);
    setDraggedPoolPlayerId(null);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const handleBattingDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIdx !== index) {
      setDragOverIdx(index);
    }
  };

  const handleBattingDrop = (e, dropIndex) => {
    e.preventDefault();
    // Case A: Reordering within Playing XI
    if (draggedIdx !== null) {
      reorderBattingOrder(draggedIdx, dropIndex);
    }
    // Case B: Dragging a player from Squad Pool directly into a batting slot
    else if (draggedPoolPlayerId) {
      if (selectedXI.includes(draggedPoolPlayerId)) {
        const existingIdx = selectedXI.indexOf(draggedPoolPlayerId);
        reorderBattingOrder(existingIdx, dropIndex);
      } else {
        if (selectedImpact.includes(draggedPoolPlayerId) || selectedSubs.includes(draggedPoolPlayerId)) {
          setValidationError("Player is already in Impact or Substitutes. Remove them first.");
        } else if (selectedXI.length >= 11) {
          setValidationError("Playing XI is full (11 players). Remove one before inserting.");
        } else {
          setValidationError("");
          setSelectedXI(prev => {
            const updated = [...prev];
            updated.splice(dropIndex, 0, draggedPoolPlayerId);
            return updated;
          });
        }
      }
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
    setDraggedPoolPlayerId(null);
  };

  const handleBattingDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
    setDraggedPoolPlayerId(null);
  };

  // Direct live reorder on the owner's published TeamLineupCard
  const handleQuickReorderPublishedXI = (newPlaying11Ids) => {
    if (!myTeam || !myLineup) return;
    onSubmitLineup({
      teamId: myTeam.id,
      playing11Ids: newPlaying11Ids,
      captainId: myLineup.captain_id,
      wicketkeeperId: myLineup.wicketkeeper_id,
      impactPlayerIds: myLineup.impact_player_ids || [],
      substituteIds: myLineup.substitute_ids || []
    });
  };

  // Toggle selection helpers
  const getTotalSelectedOS = () => {
    const allIds = [...selectedXI, ...selectedImpact, ...selectedSubs];
    return mySquad.filter(p => allIds.includes(p.player_id) && p.is_overseas === 1).length;
  };

  const toggleXI = (playerId) => {
    setValidationError("");
    if (selectedXI.includes(playerId)) {
      setSelectedXI(prev => prev.filter(id => id !== playerId));
      if (captainId === playerId) setCaptainId(null);
      if (wicketkeeperId === playerId) setWicketkeeperId(null);
    } else {
      if (selectedXI.length >= 11) {
        setValidationError("Playing XI is full (11 players). Deselect one first.");
        return;
      }
      if (selectedImpact.includes(playerId) || selectedSubs.includes(playerId)) {
        setValidationError("Player is already selected as an Impact or Substitute player.");
        return;
      }
      const candidate = mySquadMap[playerId];
      if (candidate?.is_overseas === 1 && getTotalSelectedOS() >= 4) {
        setValidationError("Maximum 4 overseas players allowed across the entire 17-player lineup (11 + 4 + 2).");
        return;
      }
      setSelectedXI(prev => [...prev, playerId]);
    }
  };

  const toggleImpact = (playerId) => {
    setValidationError("");
    if (selectedImpact.includes(playerId)) {
      setSelectedImpact(prev => prev.filter(id => id !== playerId));
    } else {
      if (selectedImpact.length >= 4) {
        setValidationError("Impact players list is full (4 players). Deselect one first.");
        return;
      }
      if (selectedXI.includes(playerId) || selectedSubs.includes(playerId)) {
        setValidationError("Player is already selected in Playing XI or Substitutes.");
        return;
      }
      const candidate = mySquadMap[playerId];
      const currentImpactOS = mySquad.filter(p => selectedImpact.includes(p.player_id) && p.is_overseas === 1).length;
      if (candidate?.is_overseas === 1 && currentImpactOS >= 1) {
        setValidationError("Impact Players can contain only 1 overseas player (1/1 already selected).");
        return;
      }
      if (candidate?.is_overseas === 1 && getTotalSelectedOS() >= 4) {
        setValidationError("Maximum 4 overseas players allowed across the entire 17-player lineup (11 + 4 + 2).");
        return;
      }
      setSelectedImpact(prev => [...prev, playerId]);
    }
  };

  const toggleSub = (playerId) => {
    setValidationError("");
    if (selectedSubs.includes(playerId)) {
      setSelectedSubs(prev => prev.filter(id => id !== playerId));
    } else {
      if (selectedSubs.length >= 2) {
        setValidationError("Substitutes list is full (2 players). Deselect one first.");
        return;
      }
      if (selectedXI.includes(playerId) || selectedImpact.includes(playerId)) {
        setValidationError("Player is already selected in Playing XI or Impact list.");
        return;
      }
      const candidate = mySquadMap[playerId];
      if (candidate?.is_overseas === 1 && getTotalSelectedOS() >= 4) {
        setValidationError("Maximum 4 overseas players allowed across the entire 17-player lineup (11 + 4 + 2).");
        return;
      }
      setSelectedSubs(prev => [...prev, playerId]);
    }
  };

  // Validate and submit
  const handleSaveLineup = () => {
    if (selectedXI.length !== 11) {
      setValidationError("You must select exactly 11 players for your Playing XI.");
      return;
    }

    const overseasInXI = mySquad.filter(p => selectedXI.includes(p.player_id) && p.is_overseas === 1).length;
    if (overseasInXI > 4) {
      setValidationError(`Maximum 4 overseas players allowed in Playing XI. Currently selected: ${overseasInXI}`);
      return;
    }

    if (!captainId || !selectedXI.includes(captainId)) {
      setValidationError("You must designate a Captain (C) from your Playing XI.");
      return;
    }

    if (!wicketkeeperId || !selectedXI.includes(wicketkeeperId)) {
      setValidationError("You must designate a Wicketkeeper (WK) from your Playing XI.");
      return;
    }

    if (selectedImpact.length !== 4) {
      setValidationError("You must select exactly 4 Impact Players.");
      return;
    }

    const overseasInImpact = mySquad.filter(p => selectedImpact.includes(p.player_id) && p.is_overseas === 1).length;
    if (overseasInImpact > 1) {
      setValidationError(`Maximum 1 overseas player allowed in Impact Players. Currently selected: ${overseasInImpact}`);
      return;
    }

    if (selectedSubs.length !== 2) {
      setValidationError("You must select exactly 2 Substitutes.");
      return;
    }

    const totalOverseas = getTotalSelectedOS();
    if (totalOverseas > 4) {
      setValidationError(`Maximum 4 overseas players allowed across the entire 17-player lineup (11 + 4 + 2). Currently selected: ${totalOverseas}`);
      return;
    }

    onSubmitLineup({
      teamId: myTeam.id,
      playing11Ids: selectedXI,
      captainId,
      wicketkeeperId,
      impactPlayerIds: selectedImpact,
      substituteIds: selectedSubs
    });

    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.6 }
    });

    setModalOpen(false);
  };

  // Helper to get ordered list of teams for a row
  const getTeamsForRow = (teamIds) => {
    return teamIds.map(id => teams.find(t => t.id === id) || { id, name: id, short_name: id, squad: [] });
  };

  const row1Teams = getTeamsForRow(ROW_1_TEAM_IDS);
  const row2Teams = getTeamsForRow(ROW_2_TEAM_IDS);

  const publishedCount = teams.filter(t => t.lineup).length;

  // Build ordered export rows for all 10 teams (full squad, batting order #1-#11, impact, subs, reserves, role)
  const buildOrderedTeamExport = () => {
    const orderedTeamIds = [...ROW_1_TEAM_IDS, ...ROW_2_TEAM_IDS];
    const orderedTeams = orderedTeamIds
      .map(id => teams.find(t => t.id === id))
      .filter(Boolean);
    for (const t of teams) {
      if (!orderedTeams.some(ot => ot.id === t.id)) orderedTeams.push(t);
    }

    return orderedTeams.map(team => {
      const squad = team.squad || [];
      const lineup = team.lineup || null;
      const squadByPlayerId = {};
      for (const p of squad) {
        squadByPlayerId[p.player_id] = p;
      }

      const rows = [];
      const usedIds = new Set();

      if (lineup) {
        (lineup.playing_11_ids || []).forEach((pid, idx) => {
          const p = squadByPlayerId[pid];
          if (!p) return;
          usedIds.add(pid);
          const tags = [];
          if (lineup.captain_id === pid) tags.push("C");
          if (lineup.wicketkeeper_id === pid) tags.push("WK");
          rows.push({
            teamShort: team.short_name,
            teamName: team.name,
            owner: team.ownerName || "AI Franchise",
            battingOrder: idx + 1,
            slotCategory: "Playing XI",
            playerName: p.name,
            role: p.role,
            designation: tags.join(" & "),
            overseas: p.is_overseas === 1 ? "Overseas" : "India",
            priceCr: Number(p.price || 0).toFixed(2)
          });
        });

        (lineup.impact_player_ids || []).forEach((pid, idx) => {
          const p = squadByPlayerId[pid];
          if (!p) return;
          usedIds.add(pid);
          rows.push({
            teamShort: team.short_name,
            teamName: team.name,
            owner: team.ownerName || "AI Franchise",
            battingOrder: `Impact ${idx + 1}`,
            slotCategory: "Impact Player",
            playerName: p.name,
            role: p.role,
            designation: "",
            overseas: p.is_overseas === 1 ? "Overseas" : "India",
            priceCr: Number(p.price || 0).toFixed(2)
          });
        });

        (lineup.substitute_ids || []).forEach((pid, idx) => {
          const p = squadByPlayerId[pid];
          if (!p) return;
          usedIds.add(pid);
          rows.push({
            teamShort: team.short_name,
            teamName: team.name,
            owner: team.ownerName || "AI Franchise",
            battingOrder: `Sub ${idx + 1}`,
            slotCategory: "Substitute",
            playerName: p.name,
            role: p.role,
            designation: "",
            overseas: p.is_overseas === 1 ? "Overseas" : "India",
            priceCr: Number(p.price || 0).toFixed(2)
          });
        });
      }

      let extraNum = rows.length + 1;
      for (const p of squad) {
        if (usedIds.has(p.player_id)) continue;
        rows.push({
          teamShort: team.short_name,
          teamName: team.name,
          owner: team.ownerName || "AI Franchise",
          battingOrder: lineup ? `Reserve ${extraNum}` : extraNum,
          slotCategory: lineup ? "Reserve Squad" : (squad.length >= 18 ? "Squad (Lineup Pending)" : "Squad (<18 Ineligible)"),
          playerName: p.name,
          role: p.role,
          designation: "",
          overseas: p.is_overseas === 1 ? "Overseas" : "India",
          priceCr: Number(p.price || 0).toFixed(2)
        });
        extraNum++;
      }

      return { team, rows };
    });
  };

  const triggerFileDownload = (content, mimeType, filename) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const csvCell = (val) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };

  const handleDownloadCSV = () => {
    const exported = buildOrderedTeamExport();
    const header = [
      "Team",
      "Team Name",
      "Owner",
      "Batting Order / Slot",
      "Category",
      "Player Name",
      "Role",
      "Designation",
      "Origin",
      "Price (Cr)"
    ];
    const lines = [header.map(csvCell).join(",")];
    for (const { rows } of exported) {
      for (const r of rows) {
        lines.push([
          r.teamShort,
          r.teamName,
          r.owner,
          r.battingOrder,
          r.slotCategory,
          r.playerName,
          r.role,
          r.designation,
          r.overseas,
          r.priceCr
        ].map(csvCell).join(","));
      }
    }
    const code = room?.room_code || "IPL2027";
    triggerFileDownload("\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8;", `IPL_Squads_${code}.csv`);
  };

  const handleDownloadTXT = () => {
    const exported = buildOrderedTeamExport();
    const code = room?.room_code || "IPL2027";
    const out = [
      `====================================================================`,
      `TATA IPL 2027 MEGA AUCTION - ALL 10 TEAMS SQUADS & BATTING ORDERS`,
      `Room Code: ${code}   |   Exported: ${new Date().toLocaleString()}`,
      `====================================================================`,
      ""
    ];

    for (const { team, rows } of exported) {
      const squadLen = (team.squad || []).length;
      const statusText = squadLen < 18
        ? `Ineligible (${squadLen} players)`
        : team.lineup
        ? `Lineup Published (${squadLen} players)`
        : `Lineup Pending (${squadLen} players)`;

      out.push(`--------------------------------------------------------------------`);
      out.push(`${team.short_name} - ${team.name} | Owner: ${team.ownerName || "AI Franchise"} | ${statusText}`);
      out.push(`--------------------------------------------------------------------`);

      if (rows.length === 0) {
        out.push("  (No players in squad)");
      } else {
        for (const r of rows) {
          const orderStr = String(r.battingOrder).padEnd(11, " ");
          const catStr = `[${r.slotCategory}]`.padEnd(16, " ");
          const desigStr = r.designation ? ` (${r.designation})` : "";
          const osStr = r.overseas === "Overseas" ? " [OS]" : "";
          out.push(`  ${orderStr} ${catStr} ${r.playerName}${desigStr}${osStr} — ${r.role} (₹${r.priceCr} Cr)`);
        }
      }
      out.push("");
    }

    triggerFileDownload(out.join("\r\n"), "text/plain;charset=utf-8;", `IPL_Squads_${code}.txt`);
  };

  return (
    <div className="max-w-[1700px] mx-auto px-4 py-6 space-y-6">
      {/* Top Banner: Stage Title & User Action */}
      <div className="bg-gradient-to-r from-[#0b101e] via-[#0f172a] to-[#0b101e] border-2 border-amber-400/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-wrap items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/20 text-xs font-semibold">
                <Trophy className="w-3.5 h-3.5" />
                <span>Official IPL 2027 Roster Board</span>
              </div>
              {isSpectator && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold uppercase tracking-wider">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Spectator Mode • Final Teams Live</span>
                </div>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white font-teko tracking-wide uppercase">
              Final Team Lineups & Batting Orders
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Auction concluded! Franchises with 18+ players publish their official Starting XI in exact batting order (#1 to #11),
              4 Impact Players, and 2 Substitutes.
              {myTeam && myLineup && " Tip: Drag & drop players directly on your card or in the builder to adjust batting order!"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2 bg-slate-900 border border-slate-700/80 rounded-2xl text-center">
              <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Lineups Published</div>
              <div className="text-xl font-black text-amber-400 font-teko">
                {publishedCount} / {teams.length}
              </div>
            </div>

            {/* Download All 10 Teams Squads (Available to Host, Spectators & Players) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCSV}
                className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow"
                title="Download all 10 teams squads, batting order & roles as CSV"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>Download CSV</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTXT}
                className="px-4 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow"
                title="Download all 10 teams squads, batting order & roles as TXT"
              >
                <FileText className="w-4 h-4 text-sky-400" />
                <span>Download TXT</span>
              </button>

              {isSpectator && onLeaveRoom && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Are you sure you want to leave this room?")) {
                      onLeaveRoom();
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow"
                >
                  <LogOut className="w-4 h-4 text-slate-400" />
                  <span>Leave Room</span>
                </button>
              )}
            </div>

            {myTeam && (
              isEligible ? (
                <button
                  onClick={handleOpenBuilder}
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 font-extrabold text-sm shadow-xl shadow-amber-500/20 active:scale-95 transition flex items-center gap-2 uppercase tracking-wider font-teko text-lg"
                >
                  {myLineup ? <Edit3 className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                  <span>{myLineup ? `Edit ${myTeam.short_name} Lineup & Batting Order` : `Post Your Playing 17 (${myTeam.short_name})`}</span>
                </button>
              ) : (
                <div className="px-4 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <span>Your squad has {mySquad.length}/18 players (Ineligible)</span>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* 10 FRANCHISES DISPLAY GRID (Hand-drawn layout): 2 Rows of 5 Columns */}
      <div className="space-y-6">
        {/* ROW 1: CSK, RCB, MI, PBKS, RR */}
        <div>
          <div className="text-xs font-bold text-amber-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span>Franchises: CSK • RCB • MI • PBKS • RR</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch">
            {row1Teams.map(team => (
              <TeamLineupCard
                key={team.id}
                team={team}
                isMyTeam={team.id === myTeam?.id}
                onOpenBuilder={handleOpenBuilder}
                onReorderPublishedXI={team.id === myTeam?.id ? handleQuickReorderPublishedXI : null}
                onInspectFullSquad={() => setInspectSquadTeam(team)}
              />
            ))}
          </div>
        </div>

        {/* ROW 2: GT, LSG, SRH, DC, KKR */}
        <div>
          <div className="text-xs font-bold text-sky-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span>Franchises: GT • LSG • SRH • DC • KKR</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch">
            {row2Teams.map(team => (
              <TeamLineupCard
                key={team.id}
                team={team}
                isMyTeam={team.id === myTeam?.id}
                onOpenBuilder={handleOpenBuilder}
                onReorderPublishedXI={team.id === myTeam?.id ? handleQuickReorderPublishedXI : null}
                onInspectFullSquad={() => setInspectSquadTeam(team)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* End-of-Auction Review & Rating Section */}
      <div className="max-w-2xl mx-auto pt-4">
        <ReviewBox source="end" userName={userName} roomCode={room?.room_code} />
      </div>

      {/* INTERACTIVE LINEUP & DRAG-AND-DROP BATTING ORDER BUILDER MODAL */}
      {modalOpen && myTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#0b101e] border-2 border-amber-400/40 rounded-3xl max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-[#0f172a] to-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-xl">
                  {myTeam.logo_text || "🏏"}
                </div>
                <div>
                  <h3 className="text-xl font-black text-white font-teko uppercase tracking-wide">
                    Build Official Lineup & Batting Order — {myTeam.name}
                  </h3>
                  <div className="text-xs text-slate-400">
                    Select 11 starters on the left, then <strong className="text-amber-300">drag & drop</strong> on the right to set your exact Batting Order (#1 to #11)
                  </div>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Validation Banner if any */}
            {validationError && (
              <div className="mx-6 mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Selection Status Ticker */}
            <div className="px-6 py-3 bg-slate-900/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <span className={`font-bold ${selectedXI.length === 11 ? "text-emerald-400" : "text-amber-400"}`}>
                  Playing XI: {selectedXI.length} / 11
                </span>
                <span className="text-slate-400">•</span>
                <span className={`font-bold ${
                  getTotalSelectedOS() <= 4
                    ? "text-sky-400"
                    : "text-rose-400"
                }`}>
                  Total OS (11+4+2): {getTotalSelectedOS()} / 4 Max
                </span>
                <span className="text-slate-400">•</span>
                <span className={`font-bold ${selectedImpact.length === 4 ? "text-emerald-400" : "text-purple-400"}`}>
                  Impact: {selectedImpact.length} / 4
                </span>
                <span className="text-slate-400">•</span>
                <span className={`font-bold ${
                  mySquad.filter(p => selectedImpact.includes(p.player_id) && p.is_overseas === 1).length <= 1
                    ? "text-purple-300"
                    : "text-rose-400"
                }`}>
                  Impact OS: {mySquad.filter(p => selectedImpact.includes(p.player_id) && p.is_overseas === 1).length} / 1 Max
                </span>
                <span className="text-slate-400">•</span>
                <span className={`font-bold ${selectedSubs.length === 2 ? "text-emerald-400" : "text-slate-300"}`}>
                  Subs: {selectedSubs.length} / 2
                </span>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-slate-400">Roles:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${captainId ? "bg-amber-400/20 text-amber-300" : "bg-slate-800 text-slate-500"}`}>
                  👑 Captain: {mySquadMap[captainId]?.name || "Not set"}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${wicketkeeperId ? "bg-sky-400/20 text-sky-300" : "bg-slate-800 text-slate-500"}`}>
                  🧤 WK: {mySquadMap[wicketkeeperId]?.name || "Not set"}
                </span>
              </div>
            </div>

            {/* 2-Column Interactive Workspace */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* LEFT COLUMN (7 Cols): Full Squad Pool Selection */}
              <div className="lg:col-span-7 flex flex-col space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    1. Squad Pool ({mySquad.length} Players) — Select XI, Impact & Subs
                  </h4>
                  <span className="text-[11px] text-slate-500">Click buttons or drag to XI</span>
                </div>

                <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1 custom-scrollbar">
                  {mySquad.map((player) => {
                    const xiPosition = selectedXI.indexOf(player.player_id);
                    const inXI = xiPosition !== -1;
                    const inImpact = selectedImpact.includes(player.player_id);
                    const inSubs = selectedSubs.includes(player.player_id);

                    return (
                      <div
                        key={player.player_id}
                        draggable={!inImpact && !inSubs}
                        onDragStart={() => {
                          setDraggedPoolPlayerId(player.player_id);
                          setDraggedIdx(null);
                        }}
                        onDragEnd={handleBattingDragEnd}
                        className={`p-2.5 rounded-2xl border transition flex flex-wrap items-center justify-between gap-2 ${
                          inXI
                            ? "bg-amber-500/10 border-amber-400/50"
                            : inImpact
                            ? "bg-purple-500/10 border-purple-500/40"
                            : inSubs
                            ? "bg-sky-500/10 border-sky-500/40"
                            : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        {/* Player Info */}
                        <div className="flex items-center gap-2.5 min-w-[190px]">
                          <div className="w-8 h-8 rounded-xl bg-slate-800 flex items-center justify-center text-sm shadow shrink-0">
                            {inXI ? (
                              <span className="text-xs font-black text-amber-400 font-mono">#{xiPosition + 1}</span>
                            ) : (
                              player.role === "Batter" ? "🏏" : player.role === "Bowler" ? "🎯" : player.role === "Wicketkeeper" ? "🧤" : "⚡"
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                              <span className="truncate">{player.name}</span>
                              {player.is_overseas === 1 && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 font-mono shrink-0">
                                  ✈️ OS
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {player.role} • ₹{player.price?.toFixed(2)} Cr
                            </div>
                          </div>
                        </div>

                        {/* Slot Assignment Buttons */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleXI(player.player_id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition ${
                              inXI
                                ? "bg-amber-400 text-slate-950 shadow"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {inXI ? `✓ XI (#${xiPosition + 1})` : "+ XI"}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleImpact(player.player_id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition ${
                              inImpact
                                ? "bg-purple-500 text-white shadow"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {inImpact ? "✓ Impact" : "+ Impact"}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSub(player.player_id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition ${
                              inSubs
                                ? "bg-sky-500 text-slate-950 shadow"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {inSubs ? "✓ Sub" : "+ Sub"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT COLUMN (5 Cols): Drag-and-Drop Batting Order (#1 to #11) */}
              <div className="lg:col-span-5 flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <GripVertical className="w-4 h-4" />
                    <span>2. Batting Order (Drag & Drop #1–#11)</span>
                  </h4>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {selectedXI.length}/11 Starters
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-slate-950/80 border border-amber-500/30 space-y-1.5 max-h-[52vh] overflow-y-auto custom-scrollbar">
                  {selectedXI.length === 0 ? (
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleBattingDrop(e, 0)}
                      className="py-14 px-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl"
                    >
                      Select players with <strong className="text-amber-400">+ XI</strong> on the left or drag them here to build your batting order.
                    </div>
                  ) : (
                    selectedXI.map((playerId, idx) => {
                      const player = mySquadMap[playerId];
                      if (!player) return null;
                      const isC = captainId === playerId;
                      const isWK = wicketkeeperId === playerId;
                      const isDraggingThis = draggedIdx === idx;
                      const isDropTarget = dragOverIdx === idx && draggedIdx !== idx;

                      return (
                        <div
                          key={playerId}
                          draggable
                          onDragStart={(e) => handleBattingDragStart(e, idx)}
                          onDragOver={(e) => handleBattingDragOver(e, idx)}
                          onDrop={(e) => handleBattingDrop(e, idx)}
                          onDragEnd={handleBattingDragEnd}
                          className={`p-2 rounded-xl border flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none transition ${
                            isDraggingThis
                              ? "opacity-40 border-amber-400 bg-amber-500/10"
                              : isDropTarget
                              ? "border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/50 scale-[1.01]"
                              : "bg-slate-900 border-slate-800 hover:border-amber-500/40"
                          }`}
                        >
                          {/* Drag Handle + Batting Number + Name */}
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-4 h-4 text-slate-500 hover:text-amber-400 shrink-0" />
                            <span className="w-6 h-6 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                                <span className="truncate">{player.name}</span>
                                {player.is_overseas === 1 && <span className="text-[10px] shrink-0">✈️</span>}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {idx <= 1 ? "Opener" : idx <= 4 ? "Middle Order" : idx <= 6 ? "Finisher / AR" : "Tail / Bowler"} • {player.role}
                              </div>
                            </div>
                          </div>

                          {/* C / WK Badges + Up/Down Touch Controls + Remove */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCaptainId(isC ? null : playerId)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black transition ${
                                isC
                                  ? "bg-amber-400 text-slate-950 shadow"
                                  : "bg-slate-800 text-slate-400 hover:text-amber-300"
                              }`}
                              title="Designate Captain (C)"
                            >
                              C
                            </button>
                            <button
                              type="button"
                              onClick={() => setWicketkeeperId(isWK ? null : playerId)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black transition ${
                                isWK
                                  ? "bg-sky-400 text-slate-950 shadow"
                                  : "bg-slate-800 text-slate-400 hover:text-sky-300"
                              }`}
                              title="Designate Wicketkeeper (WK)"
                            >
                              WK
                            </button>

                            {/* Mobile / Touch Up & Down fallback buttons */}
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => reorderBattingOrder(idx, idx - 1)}
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                              title="Move Up in Batting Order"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === selectedXI.length - 1}
                              onClick={() => reorderBattingOrder(idx, idx + 1)}
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                              title="Move Down in Batting Order"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleXI(playerId)}
                              className="p-1 rounded bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                              title="Remove from XI"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-[#0a0f1d] border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                Drag players in the right panel (or tap ↑/↓) to set your exact #1–#11 batting order before publishing.
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveLineup}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 active:scale-95 transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Publish Lineup & Batting Order</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL SQUAD INSPECTOR MODAL (Accessible to both Participants & Spectators) */}
      {inspectSquadTeam && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{inspectSquadTeam.logo_text || "🏏"}</span>
                <div>
                  <h3 className="font-bold text-white text-base">{inspectSquadTeam.name} — Full Squad</h3>
                  <p className="text-xs text-slate-400">
                    {inspectSquadTeam.squad?.length || 0} Total Players • Purse Left: ₹{Number(inspectSquadTeam.purse?.purse_remaining ?? 0).toFixed(2)} Cr
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectSquadTeam(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              >
                ✕
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2 flex-1 custom-scrollbar">
              {(inspectSquadTeam.squad || []).map(p => (
                <div key={p.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {p.name} {p.is_overseas === 1 ? "✈️" : ""}
                    </div>
                    <div className="text-[11px] text-slate-400">{p.role} • {p.country}</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-400">
                    ₹{Number(p.price || 0.30).toFixed(2)} Cr
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// INDIVIDUAL TEAM COLUMN CARD (Matches User Sketch + Supports Live Drag-and-Drop Batting Order for Team Owner)
function TeamLineupCard({ team, isMyTeam, onOpenBuilder, onReorderPublishedXI, onInspectFullSquad }) {
  const squad = team.squad || [];
  const lineup = team.lineup || null;
  const isEligible = squad.length >= 18;

  const [cardDragIdx, setCardDragIdx] = useState(null);
  const [cardDragOverIdx, setCardDragOverIdx] = useState(null);

  // Resolve player objects
  const squadMap = {};
  for (const p of squad) {
    squadMap[p.player_id] = p;
  }

  const playing11Ids = lineup?.playing_11_ids || [];
  const playing11Players = playing11Ids.map(id => squadMap[id]).filter(Boolean);
  const impactPlayers = lineup?.impact_player_ids?.map(id => squadMap[id]).filter(Boolean) || [];
  const substitutePlayers = lineup?.substitute_ids?.map(id => squadMap[id]).filter(Boolean) || [];

  const canDragCardRows = Boolean(isMyTeam && onReorderPublishedXI && playing11Ids.length === 11);

  const handleCardDrop = (e, dropIdx) => {
    e.preventDefault();
    if (!canDragCardRows || cardDragIdx === null || cardDragIdx === dropIdx) {
      setCardDragIdx(null);
      setCardDragOverIdx(null);
      return;
    }
    const reordered = [...playing11Ids];
    const [moved] = reordered.splice(cardDragIdx, 1);
    reordered.splice(dropIdx, 0, moved);
    setCardDragIdx(null);
    setCardDragOverIdx(null);
    onReorderPublishedXI(reordered);
  };

  return (
    <div
      className={`rounded-3xl border flex flex-col justify-between overflow-hidden shadow-xl transition-all duration-300 ${
        isMyTeam
          ? "bg-[#0d1527] border-amber-400 ring-2 ring-amber-400/30"
          : "bg-[#0b101e] border-slate-800/90 hover:border-slate-700"
      }`}
    >
      {/* Team Header */}
      <div className="p-4 border-b border-slate-800/80 bg-gradient-to-b from-slate-900/90 to-transparent">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-slate-800/90 border border-slate-700/80 flex items-center justify-center text-xl shadow-inner">
              {team.logo_text || "🏏"}
            </div>
            <div>
              <div className="text-xl font-black text-white font-teko uppercase leading-none">
                {team.short_name}
              </div>
              <div className="text-[10px] text-slate-400 truncate max-w-[130px]">
                {team.name}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onInspectFullSquad}
            title="Click to inspect full squad"
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold transition hover:scale-105 ${
              isEligible ? "bg-slate-800 hover:bg-slate-700 text-slate-300" : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
            }`}
          >
            {squad.length} Players
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
          <span>Owner: <strong className="text-slate-200">{team.ownerName || "AI Franchise"}</strong></span>
          {isMyTeam && (
            <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-bold text-[9px]">
              YOU
            </span>
          )}
        </div>
      </div>

      {/* Body: Player List or Ineligible Banner */}
      <div className="p-3.5 flex-1 flex flex-col justify-between text-xs space-y-3">
        {!isEligible ? (
          <div className="py-10 px-3 text-center rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-2">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="text-xs font-bold text-rose-300 uppercase tracking-wider">
              Not Eligible
            </div>
            <p className="text-[11px] text-slate-400">
              Squad size is only {squad.length} players. Minimum 18 required for squad selection.
            </p>
          </div>
        ) : lineup ? (
          <div className="space-y-3">
            {/* Playing XI Batting Order List */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1.5 flex items-center justify-between">
                <span>Batting Order XI {canDragCardRows ? "(Drag)" : "(11)"}</span>
                <span className="text-slate-500 font-mono text-[9px]">
                  OS: {playing11Players.filter(p => p.is_overseas === 1).length}/4
                </span>
              </div>

              <div className="space-y-1">
                {playing11Players.map((player, idx) => {
                  const isC = lineup.captain_id === player.player_id;
                  const isWK = lineup.wicketkeeper_id === player.player_id;
                  const isCardDropTarget = canDragCardRows && cardDragOverIdx === idx && cardDragIdx !== idx;

                  return (
                    <div
                      key={player.player_id}
                      draggable={canDragCardRows}
                      onDragStart={() => canDragCardRows && setCardDragIdx(idx)}
                      onDragOver={(e) => {
                        if (!canDragCardRows) return;
                        e.preventDefault();
                        if (cardDragOverIdx !== idx) setCardDragOverIdx(idx);
                      }}
                      onDrop={(e) => handleCardDrop(e, idx)}
                      onDragEnd={() => {
                        setCardDragIdx(null);
                        setCardDragOverIdx(null);
                      }}
                      className={`px-2 py-1 rounded-lg border flex items-center justify-between text-[11px] transition ${
                        canDragCardRows ? "cursor-grab active:cursor-grabbing select-none" : ""
                      } ${
                        isCardDropTarget
                          ? "bg-amber-500/20 border-amber-400 ring-1 ring-amber-400"
                          : "bg-slate-900/80 border-slate-800/80"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {canDragCardRows && (
                          <GripVertical className="w-3 h-3 text-slate-500 shrink-0" />
                        )}
                        <span className="text-[9px] font-mono text-amber-400/90 font-bold w-3.5">{idx + 1}.</span>
                        <span className="text-slate-100 font-medium truncate">{player.name}</span>
                        {player.is_overseas === 1 && (
                          <span className="text-[8px] text-sky-400">✈️</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isC && (
                          <span className="px-1 py-0.2 rounded bg-amber-400 text-slate-950 font-black text-[9px] leading-tight">
                            C
                          </span>
                        )}
                        {isWK && (
                          <span className="px-1 py-0.2 rounded bg-sky-400 text-slate-950 font-black text-[9px] leading-tight">
                            WK
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Impact Players (4) */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-purple-400 mb-1">
                Impact Players (4)
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                {impactPlayers.map(player => (
                  <div key={player.player_id} className="p-1 rounded bg-purple-500/10 border border-purple-500/20 truncate text-slate-200">
                    {player.name} {player.is_overseas === 1 ? "✈️" : ""}
                  </div>
                ))}
              </div>
            </div>

            {/* Substitutes (2) */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Substitutes (2)
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                {substitutePlayers.map(player => (
                  <div key={player.player_id} className="p-1 rounded bg-slate-800/70 border border-slate-700/60 truncate text-slate-300">
                    {player.name}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 px-3 text-center rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-2">
            <Sparkles className="w-6 h-6 text-slate-500 mx-auto animate-pulse" />
            <div className="text-xs font-semibold text-slate-300">
              {isMyTeam ? "You haven't posted your 11 yet" : "Drafting Lineup..."}
            </div>
            <p className="text-[10px] text-slate-500">
              {isMyTeam ? "Pick 11 starting players, set batting order, 4 impact, and 2 substitutes." : "Waiting for owner to publish official team."}
            </p>
            {isMyTeam && (
              <button
                onClick={onOpenBuilder}
                className="mt-2 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition shadow"
              >
                Create Lineup Now
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-900/40 text-center">
        {lineup ? (
          <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Lineup Official & Published</span>
          </span>
        ) : isEligible ? (
          <span className="text-[10px] text-amber-400/80 font-mono">
            Lineup Pending
          </span>
        ) : (
          <span className="text-[10px] text-rose-400 font-mono">
            Disqualified
          </span>
        )}
      </div>
    </div>
  );
}
