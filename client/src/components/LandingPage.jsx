import React, { useState, useEffect } from "react";
import { PlusCircle, LogIn, Trophy, RefreshCw, Cpu, Eye, Users, Layers, AlertCircle } from "lucide-react";
import { ReviewBox } from "./ReviewBox";
import { apiUrl } from "../utils/socket";

export function LandingPage({
  onCreateRoom,
  onJoinRoom,
  loading,
  defaultRoomCode,
  errorMessage,
  spectatorPrompt,
  onConfirmSpectatorJoin,
  onDismissSpectatorPrompt
}) {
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
  const [showWakeNotice, setShowWakeNotice] = useState(false);

  // Pre-warm backend on mount so cold starts finish while the user types their name
  useEffect(() => {
    fetch(apiUrl("/health")).catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading) {
      setShowWakeNotice(false);
      return;
    }
    const timer = setTimeout(() => setShowWakeNotice(true), 2000);
    return () => clearTimeout(timer);
  }, [loading]);

  const isInvite = Boolean(defaultRoomCode);
  const activeError = errorMessage || localError;

  const handleJoinRoom = (e) => {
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

      <div className="relative z-10 w-full max-w-4xl">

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

        {/* 2-Column Home Grid: Room Entry (Left) + Review Column (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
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
                Enter your name to join the room, then claim a franchise or move to spectator.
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

          {/* Room Full / Spectator Entry Prompt */}
          {spectatorPrompt && (
            <div className="mb-4 p-4 rounded-xl bg-purple-500/10 border border-purple-500/40 space-y-3">
              <div className="flex items-start gap-2.5">
                <Eye className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-purple-300 uppercase tracking-wider">
                    {spectatorPrompt.roomFull ? "Room is Full" : "Join as Spectator?"}
                  </div>
                  <p className="text-xs text-slate-200 mt-0.5">{spectatorPrompt.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onConfirmSpectatorJoin}
                  disabled={loading}
                  className="flex-1 py-2 px-3 rounded-lg bg-purple-500 hover:bg-purple-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Join as Spectator</span>
                </button>
                <button
                  type="button"
                  onClick={onDismissSpectatorPrompt}
                  disabled={loading}
                  className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Cold-start wake-up notice when backend takes > 2s */}
          {loading && showWakeNotice && (
            <div className="mb-4 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 rounded-xl text-center animate-pulse">
              Waking up auction server (may take 5–15s on first load)...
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
              <button
                type="button"
                onClick={handleJoinRoom}
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98] transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Join Room</span>
                  </>
                )}
              </button>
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
            href="https://www.instagram.com/teamunnamed_/"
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

          {/* Right Column: Home Page Review & Rating Box */}
          <div className="lg:col-span-5">
            <ReviewBox source="home" userName={userName} />
          </div>
        </div>

      </div>
    </div>
  );
}
