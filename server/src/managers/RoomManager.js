import { db } from "../db/schema.js";
import crypto from "crypto";
import os from "os";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicUrlFilePath = path.join(__dirname, "../../../public_url.txt");

// Active live rooms in-memory state (for fast timers and WebSockets)
export const liveAuctionRooms = new Map();

// Monotonically increasing state sequence number per room for differential sync & gap detection
export const roomStateSeq = new Map();

export class RoomManager {
  static getHostUrls() {
    const port = process.env.PORT || 4000;
    let lanIp = null;
    try {
      const nets = os.networkInterfaces();
      for (const list of Object.values(nets)) {
        for (const net of list || []) {
          if (net.family === "IPv4" && !net.internal) {
            lanIp = net.address;
            break;
          }
        }
        if (lanIp) break;
      }
    } catch { }

    let publicUrl = (process.env.PUBLIC_TUNNEL_URL || "").trim() || null;
    if (!publicUrl) {
      try {
        if (fs.existsSync(publicUrlFilePath)) {
          const content = fs.readFileSync(publicUrlFilePath, "utf8").trim();
          if (content.startsWith("http")) {
            publicUrl = content.replace(/\/+$/, "");
          }
        }
      } catch { }
    }

    return {
      publicUrl,
      lanUrl: lanIp ? `http://${lanIp}:${port}` : null
    };
  }

  static getSeq(roomId) {
    if (!roomStateSeq.has(roomId)) {
      roomStateSeq.set(roomId, 1);
    }
    return roomStateSeq.get(roomId);
  }

  static bumpSeq(roomId) {
    const prevSeq = this.getSeq(roomId);
    const seq = prevSeq + 1;
    roomStateSeq.set(roomId, seq);
    return { prevSeq, seq };
  }

  static getParticipantRow(roomId, sessionId) {
    return db.prepare(`
      SELECT p.*, t.name as team_name, t.short_name as team_short_name, t.color as team_color, t.logo_text as team_logo
      FROM room_participants p
      LEFT JOIN teams t ON p.team_id = t.id
      WHERE p.room_id = ? AND p.session_id = ?
    `).get(roomId, sessionId) || null;
  }

  static getEndBiddingVotes(roomId) {
    const participants = db.prepare("SELECT team_id, vote_end_bidding FROM room_participants WHERE room_id = ?").all(roomId);
    const claimedParticipants = participants.filter(p => p.team_id !== null);
    const totalEligibleVoters = Math.max(1, claimedParticipants.length);
    const majorityNeeded = Math.floor(totalEligibleVoters / 2) + 1;
    const votedTeamIds = participants
      .filter(p => p.vote_end_bidding === 1 && p.team_id !== null)
      .map(p => p.team_id);

    return {
      count: votedTeamIds.length,
      total: totalEligibleVoters,
      needed: majorityNeeded,
      votedTeamIds,
      isMajority: votedTeamIds.length >= majorityNeeded
    };
  }

