import express from "express";
import http from "http";
import zlib from "zlib";
import crypto from "crypto";
import { Server } from "socket.io";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { db } from "./db/schema.js";
import { seedMasterData } from "./db/seed.js";
import { RoomManager, liveAuctionRooms } from "./managers/RoomManager.js";
import { GameEngine, AutomatedAuctioneer } from "./managers/GameEngine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const allowedOrigins = process.env.ALLOWED_ORIGIN
  ? process.env.ALLOWED_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean)
  : [];
const corsOrigin = allowedOrigins.length > 0 ? allowedOrigins : "*";

app.use(cors({ origin: corsOrigin }));

// Zero-dependency HTTP gzip compression for text/JSON/JS/CSS/SVG responses (>= 1 KB).
// Explicitly skips pre-compressed media (JPEG, PNG, WebP, AVIF, ZIP, etc.), HEAD, and 204/304.
const COMPRESSIBLE_TYPE_RE = /^(text\/|application\/(json|javascript|x-javascript|manifest\+json|xml|xhtml\+xml)|image\/svg\+xml)/i;

app.use((req, res, next) => {
  res.vary("Accept-Encoding");
  const acceptEncoding = req.headers["accept-encoding"] || "";
  if (req.method === "HEAD" || !/\bgzip\b/i.test(acceptEncoding)) {
    return next();
  }

  const origWrite = res.write;
  const origEnd = res.end;
  const origWriteHead = res.writeHead;
  let decided = false;
  let gzipStream = null;

  const shouldCompress = () => {
    if (res.statusCode < 200 || res.statusCode === 204 || res.statusCode === 304) return false;
    if (res.getHeader("Content-Encoding")) return false;
    const cacheControl = String(res.getHeader("Cache-Control") || "");
    if (/no-transform/i.test(cacheControl)) return false;
    const contentType = String(res.getHeader("Content-Type") || "");
    if (!COMPRESSIBLE_TYPE_RE.test(contentType)) return false;
    const contentLength = res.getHeader("Content-Length");
    if (contentLength !== undefined && Number(contentLength) < 1024) return false;
    return true;
  };

  const initDecision = (firstChunkLength = null) => {
    if (decided) return;
    decided = true;

    // If single end(chunk) call with small payload < 1024B, skip compression overhead
    if (firstChunkLength !== null && firstChunkLength < 1024 && res.getHeader("Content-Length") === undefined) {
      return;
    }

    if (!shouldCompress()) return;

    res.setHeader("Content-Encoding", "gzip");
    res.removeHeader("Content-Length");

    gzipStream = zlib.createGzip({ level: zlib.constants.Z_DEFAULT_COMPRESSION });
    gzipStream.on("data", (chunk) => {
      if (!origWrite.call(res, chunk)) {
        gzipStream.pause();
      }
    });
    gzipStream.on("drain", () => {
      res.emit("drain");
    });
    res.on("drain", () => {
      if (gzipStream) gzipStream.resume();
    });
    gzipStream.on("end", () => {
      origEnd.call(res);
    });
    res.on("close", () => {
      if (gzipStream) {
        gzipStream.destroy();
        gzipStream = null;
      }
    });
  };

  res.writeHead = function (statusCode, statusMessage, headers) {
    if (typeof statusMessage === "object" && statusMessage !== null) {
      headers = statusMessage;
      statusMessage = undefined;
    }
    res.statusCode = statusCode;
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        res.setHeader(k, v);
      }
    }
    initDecision();
    return statusMessage !== undefined
      ? origWriteHead.call(res, statusCode, statusMessage)
      : origWriteHead.call(res, statusCode);
  };

  res.write = function (chunk, encoding, cb) {
    initDecision();
    if (gzipStream) {
      return gzipStream.write(chunk, encoding, cb);
    }
    return origWrite.call(res, chunk, encoding, cb);
  };

  res.end = function (chunk, encoding, cb) {
    const byteLen = chunk
      ? Buffer.isBuffer(chunk)
        ? chunk.length
        : Buffer.byteLength(String(chunk), typeof encoding === "string" ? encoding : "utf8")
      : 0;
    initDecision(decided ? null : byteLen);
    if (gzipStream) {
      if (chunk) {
        return gzipStream.end(chunk, encoding, cb);
      }
      return gzipStream.end(cb);
    }
    return origEnd.call(res, chunk, encoding, cb);
  };

  next();
});

