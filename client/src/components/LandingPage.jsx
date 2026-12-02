import React, { useState } from "react";
import { PlusCircle, LogIn, Trophy, RefreshCw, Cpu, Eye, Users, Layers, AlertCircle } from "lucide-react";

export function LandingPage({ onCreateRoom, onJoinRoom, loading, defaultRoomCode, errorMessage }) {
  const [roomCodeInput, setRoomCodeInput] = useState(defaultRoomCode || "");
  const [userName, setUserName] = useState(() => {
    const saved = localStorage.getItem("ipl_auction_user_name");
    if (saved) return saved;
    if (defaultRoomCode) {
      return "Cricket Fan " + Math.floor(10 + Math.random() * 90);
    }
    return "";
  });
  const [localError, setLocalError] = useState("");

  const isInvite = Boolean(defaultRoomCode);
  const activeError = errorMessage || localError;

  const handleJoinParticipant = (e) => {
    e.preventDefault();
    const code = (roomCodeInput || defaultRoomCode || "").trim();
    if (!userName.trim()) {
      setLocalError("Please enter your display name.");
      return;
    }
    if (!code) {
      setLocalError("Please enter a room code.");
      return;
    }
    setLocalError("");
    onJoinRoom(code, userName.trim(), false);
  };

  const handleJoinSpectator = (e) => {
    e.preventDefault();
    const code = (roomCodeInput || defaultRoomCode || "").trim();
    if (!userName.trim()) {
      setLocalError("Please enter your display name.");
      return;
    }
    if (!code) {
      setLocalError("Please enter a room code.");
      return;
    }
    setLocalError("");
    onJoinRoom(code, userName.trim(), true);
  };

  const handleCreateRoom = (e) => {
    e.preventDefault();
    if (!userName.trim()) {
      setLocalError("Please enter your display name.");
      return;
    }
    setLocalError("");
    onCreateRoom(userName.trim());
  };

  return (
    <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center p-4 relative overflow-hidden">

      {/* Background Stadium Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-amber-500/10 blur-[130px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-0 right-0 w-[500px] h-[300px] bg-purple-600/10 blur-[140px] rounded-full pointer-events-none"></div>

      <div className="relative z-10 w-full max-w-lg">

        {/* Title & Logo */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-3xl mb-3 shadow-lg shadow-amber-500/5">
            🏏
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight uppercase text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500">
            IPL 2027 Mega Auction
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-sm mx-auto">
            Official Multiplayer Auction Platform with Predefined Sets & Spectator Broadcast
          </p>
        </div>

        {/* Card Form */}
        <div className="bg-[#0e1424] border border-slate-800 rounded-2xl p-6 shadow-2xl backdrop-blur-sm">

          {/* Header Banner */}
          {isInvite ? (
            <div className="p-3.5 mb-5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-center">
              <div className="text-xs uppercase font-bold text-purple-300">Room Invite Received</div>
              <div className="text-lg font-bold font-mono text-white mt-0.5">
                Room Code: <span className="text-amber-400">{defaultRoomCode}</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Choose to join as a franchise participant or live spectator below.
              </div>
            </div>
          ) : (
            <div className="mb-5 text-center">
              <h2 className="text-lg font-bold text-white">Enter IPL Auction Room</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Create a new auction room or join an existing room with code.
              </p>
            </div>
          )}

          {/* User Name Input */}
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
              Your Display Name
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Franchise Owner / Cricket Enthusiast"
              maxLength={24}
              autoFocus
              className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 transition"
            />
          </div>

          {/* Room Code input if not already invited */}
          {!isInvite && (
            <div className="mb-5">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                Room Code (Leave empty to create new room)
              </label>
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. IPL4821"
                maxLength={10}
                className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-slate-100 font-mono placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 transition uppercase"
              />
            </div>
          )}

          {/* Error Message Alert */}
          {activeError && (
            <div className="mb-4 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{activeError}</span>
            </div>
          )}

          {/* Option A vs Option B Buttons */}
          <div className="space-y-3 pt-2">
            {(!isInvite && !roomCodeInput.trim()) ? (
              /* Create Room Button */
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    <PlusCircle className="w-4 h-4" />
                    <span>Create IPL Room & Get Invite Link</span>
                  </>
                )}
              </button>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Option A: Join as Participant */}
                <button
                  type="button"
                  onClick={handleJoinParticipant}
                  disabled={loading}
                  className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-left transition flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded">
                        OPTION A
                      </span>
                      <Users className="w-4 h-4 text-amber-400 group-hover:scale-110 transition" />
                    </div>
                    <div className="font-bold text-white text-sm">Join as Participant</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Claim an IPL team, manage squad, purse, and place live bids.
                    </div>
                  </div>
                  <div className="mt-3 text-xs font-semibold text-amber-400 flex items-center gap-1">
                    Enter as Participant →
                  </div>
                </button>

                {/* Option B: Join as Spectator */}
                <button
                  type="button"
                  onClick={handleJoinSpectator}
                  disabled={loading}
                  className="p-4 rounded-xl border border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-left transition flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400 bg-purple-500/20 px-2 py-0.5 rounded">
                        OPTION B
                      </span>
                      <Eye className="w-4 h-4 text-purple-400 group-hover:scale-110 transition" />
                    </div>
                    <div className="font-bold text-white text-sm">Join as Spectator</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Watch live auction, explore player sets, squads, and bidding feed without a team.
                    </div>
                  </div>
                  <div className="mt-3 text-xs font-semibold text-purple-400 flex items-center gap-1">
                    Enter as Spectator →
                  </div>
                </button>
              </div>
            )}
          </div>

        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-3 gap-2 mt-6 text-center">
          <div className="p-3 bg-[#0d1322]/60 border border-slate-800/60 rounded-xl">
            <Layers className="w-4 h-4 text-amber-400 mx-auto mb-1" />
            <div className="text-[11px] font-bold text-slate-200">Predefined Sets</div>
            <div className="text-[10px] text-slate-400">Marquee to Pool</div>
          </div>
          <div className="p-3 bg-[#0d1322]/60 border border-slate-800/60 rounded-xl">
            <Eye className="w-4 h-4 text-purple-400 mx-auto mb-1" />
            <div className="text-[11px] font-bold text-slate-200">Spectator Mode</div>
            <div className="text-[10px] text-slate-400">Live Broadcast</div>
          </div>
          <div className="p-3 bg-[#0d1322]/60 border border-slate-800/60 rounded-xl">
            <Cpu className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
            <div className="text-[11px] font-bold text-slate-200">Zero Delay</div>
            <div className="text-[10px] text-slate-400">Instant Progression</div>
          </div>
        </div>

        {/* Instagram Follow Tagline */}
        <div className="mt-5 text-center">
          <a
            href="https://www.instagram.com/teamunnamed__/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-amber-500/10 border border-pink-500/30 hover:border-pink-400/60 transition group"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 text-pink-400 shrink-0 group-hover:scale-110 transition"
            >
              <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
            </svg>
            <span className="text-xs text-slate-300">
              Follow Us on Instagram{" "}
              <strong className="text-transparent bg-clip-text bg-gradient-to-r from-pink-400 via-purple-400 to-amber-400 font-bold">
                @teamunnamed__
              </strong>{" "}
              to know about more websites like this.
            </span>
          </a>
        </div>

      </div>
    </div>
  );
}