  static getFullRoomState(roomId) {
    const room = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
    if (!room) return null;

    const participants = db.prepare(`
      SELECT p.*, t.name as team_name, t.short_name as team_short_name, t.color as team_color, t.logo_text as team_logo
      FROM room_participants p
      LEFT JOIN teams t ON p.team_id = t.id
      WHERE p.room_id = ?
    `).all(roomId);

    const teams = db.prepare("SELECT * FROM teams").all();
    const purses = db.prepare("SELECT * FROM room_purses WHERE room_id = ?").all(roomId);
    const purseMap = {};
    for (const p of purses) {
      purseMap[p.team_id] = p;
    }

    // Query published lineups
    const rawLineups = db.prepare("SELECT * FROM team_lineups WHERE room_id = ?").all(roomId);
    const lineupMap = {};
    for (const l of rawLineups) {
      try {
        lineupMap[l.team_id] = {
          ...l,
          playing_11_ids: JSON.parse(l.playing_11_ids || "[]"),
          impact_player_ids: JSON.parse(l.impact_player_ids || "[]"),
          substitute_ids: JSON.parse(l.substitute_ids || "[]")
        };
      } catch (e) {
        lineupMap[l.team_id] = l;
      }
    }

    // Build fast room-wide player lookup for resolving trade player details across any phase
    const allRoomPlayers = db.prepare(`
      SELECT rp.id, rp.player_id, rp.price, pl.name, pl.role, pl.country, pl.is_overseas,
             COALESCE(rp.image_url, pl.image_url) as image_url
      FROM room_players rp
      JOIN players pl ON rp.player_id = pl.id
      WHERE rp.room_id = ?
    `).all(roomId);
    const roomPlayerById = {};
    for (const rp of allRoomPlayers) {
      roomPlayerById[rp.id] = rp;
    }

    // Attach squad and purse to each team
    const teamsWithSquads = teams.map(team => {
      const squad = db.prepare(`
        SELECT rp.*, pl.name, pl.role, pl.country, pl.is_overseas, pl.acquisition_type as orig_acq,
               COALESCE(rp.image_url, pl.image_url) as image_url
        FROM room_players rp
        JOIN players pl ON rp.player_id = pl.id
        WHERE rp.room_id = ? AND rp.current_team_id = ? AND rp.status = 'SQUAD'
      `).all(roomId, team.id);

      const releasedCount = db.prepare(`
        SELECT COUNT(*) as c FROM room_players
        WHERE room_id = ? AND former_team_id = ? AND (current_team_id IS NULL OR current_team_id != ?)
      `).get(roomId, team.id, team.id).c;

      const claimedBy = participants.find(p => p.team_id === team.id);

      return {
        ...team,
        claimed: !!claimedBy,
        ownerName: claimedBy ? claimedBy.user_name : null,
        ownerSessionId: claimedBy ? claimedBy.session_id : null,
        retentionConfirmed: !!claimedBy && claimedBy.retention_confirmed === 1,
        hasVotedEndBidding: !!claimedBy && claimedBy.vote_end_bidding === 1,
        squad,
        releasedCount,
        overseasCount: squad.filter(s => s.is_overseas === 1).length,
        squadSize: squad.length,
        isEligible: squad.length >= 18,
        lineup: lineupMap[team.id] || null,
        purse: purseMap[team.id] || { starting_purse: 125.0, purse_remaining: 125.0, contract_deductions: 0 }
      };
    });

    const teamInfoMap = {};
    for (const t of teamsWithSquads) {
      teamInfoMap[t.id] = {
        id: t.id,
        name: t.name,
        short_name: t.short_name,
        color: t.color,
        logo_text: t.logo_text,
        ownerName: t.ownerName
      };
    }

    const rawTrades = db.prepare(`
      SELECT * FROM trades WHERE room_id = ? ORDER BY created_at DESC LIMIT 100
    `).all(roomId);

    const activeTrades = rawTrades.map(tr => {
      let offeredIds = [];
      let requestedIds = [];
      try { offeredIds = JSON.parse(tr.offered_player_ids || "[]"); } catch (e) { offeredIds = []; }
      try { requestedIds = JSON.parse(tr.requested_player_ids || "[]"); } catch (e) { requestedIds = []; }

      return {
        ...tr,
        offeredPlayers: offeredIds.map(id => roomPlayerById[id]).filter(Boolean),
        requestedPlayers: requestedIds.map(id => roomPlayerById[id]).filter(Boolean),
        fromTeam: teamInfoMap[tr.from_team_id] || { id: tr.from_team_id, name: tr.from_team_id, short_name: tr.from_team_id },
        toTeam: teamInfoMap[tr.to_team_id] || { id: tr.to_team_id, name: tr.to_team_id, short_name: tr.to_team_id }
      };
    });

    const liveAuction = liveAuctionRooms.get(roomId) || null;

    // Calculate End Bidding majority vote status
    const claimedParticipants = participants.filter(p => p.team_id !== null);
    const totalEligibleVoters = Math.max(1, claimedParticipants.length);
    const majorityNeeded = Math.floor(totalEligibleVoters / 2) + 1;
    const votedTeamIds = participants
      .filter(p => p.vote_end_bidding === 1 && p.team_id !== null)
      .map(p => p.team_id);

    const endBiddingVotes = {
      count: votedTeamIds.length,
      total: totalEligibleVoters,
      needed: majorityNeeded,
      votedTeamIds,
      isMajority: votedTeamIds.length >= majorityNeeded
    };

    // Query Player Sets with comprehensive auction statuses (including auction-sold players now in SQUAD)
    let rawAuctionPlayers = db.prepare(`
      SELECT rp.id, rp.player_id, rp.status, rp.price, rp.current_team_id, rp.auction_order,
             COALESCE(rp.set_name, pl.set_name, 'Set 10: Accelerated Pool') as set_name,
             COALESCE(rp.set_number, pl.set_number, 10) as set_number,
             COALESCE(rp.set_order, pl.set_order, 1) as set_order,
             COALESCE(rp.image_url, pl.image_url, 'https://api.dicebear.com/7.x/initials/svg?seed=' || pl.name) as image_url,
             pl.name, pl.role, pl.country, pl.is_overseas, pl.base_price,
             t.name as winning_team_name, t.short_name as winning_team_short
      FROM room_players rp
      JOIN players pl ON rp.player_id = pl.id
      LEFT JOIN teams t ON rp.current_team_id = t.id
      WHERE rp.room_id = ? AND (rp.status IN ('AUCTION_POOL', 'UNDER_HAMMER', 'SOLD', 'UNSOLD') OR (rp.status = 'SQUAD' AND rp.auction_order IS NOT NULL))
      ORDER BY rp.set_number ASC, rp.set_order ASC, rp.id ASC
    `).all(roomId);

    // If auction pool hasn't been instantiated yet (Lobby/Trade/Retention), show master auction pool sets
    if (rawAuctionPlayers.length === 0) {
      rawAuctionPlayers = db.prepare(`
        SELECT pl.id as id, pl.id as player_id, 'AUCTION_POOL' as status, pl.default_price as price, NULL as current_team_id,
               COALESCE(pl.set_name, 'Set 10: Accelerated Pool') as set_name,
               COALESCE(pl.set_number, 10) as set_number,
               COALESCE(pl.set_order, 1) as set_order,
               COALESCE(pl.image_url, 'https://api.dicebear.com/7.x/initials/svg?seed=' || pl.name) as image_url,
               pl.name, pl.role, pl.country, pl.is_overseas, pl.base_price,
               NULL as winning_team_name, NULL as winning_team_short
        FROM players pl
        WHERE pl.starting_team_id IS NULL OR pl.acquisition_type = 'Auction'
        ORDER BY pl.set_number ASC, pl.set_order ASC, pl.id ASC
      `).all();
    }

    // Group players into predefined Sets
    const setGroupsMap = new Map();
    for (const p of rawAuctionPlayers) {
      const sNum = p.set_number || 1;
      const sName = p.set_name || `Set ${sNum}`;

      if (!setGroupsMap.has(sNum)) {
        setGroupsMap.set(sNum, {
          setNumber: sNum,
          setName: sName,
          players: []
        });
      }

      let uiStatus = "Upcoming";
      if (p.status === "UNDER_HAMMER") uiStatus = "Currently Auctioning";
      else if (p.status === "SOLD" || (p.status === "SQUAD" && p.auction_order !== null)) uiStatus = "Sold";
      else if (p.status === "UNSOLD") uiStatus = "Unsold";

      setGroupsMap.get(sNum).players.push({
        ...p,
        auctionStatus: uiStatus
      });
    }

    const playerSets = Array.from(setGroupsMap.values()).map(set => {
      const allDone = set.players.length > 0 && set.players.every(p => p.auctionStatus === "Sold" || p.auctionStatus === "Unsold");
      const hasActive = set.players.some(p => p.auctionStatus === "Currently Auctioning");
      let setProgress = "Upcoming";
      if (allDone) setProgress = "Completed";
      else if (hasActive) setProgress = "Active";

      return {
        ...set,
        progress: setProgress,
        isCompleted: allDone,
        isActive: hasActive,
        isUpcoming: !allDone && !hasActive
      };
    });

    // Query recent activity feed for live auction & spectators
    const rawEvents = db.prepare(`
      SELECT e.*, t.name as team_name, t.short_name as team_short_name, t.color as team_color
      FROM room_events e
      LEFT JOIN teams t ON e.actor_team_id = t.id
      WHERE e.room_id = ?
      ORDER BY e.created_at DESC
      LIMIT 40
    `).all(roomId);

    const activityLog = rawEvents.map(e => {
      let parsedPayload = {};
      try {
        parsedPayload = JSON.parse(e.payload || "{}");
      } catch (err) {
        parsedPayload = {};
      }
      return {
        id: e.id,
        eventType: e.event_type,
        actorTeamId: e.actor_team_id,
        teamName: e.team_name,
        teamShortName: e.team_short_name,
        teamColor: e.team_color,
        payload: parsedPayload,
        createdAt: e.created_at
      };
    });

    return {
      seq: this.getSeq(roomId),
      serverTime: Date.now(),
      hostUrls: this.getHostUrls(),
      room,
      participants,
      teams: teamsWithSquads,
      trades: activeTrades,
      endBiddingVotes,
      lineups: lineupMap,
      playerSets,
      activityLog,
      liveAuction: liveAuction ? liveAuction.getState() : null
    };
  }

