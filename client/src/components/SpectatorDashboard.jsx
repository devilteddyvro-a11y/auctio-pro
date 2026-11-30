import React, { useState } from "react";
import { 
  Eye, Radio, Users, Shield, Clock, DollarSign, Layers, 
  Activity, CheckCircle2, XCircle, ArrowUpRight, Award, 
  ChevronRight, Sparkles, MessageSquare
} from "lucide-react";
import { PlayerSetsPanel } from "./PlayerSetsPanel";

export function SpectatorDashboard({
  room,
  teams = [],
  liveAuction = {},
  playerSets = [],
  activityLog = [],
  bids = []
}) {
  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "sets" | "teams" | "activity"
  const [inspectTeam, setInspectTeam] = useState(null); // Selected team for squad inspector modal

  const currentPlayer = liveAuction?.currentPlayer;
  const currentBid = liveAuction?.currentBid || currentPlayer?.base_price || 0.30;
  const highestBidderTeamId = liveAuction?.highestBidderTeamId;
  const highestBidderTeamName = liveAuction?.highestBidderTeamName;
  const timer = liveAuction?.timer ?? 10;
  const auctionStatus = liveAuction?.status || "BIDDING";
  const announcement = liveAuction?.announcement || "Connecting to live auction feed...";

  const highestBidderTeam = teams.find(t => t.id === highestBidderTeamId);

  // Filter bids for the current player
  const currentPlayerBids = bids.filter(b => 
    currentPlayer && (b.player_id === currentPlayer.player_id || b.player_id === currentPlayer.id)
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation & Status Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-white text-base sm:text-lg tracking-wide">
                  TATA IPL 2027 Mega Auction
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping" />
                  Spectator Mode
                </span>
              </div>
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <span>Room Code: <strong className="text-amber-400 font-mono">{room?.room_code || "LIVE"}</strong></span>
                <span>•</span>
                <span className="text-emerald-400 flex items-center gap-1">
                  <Radio className="w-3 h-3 animate-pulse" /> Live Feed Active
                </span>
              </div>
            </div>
          </div>

          {/* Tab Selector */}
          <div className="flex items-center bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setActiveTab("overview")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${
                activeTab === "overview" 
                  ? "bg-purple-600 text-white shadow" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Live Auction
            </button>
            <button
              onClick={() => setActiveTab("sets")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${
                activeTab === "sets" 
                  ? "bg-purple-600 text-white shadow" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Player Sets
            </button>
            <button
              onClick={() => setActiveTab("teams")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${
                activeTab === "teams" 
                  ? "bg-purple-600 text-white shadow" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              10 Franchises
            </button>
            <button
              onClick={() => setActiveTab("activity")}
              className={`px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 ${
                activeTab === "activity" 
                  ? "bg-purple-600 text-white shadow" 
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Activity Feed
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Live Announcement Ticker */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold shrink-0 text-[11px]">
              OFFICIAL ANNOUNCER
            </span>
            <span className="text-slate-200 truncate font-medium">
              {announcement}
            </span>
          </div>
          <div className="shrink-0 text-slate-400 text-xs">
            Phase: <strong className="text-white">{room?.phase || "AUCTION"}</strong>
          </div>
        </div>

        {/* Tab 1: Live Auction Main Floor */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Section A: Current Player on the Block (8 Cols) */}
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
                {/* Background Accent Glow */}
                <div 
                  className="absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-20 pointer-events-none"
                  style={{ backgroundColor: highestBidderTeam?.color || "#8B5CF6" }}
                />

                <div className="flex flex-col md:flex-row items-center gap-6">
                  {/* Player Image & Badges */}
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

                  {/* Player Info & Live Status */}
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

                    {/* Live Bidding Metrics Banner */}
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
                        <div className={`text-xl font-black flex items-center justify-center md:justify-start gap-1 ${
                          timer <= 3 ? "text-rose-400 animate-ping" : "text-amber-400"
                        }`}>
                          <Clock className="w-4 h-4" />
                          <span>{timer}s</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Read-only Spectator Notice */}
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

              {/* Section B: Live Bidding Stream for Current Player */}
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

                {/* Pinned Current Highest Bidder Card */}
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

                {/* Chronological Bidding Log */}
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
                          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition ${
                            isTopBid 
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
                            <span className="text-[11px] text-slate-400">
                              placed bid
                            </span>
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
              {/* 10 Franchise Purse & Squad Snapshot */}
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

              {/* Player Sets Preview Card */}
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
        )}

        {/* Tab 2: Full Player Sets Interface */}
        {activeTab === "sets" && (
          <div className="h-[750px]">
            <PlayerSetsPanel 
              playerSets={playerSets}
              currentPlayerId={currentPlayer?.id}
            />
          </div>
        )}

        {/* Tab 3: Complete 10 Franchises View (Purse, Squads, Overseas) */}
        {activeTab === "teams" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">All 10 IPL Franchises</h2>
                <p className="text-xs text-slate-400">Full squads, remaining purse, and overseas player breakdown</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {teams.map((team) => {
                const purseLeft = team.purse?.purse_remaining ?? 125.0;
                const spent = team.purse?.auction_spent ?? 0.0;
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

                      {/* Financials & Squad Counts */}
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

                      {/* Mini Squad List Preview */}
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

        {/* Tab 4: Live Activity Feed */}
        {activeTab === "activity" && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl max-w-4xl mx-auto">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-400" />
                  Chronological Auction Activity Feed
                </h3>
                <p className="text-xs text-slate-400">
                  Every bid, sale, unsold result, and set completion logged in real-time
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
                {activityLog.length} Events Logged
              </span>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
              {activityLog.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs">
                  No activity events logged yet. Events appear automatically as the auction progresses.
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
                  }

                  const timeStr = new Date(event.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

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
            {/* Modal Header */}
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

            {/* Squad List */}
            <div className="p-5 overflow-y-auto space-y-2 flex-1 custom-scrollbar">
              {(!inspectTeam.squad || inspectTeam.squad.length === 0) ? (
                <div className="text-center py-12 text-slate-500 text-xs">
                  This team has no players in their squad yet.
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
                        {player.acquisition_type || "Squad"}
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
