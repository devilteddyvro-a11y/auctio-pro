import React, { useState, useMemo } from "react";
import { 
  Layers, ChevronDown, ChevronUp, CheckCircle, Radio, Clock, 
  Search, Shield, Star, DollarSign, UserCheck, XCircle
} from "lucide-react";

export function PlayerSetsPanel({
  playerSets = [],
  currentPlayerId = null,
  isModal = false,
  onClose = null
}) {
  const [searchTerm, setSearchTerm] = useState("");
  // Track expanded sets (default: expand active set or first set)
  const [expandedSets, setExpandedSets] = useState(() => {
    const initial = {};
    playerSets.forEach((s) => {
      if (s.isActive || s.setNumber === 1) {
        initial[s.setNumber] = true;
      }
    });
    return initial;
  });

  const toggleSet = (setNumber) => {
    setExpandedSets(prev => ({
      ...prev,
      [setNumber]: !prev[setNumber]
    }));
  };

  const expandAll = () => {
    const all = {};
    playerSets.forEach(s => { all[s.setNumber] = true; });
    setExpandedSets(all);
  };

  const collapseAll = () => {
    setExpandedSets({});
  };

  // Filtered sets based on search term
  const filteredSets = useMemo(() => {
    if (!searchTerm.trim()) return playerSets;
    const term = searchTerm.toLowerCase();
    return playerSets.map(set => {
      const matchingPlayers = set.players.filter(p => 
        p.name.toLowerCase().includes(term) ||
        p.role.toLowerCase().includes(term) ||
        (p.country && p.country.toLowerCase().includes(term)) ||
        (p.winning_team_name && p.winning_team_name.toLowerCase().includes(term))
      );
      return {
        ...set,
        players: matchingPlayers,
        hasMatches: matchingPlayers.length > 0
      };
    }).filter(set => set.hasMatches || set.setName.toLowerCase().includes(term));
  }, [playerSets, searchTerm]);

  // Overall statistics
  const totalSets = playerSets.length;
  const completedSets = playerSets.filter(s => s.isCompleted).length;
  const activeSet = playerSets.find(s => s.isActive);
  const upcomingSets = playerSets.filter(s => s.isUpcoming).length;

  return (
    <div className={`flex flex-col h-full bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden ${isModal ? 'max-h-[85vh]' : ''}`}>
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-amber-500/10 text-amber-400 rounded-lg border border-amber-500/20">
              <Layers className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                IPL Auction Sets Order
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-normal">
                  {totalSets} Sets Predefined
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Authoritative sequential progression from Set 1 Marquee to Set 10 Accelerated Pool
              </p>
            </div>
          </div>
        </div>

        {/* Action buttons & Close if modal */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search player or role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 bg-slate-800/80 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 w-48 sm:w-56"
            />
          </div>
          <button
            onClick={expandAll}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"
          >
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"
          >
            Collapse All
          </button>
          {isModal && onClose && (
            <button
              onClick={onClose}
              className="p-1.5 bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 rounded-lg transition ml-2"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Progress Summary KPI Ribbon */}
      <div className="grid grid-cols-4 gap-2 p-3 bg-slate-950/40 border-b border-slate-800/80 text-center text-xs">
        <div className="bg-slate-800/50 p-2 rounded-xl border border-slate-800">
          <div className="text-slate-400 text-[11px]">Total Sets</div>
          <div className="text-base font-bold text-white">{totalSets}</div>
        </div>
        <div className="bg-emerald-950/30 p-2 rounded-xl border border-emerald-800/30">
          <div className="text-emerald-400 text-[11px] flex items-center justify-center gap-1">
            <CheckCircle className="w-3 h-3" /> Completed
          </div>
          <div className="text-base font-bold text-emerald-300">{completedSets}</div>
        </div>
        <div className="bg-amber-950/30 p-2 rounded-xl border border-amber-800/30">
          <div className="text-amber-400 text-[11px] flex items-center justify-center gap-1">
            <Radio className="w-3 h-3 animate-pulse text-amber-400" /> Active Set
          </div>
          <div className="text-base font-bold text-amber-300">
            {activeSet ? `Set ${activeSet.setNumber}` : "None"}
          </div>
        </div>
        <div className="bg-indigo-950/30 p-2 rounded-xl border border-indigo-800/30">
          <div className="text-indigo-400 text-[11px] flex items-center justify-center gap-1">
            <Clock className="w-3 h-3" /> Upcoming
          </div>
          <div className="text-base font-bold text-indigo-300">{upcomingSets}</div>
        </div>
      </div>

      {/* Sets List Scrollable View */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 custom-scrollbar">
        {filteredSets.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm">
            No player sets found matching your search.
          </div>
        ) : (
          filteredSets.map((set) => {
            const isExpanded = !!expandedSets[set.setNumber];
            const isSetCurrent = set.isActive;
            const isSetFinished = set.isCompleted;

            // Header badge style
            let badgeColor = "bg-slate-800 text-slate-300 border-slate-700";
            let borderColor = "border-slate-800 bg-slate-900/60";
            let progressLabel = "Upcoming";

            if (isSetCurrent) {
              badgeColor = "bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse";
              borderColor = "border-amber-500/50 bg-amber-950/10 ring-1 ring-amber-500/30";
              progressLabel = "Currently Active";
            } else if (isSetFinished) {
              badgeColor = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
              borderColor = "border-slate-800/80 bg-slate-950/50 opacity-80";
              progressLabel = "Completed";
            }

            return (
              <div 
                key={set.setNumber} 
                className={`rounded-xl border transition-all duration-200 overflow-hidden ${borderColor}`}
              >
                {/* Set Header Accordion Bar */}
                <div 
                  onClick={() => toggleSet(set.setNumber)}
                  className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-800/40 transition select-none"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-slate-800 text-amber-400 font-bold text-xs flex items-center justify-center border border-slate-700">
                      {set.setNumber}
                    </span>
                    <div>
                      <h3 className="font-semibold text-white text-sm flex items-center gap-2">
                        {set.setName}
                        {isSetCurrent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                            LIVE ON STAGE
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {set.players.length} players in pool
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${badgeColor}`}>
                      {progressLabel}
                    </span>
                    <button className="text-slate-400 hover:text-white p-1">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Collapsible Players Grid */}
                {isExpanded && (
                  <div className="border-t border-slate-800/80 p-3 bg-slate-950/40">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {set.players.map((player) => {
                        const isUnderHammer = player.auctionStatus === "Currently Auctioning" || player.id === currentPlayerId;
                        const isSold = player.auctionStatus === "Sold";
                        const isUnsold = player.auctionStatus === "Unsold";

                        // Card highlight styles
                        let cardStyle = "bg-slate-900/80 border-slate-800 hover:border-slate-700";
                        let statusBadge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-400 border border-slate-700">
                            Upcoming
                          </span>
                        );

                        if (isUnderHammer) {
                          cardStyle = "bg-amber-950/30 border-amber-500/60 ring-2 ring-amber-500/40 shadow-lg shadow-amber-500/10";
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-slate-950 flex items-center gap-1 shadow animate-pulse">
                              <Radio className="w-2.5 h-2.5" /> Bidding Now
                            </span>
                          );
                        } else if (isSold) {
                          cardStyle = "bg-emerald-950/20 border-emerald-800/40";
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-950/80 text-emerald-400 border border-emerald-800/50 flex items-center gap-1">
                              <CheckCircle className="w-2.5 h-2.5" /> Sold: ₹{Number(player.price || player.base_price).toFixed(2)} Cr ({player.winning_team_short || player.current_team_id})
                            </span>
                          );
                        } else if (isUnsold) {
                          cardStyle = "bg-rose-950/20 border-rose-900/40 opacity-75";
                          statusBadge = (
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-rose-950/80 text-rose-400 border border-rose-900/50 flex items-center gap-1">
                              <XCircle className="w-2.5 h-2.5" /> Unsold
                            </span>
                          );
                        }

                        return (
                          <div 
                            key={player.id}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-3 transition-all ${cardStyle}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative shrink-0">
                                <img
                                  src={player.image_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(player.name)}`}
                                  alt={player.name}
                                  className="w-10 h-10 rounded-full bg-slate-800 object-cover border border-slate-700"
                                />
                                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-slate-900 border border-slate-700 text-[9px] text-slate-400 flex items-center justify-center font-bold">
                                  {player.set_order || 1}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-white text-xs truncate flex items-center gap-1">
                                  {player.name}
                                  {player.is_overseas === 1 && (
                                    <span className="text-[10px] text-sky-400 font-normal">✈️</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                  <span>{player.role}</span>
                                  <span>•</span>
                                  <span>Base: ₹{Number(player.base_price || 0.30).toFixed(2)} Cr</span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              {statusBadge}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