  static createRoom(hostName, sessionId) {
    const roomId = crypto.randomUUID();
    const roomCode = "IPL" + Math.floor(1000 + Math.random() * 9000); // e.g. IPL4821

    const tx = db.transaction(() => {
      // 1. Insert Room
      db.prepare(`
        INSERT INTO rooms (id, room_code, created_by, phase, max_participants, created_at)
        VALUES (?, ?, ?, 'LOBBY', 10, ?)
      `).run(roomId, roomCode, hostName, Date.now());

      // 2. Add Host as participant #1
      db.prepare(`
        INSERT INTO room_participants (id, room_id, session_id, user_name, is_host, is_spectator, joined_at)
        VALUES (?, ?, ?, ?, 1, 0, ?)
      `).run(crypto.randomUUID(), roomId, sessionId, hostName, Date.now());

      // 3. Initialize Starting Squads in room_players from master players
      const startingPlayers = db.prepare(`
        SELECT * FROM players WHERE starting_team_id IS NOT NULL
      `).all();

      const insertRoomPlayer = db.prepare(`
        INSERT INTO room_players (id, room_id, player_id, current_team_id, status, price, former_team_id, set_name, set_number, set_order, image_url)
        VALUES (?, ?, ?, ?, 'SQUAD', ?, ?, ?, ?, ?, ?)
      `);

      for (const p of startingPlayers) {
        insertRoomPlayer.run(
          crypto.randomUUID(),
          roomId,
          p.id,
          p.starting_team_id,
          p.default_price,
          p.starting_team_id,
          p.set_name || 'Open Pool',
          p.set_number || 1,
          p.set_order || 1,
          p.image_url
        );
      }

      // 4. Initialize Purses for all 10 teams
      const teams = db.prepare("SELECT id FROM teams").all();
      const insertPurse = db.prepare(`
        INSERT INTO room_purses (id, room_id, team_id, starting_purse, purse_remaining)
        VALUES (?, ?, ?, 125.0, 125.0)
      `);

      for (const t of teams) {
        insertPurse.run(crypto.randomUUID(), roomId, t.id);
      }
    });

    tx();
    return { roomId, roomCode };
  }