app.use(express.json());

// Serve static frontend assets if built with optimal cache headers
const clientDistPath = path.join(__dirname, "../../client/dist");
if (fs.existsSync(clientDistPath)) {
  // Content-hashed Vite bundles in /assets can be cached immutably for 1 year
  const assetsPath = path.join(clientDistPath, "assets");
  if (fs.existsSync(assetsPath)) {
    app.use(
      "/assets",
      express.static(assetsPath, {
        immutable: true,
        maxAge: "1y"
      })
    );
  }

  // Root static files: ensure index.html is always revalidated so new deployments appear immediately
  app.use(
    express.static(clientDistPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        }
      }
    })
  );
}

// Enable perMessageDeflate only for larger Socket.io payloads (>= 2 KB) such as initial full room state
const io = new Server(server, {
  cors: { origin: corsOrigin, methods: ["GET", "POST"] },
  perMessageDeflate: {
    threshold: 2048
  }
});

// Ensure DB is initialized and seeded on start
seedMasterData();

// REST API Endpoints
app.get("/health", (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.post("/api/rooms", (req, res) => {
  const { hostName, sessionId } = req.body;
  if (!hostName || !sessionId) {
    return res.status(400).json({ error: "hostName and sessionId are required." });
  }
  const result = RoomManager.createRoom(hostName, sessionId);
  const state = RoomManager.getFullRoomState(result.roomId);
  res.json({ ...result, state });
});

app.post("/api/rooms/join", (req, res) => {
  const { roomCode, userName, sessionId, isSpectator } = req.body;
  if (!roomCode || !userName || !sessionId) {
    return res.status(400).json({ error: "roomCode, userName, and sessionId are required." });
  }
  const result = RoomManager.joinRoom(roomCode, userName, sessionId, !!isSpectator);
  if (!result.success) {
    return res.status(400).json(result);
  }

  // Notify already-connected room peers with a lightweight differential patch when a new member joins
  if (!result.reconnected) {
    const participant = RoomManager.getParticipantRow(result.roomId, sessionId);
    if (participant) {
      const { prevSeq, seq } = RoomManager.bumpSeq(result.roomId);
      io.to(result.roomId).emit("ROOM_PATCH", {
        prevSeq,
        seq,
        type: "PARTICIPANT_JOINED",
        participant
      });
    }
  }

  const state = RoomManager.getFullRoomState(result.roomId);
  res.json({ ...result, state });
});

app.get("/api/rooms/:roomId", (req, res) => {
  const state = RoomManager.getFullRoomState(req.params.roomId);
  if (!state) {
    return res.status(404).json({ error: "Room not found." });
  }
  res.json(state);
});

app.get("/api/reviews", (req, res) => {
  const reviews = db.prepare(`
    SELECT id, user_name, room_code, rating, comment, source, created_at
    FROM reviews
    ORDER BY created_at DESC
    LIMIT 25
  `).all();
  const stats = db.prepare(`
    SELECT COUNT(*) as total, COALESCE(AVG(rating), 0) as avgRating
    FROM reviews
  `).get();
  res.json({
    reviews,
    total: stats.total,
    avgRating: Number(Number(stats.avgRating || 0).toFixed(1))
  });
});

app.post("/api/reviews", (req, res) => {
  const { sessionId, userName, roomCode, rating, comment, source } = req.body || {};
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ error: "Please select a star rating between 1 and 5." });
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  const cleanName = (userName || "Anonymous").toString().trim().substring(0, 40) || "Anonymous";
  const cleanComment = (comment || "").toString().trim().substring(0, 800);
  const cleanRoomCode = roomCode ? String(roomCode).trim().substring(0, 20) : null;
  const cleanSource = source === "end" ? "end" : "home";

  db.prepare(`
    INSERT INTO reviews (id, session_id, user_name, room_code, rating, comment, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, sessionId || null, cleanName, cleanRoomCode, numericRating, cleanComment, cleanSource, now);

  res.json({
    success: true,
    review: {
      id,
      user_name: cleanName,
      room_code: cleanRoomCode,
      rating: numericRating,
      comment: cleanComment,
      source: cleanSource,
      created_at: now
    }
  });
});

// Socket.io Real-time Handlers
io.on("connection", (socket) => {
  let currentRoomId = null;
  let currentSessionId = null;

  const getAuthorizedParticipant = (roomId, sessionId) => {
    const rId = roomId || currentRoomId;
    const sId = sessionId || currentSessionId;
    if (!rId || !sId) return null;
    return db.prepare("SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?").get(rId, sId) || null;
  };

  socket.on("JOIN_ROOM", ({ roomId, sessionId, knownSeq } = {}) => {
    if (!roomId || !sessionId) return;

    // Server-side room authorization: never trust a client-supplied roomId unless registered in room_participants
    const participant = db.prepare("SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?").get(roomId, sessionId);
    if (!participant) {
      socket.emit("ACTION_ERROR", "Unauthorized room access. Please join the room first.");
      return;
    }

    // Leave any previously joined room so this socket never receives events from another auction
    if (currentRoomId && currentRoomId !== roomId) {
      socket.leave(currentRoomId);
    }

    currentRoomId = roomId;
    currentSessionId = sessionId;
    socket.join(roomId);

    // Auto-revive auctioneer if room is in AUCTION phase but not active in memory (e.g. after server restart)
    const room = db.prepare("SELECT phase FROM rooms WHERE id = ?").get(roomId);
    if (room && room.phase === "AUCTION" && !liveAuctionRooms.has(roomId)) {
      const auctioneer = new AutomatedAuctioneer(roomId, io);
      liveAuctionRooms.set(roomId, auctioneer);
      auctioneer.start();
    }

    // If client already holds the exact current state seq (e.g. from POST /api/rooms/join), avoid resending 190 KB
    const currentSeq = RoomManager.getSeq(roomId);
    if (knownSeq !== undefined && knownSeq === currentSeq) {
      const liveAuction = liveAuctionRooms.get(roomId);
      if (liveAuction) {
        socket.emit("AUCTION_TICK", liveAuction.getState());
      }
      return;
    }

    // Send full room state ONLY to the joining/reconnecting socket (unicast, not room-wide broadcast)
    const state = RoomManager.getFullRoomState(roomId);
    if (state) {
      socket.emit("ROOM_STATE_UPDATED", state);
    }
  });

  socket.on("CLAIM_TEAM", ({ roomId, sessionId, teamId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_spectator === 1) {
      socket.emit("ACTION_ERROR", "Spectators are not permitted to claim teams.");
      return;
    }
    const sId = sessionId || currentSessionId;
    const result = RoomManager.claimTeam(roomId, sId, teamId);
    if (result.success) {
      const updatedParticipant = RoomManager.getParticipantRow(roomId, sId);
      const { prevSeq, seq } = RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_PATCH", {
        prevSeq,
        seq,
        type: "TEAM_CLAIMED",
        participant: updatedParticipant
      });
    } else {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("SET_SPECTATOR_MODE", ({ roomId, sessionId, isSpectator } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant) {
      socket.emit("ACTION_ERROR", "Unauthorized room access.");
      return;
    }
    const sId = sessionId || currentSessionId;
    const result = RoomManager.setSpectatorMode(roomId, sId, !!isSpectator);
    if (result.success) {
      const updatedParticipant = RoomManager.getParticipantRow(roomId, sId);
      const { prevSeq, seq } = RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_PATCH", {
        prevSeq,
        seq,
        type: "ROLE_UPDATED",
        participant: updatedParticipant
      });
    } else {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("START_TRADING", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room owner can start the trading window.");
      return;
    }
    GameEngine.startTrading(roomId, io);
  });

  socket.on("ADVANCE_TO_RETENTION", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room owner can advance to the retention phase.");
      return;
    }
    GameEngine.closeTrading(roomId, io);
  });

  socket.on("END_POST_AUCTION_TRADING", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room owner can close post-auction trading.");
      return;
    }
    GameEngine.closePostAuctionTrading(roomId, io);
  });

  socket.on("PROPOSE_TRADE", ({ roomId, sessionId, tradeData } = {}) => {
    const sId = sessionId || currentSessionId;
    const result = GameEngine.proposeTrade(roomId, sId, tradeData || {});
    if (result.success) {
      RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));
    } else {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("RESPOND_TRADE", ({ roomId, sessionId, tradeId, accept } = {}) => {
    const sId = sessionId || currentSessionId;
    const result = GameEngine.respondTrade(roomId, sId, tradeId, accept);
    if (result.success) {
      RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));
    } else {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("SUBMIT_RETENTION", ({ roomId, sessionId, data } = {}) => {
    const sId = sessionId || currentSessionId;
    const result = GameEngine.submitRetention(roomId, sId, data || {});
    if (result.success) {
      RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));
    } else {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("FINALIZE_RETENTION_START_AUCTION", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room owner can launch the live auction.");
      return;
    }
    const result = GameEngine.finalizeRetentionAndStartAuction(roomId, io);
    if (result && !result.success) {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("RESUME_AUCTION", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_spectator === 1) {
      socket.emit("ACTION_ERROR", "Unauthorized action.");
      return;
    }
    let auctioneer = liveAuctionRooms.get(roomId);
    if (!auctioneer) {
      auctioneer = new AutomatedAuctioneer(roomId, io);
      liveAuctionRooms.set(roomId, auctioneer);
    }
    auctioneer.nextPlayer();
  });

  socket.on("PLACE_BID", ({ roomId, teamId, teamName, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_spectator === 1) {
      socket.emit("ACTION_ERROR", "Spectators are not permitted to place bids.");
      return;
    }
    if (participant.team_id !== teamId) {
      socket.emit("ACTION_ERROR", "You can only place bids for your claimed franchise.");
      return;
    }
    const auctioneer = liveAuctionRooms.get(roomId);
    if (auctioneer) {
      const result = auctioneer.placeBid(teamId, teamName);
      if (!result.success) {
        socket.emit("ACTION_ERROR", result.error);
      }
    }
  });

  socket.on("EXERCISE_RTM", ({ roomId, teamId, teamName, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_spectator === 1 || participant.team_id !== teamId) {
      socket.emit("ACTION_ERROR", "Spectators or unauthorized teams cannot exercise RTM.");
      return;
    }
    const auctioneer = liveAuctionRooms.get(roomId);
    if (auctioneer) {
      auctioneer.exerciseRTM(teamId, teamName);
    }
  });

  socket.on("DECLINE_RTM", ({ roomId, teamId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_spectator === 1 || participant.team_id !== teamId) {
      return;
    }
    const auctioneer = liveAuctionRooms.get(roomId);
    if (auctioneer) {
      auctioneer.declineRTM(teamId);
    }
  });

  socket.on("VOTE_END_BIDDING", ({ roomId, sessionId, vote } = {}) => {
    const sId = sessionId || currentSessionId;
    if (!roomId || !sId) return;
    const participant = getAuthorizedParticipant(roomId, sId);
    if (!participant || !participant.team_id) {
      socket.emit("ACTION_ERROR", "Only claimed franchise owners can vote to end bidding.");
      return;
    }

    db.prepare("UPDATE room_participants SET vote_end_bidding = ? WHERE room_id = ? AND session_id = ?")
      .run(vote ? 1 : 0, roomId, sId);

    const endBiddingVotes = RoomManager.getEndBiddingVotes(roomId);
    if (endBiddingVotes.isMajority) {
      // Majority voted to end bidding -> transition room to 3-min POST_AUCTION_TRADING phase
      const auctioneer = liveAuctionRooms.get(roomId);
      if (auctioneer) {
        auctioneer.stop();
        liveAuctionRooms.delete(roomId);
      }
      GameEngine.startPostAuctionTrading(roomId, io);
    } else {
      const { prevSeq, seq } = RoomManager.bumpSeq(roomId);
      io.to(roomId).emit("ROOM_PATCH", {
        prevSeq,
        seq,
        type: "VOTE_UPDATED",
        teamId: participant.team_id,
        vote: Boolean(vote),
        endBiddingVotes
      });
    }
  });

  socket.on("SUBMIT_LINEUP", ({ roomId, sessionId, teamId, playing11Ids, captainId, wicketkeeperId, impactPlayerIds, substituteIds } = {}) => {
    const sId = sessionId || currentSessionId;
    if (!roomId || !sId || !teamId) return;
    const participant = getAuthorizedParticipant(roomId, sId);
    if (!participant || participant.team_id !== teamId) {
      socket.emit("ACTION_ERROR", "You can only submit a lineup for your own franchise.");
      return;
    }

    const squad = db.prepare(`
      SELECT rp.player_id, pl.is_overseas, pl.role
      FROM room_players rp
      JOIN players pl ON rp.player_id = pl.id
      WHERE rp.room_id = ? AND rp.current_team_id = ? AND rp.status = 'SQUAD'
    `).all(roomId, teamId);

    if (squad.length < 18) {
      socket.emit("ACTION_ERROR", "Cannot submit lineup: Squad has less than 18 players and is ineligible.");
      return;
    }

    if (!Array.isArray(playing11Ids) || playing11Ids.length !== 11) {
      socket.emit("ACTION_ERROR", "Playing XI must have exactly 11 players.");
      return;
    }
    if (!captainId || !playing11Ids.includes(captainId)) {
      socket.emit("ACTION_ERROR", "You must designate a Captain from your Playing XI.");
      return;
    }
    if (!wicketkeeperId || !playing11Ids.includes(wicketkeeperId)) {
      socket.emit("ACTION_ERROR", "You must designate a Wicketkeeper from your Playing XI.");
      return;
    }
    if (!Array.isArray(impactPlayerIds) || impactPlayerIds.length !== 4) {
      socket.emit("ACTION_ERROR", "You must select exactly 4 Impact Players.");
      return;
    }
    if (!Array.isArray(substituteIds) || substituteIds.length !== 2) {
      socket.emit("ACTION_ERROR", "You must select exactly 2 Substitutes.");
      return;
    }

    const overseasInXI = squad.filter(p => playing11Ids.includes(p.player_id) && p.is_overseas === 1).length;
    if (overseasInXI > 4) {
      socket.emit("ACTION_ERROR", `Playing XI cannot have more than 4 overseas players (Selected: ${overseasInXI}).`);
      return;
    }

    const overseasInImpact = squad.filter(p => impactPlayerIds.includes(p.player_id) && p.is_overseas === 1).length;
    if (overseasInImpact > 1) {
      socket.emit("ACTION_ERROR", `Impact Players cannot have more than 1 overseas player (Selected: ${overseasInImpact}).`);
      return;
    }

    const allSelected = [...playing11Ids, ...impactPlayerIds, ...substituteIds];
    const totalOverseas = squad.filter(p => allSelected.includes(p.player_id) && p.is_overseas === 1).length;
    if (totalOverseas > 4) {
      socket.emit("ACTION_ERROR", `Entire lineup (11 + 4 + 2) cannot have more than 4 overseas players (Selected: ${totalOverseas}).`);
      return;
    }

    const uniqueSelected = new Set(allSelected);
    if (uniqueSelected.size !== 17) {
      socket.emit("ACTION_ERROR", "Duplicate players detected across Playing XI, Impact Players, and Substitutes.");
      return;
    }

    const lineupId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO team_lineups (id, room_id, team_id, playing_11_ids, captain_id, wicketkeeper_id, impact_player_ids, substitute_ids, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(room_id, team_id) DO UPDATE SET
        playing_11_ids = excluded.playing_11_ids,
        captain_id = excluded.captain_id,
        wicketkeeper_id = excluded.wicketkeeper_id,
        impact_player_ids = excluded.impact_player_ids,
        substitute_ids = excluded.substitute_ids,
        submitted_at = excluded.submitted_at
    `).run(
      lineupId,
      roomId,
      teamId,
      JSON.stringify(playing11Ids),
      captainId,
      wicketkeeperId,
      JSON.stringify(impactPlayerIds),
      JSON.stringify(substituteIds),
      Date.now()
    );

    RoomManager.bumpSeq(roomId);
    const updatedState = RoomManager.getFullRoomState(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", updatedState);
  });

  socket.on("SEND_CHAT", ({ roomId, senderName, teamName, text, sessionId } = {}) => {
    if (!roomId || !text || !text.trim()) return;
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant) return;
    const chatMsg = {
      id: crypto.randomUUID(),
      senderName: senderName || participant.user_name || "Player",
      teamName: teamName || null,
      text: text.trim().substring(0, 250),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    io.to(roomId).emit("CHAT_MESSAGE", chatMsg);
  });

  socket.on("PAUSE_AUCTION", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room admin can pause the auction.");
      return;
    }
    const auctioneer = liveAuctionRooms.get(roomId);
    if (!auctioneer) {
      socket.emit("ACTION_ERROR", "No active live auction to pause.");
      return;
    }
    const result = auctioneer.pause();
    if (!result.success) {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("RESUME_PAUSED_AUCTION", ({ roomId, sessionId } = {}) => {
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room admin can resume the auction.");
      return;
    }
    const auctioneer = liveAuctionRooms.get(roomId);
    if (!auctioneer) {
      socket.emit("ACTION_ERROR", "No active live auction to resume.");
      return;
    }
    const result = auctioneer.resume();
    if (!result.success) {
      socket.emit("ACTION_ERROR", result.error);
    }
  });

  socket.on("LEAVE_ROOM", ({ roomId, sessionId } = {}) => {
    const rId = roomId || currentRoomId;
    const sId = sessionId || currentSessionId;
    if (!rId || !sId) return;

    const result = RoomManager.leaveRoom(rId, sId);
    socket.leave(rId);
    if (currentRoomId === rId) {
      currentRoomId = null;
    }

    socket.emit("LEFT_ROOM");

    if (result.success) {
      if (result.roomEnded) {
        const auctioneer = liveAuctionRooms.get(rId);
        if (auctioneer) {
          auctioneer.stop();
          liveAuctionRooms.delete(rId);
        }
        io.to(rId).emit("ROOM_ABANDONED");
      } else {
        RoomManager.bumpSeq(rId);
        const updatedState = RoomManager.getFullRoomState(rId);
        if (updatedState) {
          io.to(rId).emit("ROOM_STATE_UPDATED", updatedState);
        }
      }
    }
  });

  socket.on("ABANDON_ROOM", ({ roomId, sessionId } = {}) => {
    if (!roomId) return;
    const participant = getAuthorizedParticipant(roomId, sessionId);
    if (!participant || participant.is_host !== 1) {
      socket.emit("ACTION_ERROR", "Only the room admin/host can abandon the room.");
      return;
    }

    const auctioneer = liveAuctionRooms.get(roomId);
    if (auctioneer) {
      auctioneer.stop();
      liveAuctionRooms.delete(roomId);
    }

    db.prepare("UPDATE rooms SET phase = 'ENDED' WHERE id = ?").run(roomId);
    io.to(roomId).emit("ROOM_ABANDONED");
  });
});

// Fallback to client SPA index.html with no-cache so deployments take effect immediately
if (fs.existsSync(clientDistPath)) {
  app.get("*", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

const PORT = process.env.PORT || 4000;
if (process.env.NO_AUTO_LISTEN !== "1") {
  server.listen(PORT, () => {
    console.log(`IPL 2027 Auction Engine listening on http://localhost:${PORT}`);
  });
}

export { app, server, io };