  static joinRoom(roomCode, userName, sessionId, isSpectator = false) {
    const clean = (roomCode || "").trim();
    // Allow matching by either room_code (e.g. IPL4821) or full roomId
    const room = db.prepare(`
      SELECT * FROM rooms 
      WHERE UPPER(room_code) = UPPER(?) OR id = ?
    `).get(clean, clean);

    if (!room) {
      return { success: false, error: "Room not found. Please verify the invite link or code." };
    }

    // Check if user is already a participant or spectator in the room
    const existing = db.prepare(`
      SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?
    `).get(room.id, sessionId);

    if (existing) {
      return {
        success: true,
        roomId: room.id,
        reconnected: true,
        isSpectator: existing.is_spectator === 1
      };
    }

    // Spectator Entry Handling
    if (isSpectator) {
      // Spectator restriction: close entry once auction has started
      if (room.phase === "AUCTION" || room.phase === "COMPLETED") {
        return {
          success: false,
          error: "The auction has already started. Spectator entry is closed."
        };
      }

      db.prepare(`
        INSERT INTO room_participants (id, room_id, session_id, user_name, is_host, is_spectator, joined_at)
        VALUES (?, ?, ?, ?, 0, 1, ?)
      `).run(crypto.randomUUID(), room.id, sessionId, userName, Date.now());

      return { success: true, roomId: room.id, isSpectator: true, reconnected: false };
    }

    if (room.phase !== "LOBBY") {
      const canSpectate = room.phase === "TRADING" || room.phase === "RETENTION";
      return {
        success: false,
        canJoinAsSpectator: canSpectate,
        roomCode: room.room_code,
        error: canSpectate
          ? "Franchise selection has closed for this room. Would you like to join as a spectator?"
          : room.phase === "AUCTION" || room.phase === "COMPLETED" || room.phase === "POST_AUCTION_TRADING"
            ? "The auction has already started. Entry is closed."
            : "This room has already started and is no longer accepting new entries."
      };
    }

    // Check if all franchise seats (max_participants, default 10) are already claimed
    const claimedCount = db.prepare(`
      SELECT COUNT(*) as c FROM room_participants WHERE room_id = ? AND team_id IS NOT NULL
    `).get(room.id).c;
    const maxSeats = room.max_participants || 10;
    if (claimedCount >= maxSeats) {
      return {
        success: false,
        roomFull: true,
        canJoinAsSpectator: true,
        roomCode: room.room_code,
        error: `This room is full (all ${maxSeats} franchises are claimed). Would you like to join as a spectator?`
      };
    }

    // Enter Lobby (user can then either claim an available team or click "Move to Spectator")
    db.prepare(`
      INSERT INTO room_participants (id, room_id, session_id, user_name, is_host, is_spectator, joined_at)
      VALUES (?, ?, ?, ?, 0, 0, ?)
    `).run(crypto.randomUUID(), room.id, sessionId, userName, Date.now());

    return { success: true, roomId: room.id, isSpectator: false, reconnected: false };
  }

  static setSpectatorMode(roomId, sessionId, isSpectator) {
    let result = { success: false };
    const tx = db.transaction(() => {
      const room = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
      if (!room) {
        result = { success: false, error: "Room not found." };
        return;
      }
      if (room.phase !== "LOBBY") {
        result = { success: false, error: "Switching between Player and Spectator is only allowed in the Lobby before the auction starts." };
        return;
      }

      const existing = db.prepare(`
        SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?
      `).get(roomId, sessionId);
      if (!existing) {
        result = { success: false, error: "Participant not found in this room." };
        return;
      }

      if (isSpectator) {
        // Release any claimed team back to the Lobby so others can claim it
        db.prepare(`
          UPDATE room_participants
          SET is_spectator = 1, team_id = NULL, retention_confirmed = 0, vote_end_bidding = 0
          WHERE room_id = ? AND session_id = ?
        `).run(roomId, sessionId);
      } else {
        db.prepare(`
          UPDATE room_participants
          SET is_spectator = 0
          WHERE room_id = ? AND session_id = ?
        `).run(roomId, sessionId);
      }

      result = { success: true, isSpectator: Boolean(isSpectator) };
    });

    tx();
    return result;
  }

  static claimTeam(roomId, sessionId, teamId) {
    let result = { success: false };
    const tx = db.transaction(() => {
      const room = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
      if (!room || room.phase !== "LOBBY") {
        result = { success: false, error: "Team selection is only available during the LOBBY phase." };
        return;
      }

      // Check if team is already claimed
      const alreadyClaimed = db.prepare(`
        SELECT * FROM room_participants WHERE room_id = ? AND team_id = ?
      `).get(roomId, teamId);

      if (alreadyClaimed) {
        result = { success: false, error: "This team has already been claimed by another participant." };
        return;
      }

      // Assign team to this participant
      db.prepare(`
        UPDATE room_participants SET team_id = ?
        WHERE room_id = ? AND session_id = ?
      `).run(teamId, roomId, sessionId);

      result = { success: true };
    });

    tx();
    return result;
  }

  /**
   * Handles a user leaving a room.
   * In LOBBY, non-host participants are removed (freeing their seat/team) and a leaving host ends the room.
   * After LOBBY, franchise owners keep their seat so they can rejoin, while spectators are removed.
   */
  static leaveRoom(roomId, sessionId) {
    let result = { success: false, roomEnded: false };
    const tx = db.transaction(() => {
      const room = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
      if (!room) {
        return;
      }

      const participant = db.prepare(`
        SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?
      `).get(roomId, sessionId);

      if (!participant) {
        return;
      }

      if (room.phase === "LOBBY") {
        if (participant.is_host === 1) {
          db.prepare("UPDATE rooms SET phase = 'ENDED' WHERE id = ?").run(roomId);
          result = { success: true, roomEnded: true };
          return;
        }
        db.prepare(`
          DELETE FROM room_participants WHERE room_id = ? AND session_id = ?
        `).run(roomId, sessionId);
        result = { success: true, roomEnded: false };
        return;
      }

      if (participant.is_spectator === 1) {
        db.prepare(`
          DELETE FROM room_participants WHERE room_id = ? AND session_id = ?
        `).run(roomId, sessionId);
      }

      result = { success: true, roomEnded: false };
    });

    tx();
    return result;
  }
}

