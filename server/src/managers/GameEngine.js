import { db } from "../db/schema.js";
import { RoomManager, liveAuctionRooms } from "./RoomManager.js";
import crypto from "crypto";

const phaseTimers = new Map();

function clearPhaseTimer(roomId) {
  const existing = phaseTimers.get(roomId);
  if (existing) {
    clearTimeout(existing);
    phaseTimers.delete(roomId);
  }
}

function schedulePhaseTimer(roomId, ms, fn) {
  clearPhaseTimer(roomId);
  const timer = setTimeout(() => {
    phaseTimers.delete(roomId);
    fn();
  }, ms);
  phaseTimers.set(roomId, timer);
}

export class AutomatedAuctioneer {
  constructor(roomId, io) {
    this.roomId = roomId;
    this.io = io;
    this.timerInterval = null;
    this.nextTimeout = null;
    this.currentPlayer = null;
    this.currentBid = 0;
    this.highestBidderTeamId = null;
    this.highestBidderTeamName = null;
    this.timer = 15;
    this.status = "IDLE"; // INTRODUCING, BIDDING, GOING_1, GOING_2, RTM_CHECK, SOLD, UNSOLD, FINISHED
    this.announcement = "";
    this.rtmFormerTeamId = null;
    this.rtmFormerTeamName = null;
    this.rtmTimer = 10;
    this.currentPlayerBids = [];
    this.deadlineAt = null;
    this.deadlineTimeout = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pausedStatus = null;
  }

  clearTimers() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.nextTimeout) {
      clearTimeout(this.nextTimeout);
      this.nextTimeout = null;
    }
    if (this.deadlineTimeout) {
      clearTimeout(this.deadlineTimeout);
      this.deadlineTimeout = null;
    }
  }

  scheduleDeadline(durationSec, onExpire) {
    this.clearTimers();
    const durationMs = durationSec * 1000;
    this.deadlineAt = Date.now() + durationMs;
    this.deadlineTimeout = setTimeout(() => {
      this.deadlineTimeout = null;
      this.deadlineAt = null;
      onExpire();
    }, durationMs);
  }

  pause() {
    if (this.isPaused) {
      return { success: false, error: "Auction is already paused." };
    }
    if (this.status !== "BIDDING" && this.status !== "RTM_CHECK") {
      return { success: false, error: "Auction can only be paused during active bidding or RTM check." };
    }

    const remainingMs = this.deadlineAt ? Math.max(1000, this.deadlineAt - Date.now()) : 10000;
    this.clearTimers();
    this.pausedStatus = this.status;
    this.pausedRemainingMs = remainingMs;
    this.isPaused = true;
    this.deadlineAt = null;
    const frozenSec = Math.ceil(remainingMs / 1000);
    if (this.pausedStatus === "RTM_CHECK") {
      this.rtmTimer = frozenSec;
    } else {
      this.timer = frozenSec;
    }
    this.announcement = `Auction PAUSED by Admin (${frozenSec}s remaining). Waiting for Admin to resume.`;
    this.broadcastState();
    return { success: true, isPaused: true };
  }

  resume() {
    if (!this.isPaused) {
      return { success: false, error: "Auction is not paused." };
    }
    const targetStatus = this.pausedStatus || "BIDDING";
    const sec = Math.max(1, Math.ceil((this.pausedRemainingMs || 10000) / 1000));
    this.isPaused = false;
    this.pausedStatus = null;
    this.pausedRemainingMs = null;
    this.status = targetStatus;

    if (targetStatus === "RTM_CHECK") {
      this.rtmTimer = sec;
      this.announcement = `Auction RESUMED by Admin! ${this.rtmFormerTeamName} has ${sec}s to decide on RTM.`;
      this.scheduleDeadline(sec, () => {
        this.finalizeSale(this.highestBidderTeamId, this.highestBidderTeamName, false);
      });
    } else {
      this.timer = sec;
      this.announcement = `Auction RESUMED by Admin! ${sec}s remaining for ${this.currentPlayer?.name || "player"}.`;
      this.scheduleDeadline(sec, () => this.handleBiddingExpired());
    }

    this.broadcastState();
    return { success: true, isPaused: false };
  }

  stop() {
    this.clearTimers();
    this.deadlineAt = null;
    this.isPaused = false;
    this.pausedStatus = null;
    this.pausedRemainingMs = null;
    this.status = "IDLE";
  }

  getState() {
    const now = Date.now();
    const remainingSec = this.deadlineAt ? Math.max(0, Math.ceil((this.deadlineAt - now) / 1000)) : 0;
    return {
      currentPlayer: this.currentPlayer,
      currentBid: this.currentBid,
      highestBidderTeamId: this.highestBidderTeamId,
      highestBidderTeamName: this.highestBidderTeamName,
      timer: this.status === "RTM_CHECK" ? 0 : (this.deadlineAt ? remainingSec : this.timer),
      status: this.status,
      isPaused: this.isPaused,
      announcement: this.announcement,
      rtmFormerTeamId: this.rtmFormerTeamId,
      rtmFormerTeamName: this.rtmFormerTeamName,
      rtmTimer: this.status === "RTM_CHECK" ? (this.deadlineAt ? remainingSec : this.rtmTimer) : 10,
      bids: this.currentPlayerBids,
      deadlineAt: this.deadlineAt,
      serverTime: now
    };
  }

  broadcastState() {
    this.io.to(this.roomId).emit("AUCTION_TICK", this.getState());
  }

  start() {
    this.nextPlayer();
  }

  nextPlayer() {
    this.clearTimers();

    // Pick next available player in AUCTION_POOL for this room deterministically by set_number and set_order
    const nextItem = db.prepare(`
      SELECT rp.*, pl.name, pl.role, pl.country, pl.is_overseas, pl.base_price,
             COALESCE(rp.image_url, pl.image_url) as image_url,
             COALESCE(rp.set_name, pl.set_name, 'Open Pool') as set_name,
             COALESCE(rp.set_number, pl.set_number, 1) as set_number,
             COALESCE(rp.set_order, pl.set_order, 1) as set_order,
             t.name as former_team_name, t.short_name as former_team_short
      FROM room_players rp
      JOIN players pl ON rp.player_id = pl.id
      LEFT JOIN teams t ON rp.former_team_id = t.id
      WHERE rp.room_id = ? AND (rp.status = 'AUCTION_POOL' OR rp.status = 'UNDER_HAMMER')
      ORDER BY rp.set_number ASC, rp.set_order ASC, rp.id ASC
      LIMIT 1
    `).get(this.roomId);

    if (!nextItem) {
      this.status = "FINISHED";
      this.timer = 0;
      this.deadlineAt = null;
      this.announcement = "The IPL 2027 Auction has concluded! 3-minute Post-Auction Trade Window is now open.";
      this.currentPlayer = null;
      liveAuctionRooms.delete(this.roomId);
      this.broadcastState();
      GameEngine.startPostAuctionTrading(this.roomId, this.io);
      return;
    }

    // Lock player as UNDER_HAMMER to prevent any duplicate selection
    db.prepare(`UPDATE room_players SET status = 'UNDER_HAMMER' WHERE id = ?`).run(nextItem.id);

    this.currentPlayer = nextItem;
    this.currentBid = nextItem.base_price || 0.30;
    this.highestBidderTeamId = null;
    this.highestBidderTeamName = null;
    this.currentPlayerBids = [];
    this.rtmFormerTeamId = nextItem.former_team_id || null;
    this.rtmFormerTeamName = nextItem.former_team_name || null;
    this.timer = 10; // Exactly 10 seconds if no one bids
    this.status = "BIDDING";
    this.announcement = `On the block: ${nextItem.name} (${nextItem.role}, ${nextItem.is_overseas ? "Overseas" : "India"}). Base price ₹${this.currentBid.toFixed(2)} Cr. 10s to open bid!`;

    this.startCountdown();
    this.broadcastState();
  }

  startCountdown() {
    // Authoritative server deadline for 10s opening clock (clients render smooth countdown locally)
    this.scheduleDeadline(10, () => this.handleBiddingExpired());
  }

  handleBiddingExpired() {
    this.clearTimers();
    this.deadlineAt = null;
    this.timer = 0;

    if (this.highestBidderTeamId) {
      // Bidding active and 15 seconds elapsed without higher bids -> Check RTM or Sold!
      const formerTeam = this.rtmFormerTeamId;
      if (formerTeam && formerTeam !== this.highestBidderTeamId) {
        const purse = db.prepare("SELECT * FROM room_purses WHERE room_id = ? AND team_id = ?").get(this.roomId, formerTeam);
        if (purse && purse.rtm_remaining > 0 && purse.purse_remaining >= this.currentBid) {
          this.status = "RTM_CHECK";
          this.rtmTimer = 10;
          this.announcement = `RTM Triggered! ${this.rtmFormerTeamName} has 10 seconds to exercise their Right to Match at ₹${this.currentBid.toFixed(2)} Cr!`;
          this.scheduleDeadline(10, () => {
            this.finalizeSale(this.highestBidderTeamId, this.highestBidderTeamName, false);
          });
          this.broadcastState();
          return;
        }
      }

      // No RTM or not eligible -> finalize sale
      this.finalizeSale(this.highestBidderTeamId, this.highestBidderTeamName, false);
    } else {
      // No one placed a bid in the first 10 seconds -> Player goes UNSOLD
      this.status = "UNSOLD";
      this.announcement = `${this.currentPlayer.name} remains UNSOLD!`;
      const nowTs = Date.now();
      const unsoldEventId = crypto.randomUUID();
      const newActivities = [];

      db.prepare(`
        UPDATE room_players SET status = 'UNSOLD' WHERE id = ?
      `).run(this.currentPlayer.id);

      db.prepare(`
        INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
        VALUES (?, ?, 'AUCTION_UNSOLD', NULL, ?, ?)
      `).run(
        unsoldEventId,
        this.roomId,
        JSON.stringify({ player: this.currentPlayer }),
        nowTs
      );

      newActivities.push({
        id: unsoldEventId,
        eventType: "AUCTION_UNSOLD",
        actorTeamId: null,
        teamName: null,
        teamShortName: null,
        teamColor: null,
        payload: { player: this.currentPlayer },
        createdAt: nowTs
      });

      // Check if current set has completed
      const curSetNum = this.currentPlayer.set_number;
      let setCompleted = false;
      if (curSetNum) {
        const remaining = db.prepare(`
          SELECT COUNT(*) as c FROM room_players
          WHERE room_id = ? AND set_number = ? AND status IN ('AUCTION_POOL', 'UNDER_HAMMER')
        `).get(this.roomId, curSetNum).c;
        if (remaining === 0) {
          setCompleted = true;
          const setEventId = crypto.randomUUID();
          db.prepare(`
            INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
            VALUES (?, ?, 'SET_COMPLETED', NULL, ?, ?)
          `).run(
            setEventId,
            this.roomId,
            JSON.stringify({ setName: this.currentPlayer.set_name, setNumber: curSetNum }),
            nowTs + 1
          );
          newActivities.unshift({
            id: setEventId,
            eventType: "SET_COMPLETED",
            actorTeamId: null,
            teamName: null,
            teamShortName: null,
            teamColor: null,
            payload: { setName: this.currentPlayer.set_name, setNumber: curSetNum },
            createdAt: nowTs + 1
          });
        }
      }

      this.broadcastState();

      // Emit differential patch (~350 bytes) instead of resending full 160 KB room state
      const { prevSeq, seq } = RoomManager.bumpSeq(this.roomId);
      this.io.to(this.roomId).emit("ROOM_PATCH", {
        prevSeq,
        seq,
        type: "PLAYER_UNSOLD",
        roomPlayerId: this.currentPlayer.id,
        setNumber: curSetNum,
        setCompleted,
        newActivities
      });

      // Immediate transition: no artificial delay or countdown between players
      setImmediate(() => {
        this.nextPlayer();
      });
    }
  }

  placeBid(teamId, teamName) {
    if (this.isPaused) {
      return { success: false, error: "Auction is currently paused by the Admin." };
    }
    if (this.status !== "BIDDING" && this.status !== "GOING_1" && this.status !== "GOING_2" && this.status !== "INTRODUCING") {
      return { success: false, error: "Bidding is currently closed for this player." };
    }

    if (this.highestBidderTeamId === teamId) {
      return { success: false, error: "Your team currently holds the highest bid!" };
    }

    // Calculate next bid amount
    let nextBid = 0;
    if (!this.highestBidderTeamId) {
      nextBid = this.currentPlayer.base_price;
    } else {
      let inc = 0.10;
      if (this.currentBid >= 5.0) inc = 0.50;
      else if (this.currentBid >= 2.0) inc = 0.25;
      else if (this.currentBid >= 1.0) inc = 0.20;
      nextBid = Number((this.currentBid + inc).toFixed(2));
    }

    // Validate squad & purse rules
    const purse = db.prepare("SELECT * FROM room_purses WHERE room_id = ? AND team_id = ?").get(this.roomId, teamId);
    if (!purse || purse.purse_remaining < nextBid) {
      return { success: false, error: `Insufficient purse! Remaining: ₹${purse ? purse.purse_remaining.toFixed(2) : 0} Cr.` };
    }

    // Squad limit check (max 25)
    const currentSquadCount = db.prepare(`
      SELECT count(*) as c FROM room_players WHERE room_id = ? AND current_team_id = ? AND status = 'SQUAD'
    `).get(this.roomId, teamId).c;

    if (currentSquadCount >= 25) {
      return { success: false, error: "Maximum squad limit of 25 players already reached!" };
    }

    // Overseas limit check (max 8)
    if (this.currentPlayer.is_overseas) {
      const overseasCount = db.prepare(`
        SELECT count(*) as c FROM room_players rp
        JOIN players pl ON rp.player_id = pl.id
        WHERE rp.room_id = ? AND rp.current_team_id = ? AND rp.status = 'SQUAD' AND pl.is_overseas = 1
      `).get(this.roomId, teamId).c;

      if (overseasCount >= 8) {
        return { success: false, error: "Maximum overseas limit of 8 players already reached!" };
      }
    }

    // Reserve calculation for min 18 players
    const needed = Math.max(0, 18 - (currentSquadCount + 1));
    const reserveNeeded = needed * 0.30;
    if ((purse.purse_remaining - nextBid) < reserveNeeded) {
      return { success: false, error: `Cannot bid! Must keep at least ₹${reserveNeeded.toFixed(2)} Cr reserve to reach minimum 18 players.` };
    }

    // Accept Bid
    this.currentBid = nextBid;
    this.highestBidderTeamId = teamId;
    this.highestBidderTeamName = teamName;
    this.timer = 15; // Reset countdown to exactly 15 seconds
    this.status = "BIDDING";
    this.announcement = `Bid of ₹${nextBid.toFixed(2)} Cr placed by ${teamName}! 15s on the clock.`;

    // Reset authoritative 15s deadline on the server
    this.scheduleDeadline(15, () => this.handleBiddingExpired());

    const bidId = crypto.randomUUID();
    const eventId = crypto.randomUUID();
    const nowTs = Date.now();
    const newBid = {
      id: bidId,
      room_id: this.roomId,
      player_id: this.currentPlayer.player_id,
      team_id: teamId,
      team_name: teamName,
      bid_amount: nextBid,
      created_at: nowTs
    };
    this.currentPlayerBids.unshift(newBid);

    db.prepare(`
      INSERT INTO auction_bids (id, room_id, player_id, team_id, bid_amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(bidId, this.roomId, this.currentPlayer.player_id, teamId, nextBid, nowTs);

    const teamInfo = db.prepare("SELECT name, short_name, color FROM teams WHERE id = ?").get(teamId);
    const eventPayload = {
      player: { id: this.currentPlayer.id, name: this.currentPlayer.name, role: this.currentPlayer.role },
      amount: nextBid,
      teamName
    };

    // Log bid event for real-time live activity history feed
    db.prepare(`
      INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
      VALUES (?, ?, 'BID_PLACED', ?, ?, ?)
    `).run(
      eventId,
      this.roomId,
      teamId,
      JSON.stringify(eventPayload),
      nowTs
    );

    const newActivity = {
      id: eventId,
      eventType: "BID_PLACED",
      actorTeamId: teamId,
      teamName: teamInfo?.name || teamName,
      teamShortName: teamInfo?.short_name || teamId,
      teamColor: teamInfo?.color || null,
      payload: eventPayload,
      createdAt: nowTs
    };

    // Emit compact differential bid patch (~380B) instead of resending currentPlayer + full bid history
    const { prevSeq, seq } = RoomManager.bumpSeq(this.roomId);
    this.io.to(this.roomId).emit("AUCTION_BID_PATCH", {
      prevSeq,
      seq,
      roomPlayerId: this.currentPlayer.id,
      playerId: this.currentPlayer.player_id,
      currentBid: this.currentBid,
      highestBidderTeamId: this.highestBidderTeamId,
      highestBidderTeamName: this.highestBidderTeamName,
      timer: 15,
      deadlineAt: this.deadlineAt,
      serverTime: nowTs,
      status: "BIDDING",
      announcement: this.announcement,
      newBid,
      newActivity
    });

    return { success: true, nextBid };
  }

  exerciseRTM(teamId, teamName) {
    if (this.isPaused) {
      return { success: false, error: "Auction is currently paused by the Admin." };
    }
    if (this.status !== "RTM_CHECK" || teamId !== this.rtmFormerTeamId) {
      return { success: false, error: "RTM is not active for your team." };
    }

    this.clearTimers();
    this.finalizeSale(teamId, teamName, true);
    return { success: true };
  }

  declineRTM(teamId) {
    if (this.isPaused) {
      return { success: false, error: "Auction is currently paused by the Admin." };
    }
    if (this.status !== "RTM_CHECK" || teamId !== this.rtmFormerTeamId) {
      return { success: false, error: "RTM is not active for your team." };
    }

    this.clearTimers();
    this.finalizeSale(this.highestBidderTeamId, this.highestBidderTeamName, false);
    return { success: true };
  }

  finalizeSale(winningTeamId, winningTeamName, viaRTM = false) {
    this.clearTimers();
    this.deadlineAt = null;
    this.timer = 0;
    this.status = "SOLD";
    this.announcement = `SOLD! ${this.currentPlayer.name} sold to ${winningTeamName} for ₹${this.currentBid.toFixed(2)} Cr${viaRTM ? " (via RTM!)" : "!"}`;

    const nowTs = Date.now();
    const soldEventId = crypto.randomUUID();
    const newActivities = [];

    const tx = db.transaction(() => {
      // 1. Assign player to team (keep auction_order = 1 so player remains tracked as Sold in Player Sets)
      db.prepare(`
        UPDATE room_players
        SET status = 'SQUAD', current_team_id = ?, price = ?, auction_order = 1
        WHERE id = ?
      `).run(winningTeamId, this.currentBid, this.currentPlayer.id);

      // 2. Deduct purse
      db.prepare(`
        UPDATE room_purses
        SET auction_spent = auction_spent + ?,
            purse_remaining = purse_remaining - ?,
            rtm_remaining = CASE WHEN ? = 1 THEN rtm_remaining - 1 ELSE rtm_remaining END
        WHERE room_id = ? AND team_id = ?
      `).run(this.currentBid, this.currentBid, viaRTM ? 1 : 0, this.roomId, winningTeamId);

      // 3. Log event
      db.prepare(`
        INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
        VALUES (?, ?, 'AUCTION_SOLD', ?, ?, ?)
      `).run(
        soldEventId,
        this.roomId,
        winningTeamId,
        JSON.stringify({ player: this.currentPlayer, price: this.currentBid, viaRTM }),
        nowTs
      );
    });

    tx();

    const winningTeamInfo = db.prepare("SELECT name, short_name, color FROM teams WHERE id = ?").get(winningTeamId);
    newActivities.push({
      id: soldEventId,
      eventType: "AUCTION_SOLD",
      actorTeamId: winningTeamId,
      teamName: winningTeamInfo?.name || winningTeamName,
      teamShortName: winningTeamInfo?.short_name || winningTeamId,
      teamColor: winningTeamInfo?.color || null,
      payload: { player: { id: this.currentPlayer.id, name: this.currentPlayer.name, role: this.currentPlayer.role }, price: this.currentBid, viaRTM },
      createdAt: nowTs
    });

    // Check if current set has completed
    const curSetNum = this.currentPlayer.set_number;
    let setCompleted = false;
    if (curSetNum) {
      const remaining = db.prepare(`
        SELECT COUNT(*) as c FROM room_players
        WHERE room_id = ? AND set_number = ? AND status IN ('AUCTION_POOL', 'UNDER_HAMMER')
      `).get(this.roomId, curSetNum).c;
      if (remaining === 0) {
        setCompleted = true;
        const setEventId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
          VALUES (?, ?, 'SET_COMPLETED', NULL, ?, ?)
        `).run(
          setEventId,
          this.roomId,
          JSON.stringify({ setName: this.currentPlayer.set_name, setNumber: curSetNum }),
          nowTs + 1
        );
        newActivities.unshift({
          id: setEventId,
          eventType: "SET_COMPLETED",
          actorTeamId: null,
          teamName: null,
          teamShortName: null,
          teamColor: null,
          payload: { setName: this.currentPlayer.set_name, setNumber: curSetNum },
          createdAt: nowTs + 1
        });
      }
    }

    const squadPlayer = db.prepare(`
      SELECT rp.*, pl.name, pl.role, pl.country, pl.is_overseas, pl.acquisition_type as orig_acq,
             COALESCE(rp.image_url, pl.image_url) as image_url
      FROM room_players rp
      JOIN players pl ON rp.player_id = pl.id
      WHERE rp.id = ?
    `).get(this.currentPlayer.id);

    const updatedPurse = db.prepare(`
      SELECT * FROM room_purses WHERE room_id = ? AND team_id = ?
    `).get(this.roomId, winningTeamId);

    this.broadcastState();

    // Emit compact differential sale patch (~850B) instead of resending full 160 KB room state
    const { prevSeq, seq } = RoomManager.bumpSeq(this.roomId);
    this.io.to(this.roomId).emit("ROOM_PATCH", {
      prevSeq,
      seq,
      type: "PLAYER_SOLD",
      roomPlayerId: this.currentPlayer.id,
      setNumber: curSetNum,
      setCompleted,
      winningTeamId,
      winningTeamShort: winningTeamInfo?.short_name || winningTeamId,
      winningTeamName: winningTeamInfo?.name || winningTeamName,
      price: this.currentBid,
      viaRTM,
      squadPlayer,
      updatedPurse,
      newActivities
    });

    // Immediate transition: no artificial delay or countdown between players
    setImmediate(() => {
      this.nextPlayer();
    });
  }
}

export class GameEngine {
  static startTrading(roomId, io) {
    const duration = 300; // 5 minutes (300 seconds)
    const endsAt = Date.now() + duration * 1000;

    db.prepare(`
      UPDATE rooms
      SET phase = 'TRADING', phase_started_at = ?, phase_ends_at = ?
      WHERE id = ?
    `).run(Date.now(), endsAt, roomId);

    RoomManager.bumpSeq(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));

    // Server-authoritative timer for 300 seconds
    schedulePhaseTimer(roomId, duration * 1000, () => {
      const room = db.prepare("SELECT phase FROM rooms WHERE id = ?").get(roomId);
      if (room && room.phase === "TRADING") {
        this.closeTrading(roomId, io);
      }
    });
  }

  static closeTrading(roomId, io) {
    clearPhaseTimer(roomId);
    // Expire all pending trades
    db.prepare(`
      UPDATE trades SET status = 'EXPIRED' WHERE room_id = ? AND status = 'PENDING'
    `).run(roomId);

    const retentionDuration = 180; // 3 minutes (180 seconds)
    const nowTs = Date.now();
    const endsAt = nowTs + retentionDuration * 1000;

    db.prepare(`
      UPDATE rooms SET phase = 'RETENTION', phase_started_at = ?, phase_ends_at = ? WHERE id = ?
    `).run(nowTs, endsAt, roomId);

    RoomManager.bumpSeq(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));

    // Server-authoritative 3-minute timer for Retention phase
    schedulePhaseTimer(roomId, retentionDuration * 1000, () => {
      const room = db.prepare("SELECT phase FROM rooms WHERE id = ?").get(roomId);
      if (room && room.phase === "RETENTION") {
        this.autoConfirmPendingRetentions(roomId);
        this.finalizeRetentionAndStartAuction(roomId, io);
      }
    });
  }

  static startPostAuctionTrading(roomId, io) {
    const duration = 180; // 3 minutes (180 seconds)
    const nowTs = Date.now();
    const endsAt = nowTs + duration * 1000;

    db.prepare(`
      UPDATE rooms
      SET phase = 'POST_AUCTION_TRADING', phase_started_at = ?, phase_ends_at = ?
      WHERE id = ?
    `).run(nowTs, endsAt, roomId);

    RoomManager.bumpSeq(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));

    schedulePhaseTimer(roomId, duration * 1000, () => {
      const room = db.prepare("SELECT phase FROM rooms WHERE id = ?").get(roomId);
      if (room && room.phase === "POST_AUCTION_TRADING") {
        this.closePostAuctionTrading(roomId, io);
      }
    });
  }

  static closePostAuctionTrading(roomId, io) {
    clearPhaseTimer(roomId);
    db.prepare(`
      UPDATE trades SET status = 'EXPIRED' WHERE room_id = ? AND status = 'PENDING'
    `).run(roomId);

    db.prepare(`
      UPDATE rooms SET phase = 'COMPLETED', phase_ends_at = NULL WHERE id = ?
    `).run(roomId);

    RoomManager.bumpSeq(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));
  }

  static proposeTrade(roomId, sessionId, { toTeamId, offeredPlayerIds, requestedPlayerIds, offeredCash, requestedCash }) {
    const participant = db.prepare("SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?").get(roomId, sessionId);
    if (!participant || !participant.team_id) {
      return { success: false, error: "Only claimed team owners can propose trades." };
    }

    const fromTeamId = participant.team_id;
    if (fromTeamId === toTeamId) {
      return { success: false, error: "Cannot trade with your own team." };
    }

    const tradeId = crypto.randomUUID();
    const nowTs = Date.now();
    db.prepare(`
      INSERT INTO trades (id, room_id, from_team_id, to_team_id, offered_player_ids, requested_player_ids, offered_cash, requested_cash, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
    `).run(
      tradeId,
      roomId,
      fromTeamId,
      toTeamId,
      JSON.stringify(offeredPlayerIds || []),
      JSON.stringify(requestedPlayerIds || []),
      Number(offeredCash || 0),
      Number(requestedCash || 0),
      nowTs
    );

    const toTeamRow = db.prepare("SELECT short_name, name FROM teams WHERE id = ?").get(toTeamId);
    db.prepare(`
      INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
      VALUES (?, ?, 'TRADE_PROPOSED', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      roomId,
      fromTeamId,
      JSON.stringify({
        tradeId,
        fromTeamId,
        toTeamId,
        toTeamName: toTeamRow?.name || toTeamId,
        offeredCount: (offeredPlayerIds || []).length,
        requestedCount: (requestedPlayerIds || []).length,
        offeredCash: Number(offeredCash || 0)
      }),
      nowTs
    );

    return { success: true };
  }

  static respondTrade(roomId, sessionId, tradeId, accept) {
    const participant = db.prepare("SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?").get(roomId, sessionId);
    if (!participant || !participant.team_id) {
      return { success: false, error: "Unauthorized." };
    }

    const trade = db.prepare("SELECT * FROM trades WHERE id = ? AND room_id = ?").get(tradeId, roomId);
    if (!trade || trade.status !== "PENDING") {
      return { success: false, error: "Trade is no longer pending." };
    }

    if (trade.to_team_id !== participant.team_id) {
      return { success: false, error: "Only the receiving team can respond to this trade proposal." };
    }

    let result = { success: false };
    const fromTeamRow = db.prepare("SELECT short_name, name FROM teams WHERE id = ?").get(trade.from_team_id);

    if (!accept) {
      db.prepare("UPDATE trades SET status = 'REJECTED', resolved_at = ? WHERE id = ?").run(Date.now(), tradeId);
      db.prepare(`
        INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
        VALUES (?, ?, 'TRADE_REJECTED', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        roomId,
        trade.to_team_id,
        JSON.stringify({ tradeId, fromTeamId: trade.from_team_id, fromTeamName: fromTeamRow?.name || trade.from_team_id, toTeamId: trade.to_team_id }),
        Date.now()
      );
      return { success: true };
    }

    // Atomic trade transfer
    const tx = db.transaction(() => {
      const offeredIds = JSON.parse(trade.offered_player_ids);
      const requestedIds = JSON.parse(trade.requested_player_ids);

      // Transfer offered players to recipient
      for (const pId of offeredIds) {
        db.prepare(`
          UPDATE room_players SET current_team_id = ? WHERE room_id = ? AND id = ?
        `).run(trade.to_team_id, roomId, pId);
      }

      // Transfer requested players to sender
      for (const pId of requestedIds) {
        db.prepare(`
          UPDATE room_players SET current_team_id = ? WHERE room_id = ? AND id = ?
        `).run(trade.from_team_id, roomId, pId);
      }

      // Cash adjustments
      if (trade.offered_cash > 0) {
        db.prepare(`UPDATE room_purses SET trade_adjustments = trade_adjustments - ? WHERE room_id = ? AND team_id = ?`).run(trade.offered_cash, roomId, trade.from_team_id);
        db.prepare(`UPDATE room_purses SET trade_adjustments = trade_adjustments + ? WHERE room_id = ? AND team_id = ?`).run(trade.offered_cash, roomId, trade.to_team_id);
      }
      if (trade.requested_cash > 0) {
        db.prepare(`UPDATE room_purses SET trade_adjustments = trade_adjustments + ? WHERE room_id = ? AND team_id = ?`).run(trade.requested_cash, roomId, trade.from_team_id);
        db.prepare(`UPDATE room_purses SET trade_adjustments = trade_adjustments - ? WHERE room_id = ? AND team_id = ?`).run(trade.requested_cash, roomId, trade.to_team_id);
      }

      // Recalculate purse_remaining preview after trade cash adjustments
      db.prepare(`UPDATE room_purses SET purse_remaining = starting_purse - contract_deductions + trade_adjustments - auction_spent WHERE room_id = ? AND team_id IN (?, ?)`).run(roomId, trade.from_team_id, trade.to_team_id);

      db.prepare("UPDATE trades SET status = 'ACCEPTED', resolved_at = ? WHERE id = ?").run(Date.now(), tradeId);
      db.prepare(`
        INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
        VALUES (?, ?, 'TRADE_ACCEPTED', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        roomId,
        trade.to_team_id,
        JSON.stringify({
          tradeId,
          fromTeamId: trade.from_team_id,
          fromTeamName: fromTeamRow?.name || trade.from_team_id,
          toTeamId: trade.to_team_id,
          offeredCount: offeredIds.length,
          requestedCount: requestedIds.length,
          offeredCash: trade.offered_cash
        }),
        Date.now()
      );
      result = { success: true };
    });

    tx();
    return result;
  }

  static submitRetention(roomId, sessionId, { retainedPlayerIds = [], releasedPlayerIds = [], uncappedPlayerId = null }) {
    const participant = db.prepare("SELECT * FROM room_participants WHERE room_id = ? AND session_id = ?").get(roomId, sessionId);
    if (!participant || !participant.team_id) {
      return { success: false, error: "Unauthorized." };
    }

    if (retainedPlayerIds.length > 6) {
      return { success: false, error: "Maximum retention limit is 6 players." };
    }

    let uncappedCount = 0;
    let cappedCount = 0;

    for (const id of retainedPlayerIds) {
      const rp = db.prepare(`
        SELECT rp.*, pl.is_overseas, pl.country
        FROM room_players rp
        JOIN players pl ON rp.player_id = pl.id
        WHERE rp.room_id = ? AND rp.id = ?
      `).get(roomId, id);

      if (!rp) continue;

      const isUncappedCandidate = rp.is_overseas === 0 && (rp.price <= 4.0 || rp.orig_acq === "Retained");
      if (id === uncappedPlayerId && isUncappedCandidate) {
        uncappedCount++;
      } else {
        cappedCount++;
      }
    }

    if (cappedCount > 5) {
      return { success: false, error: "Maximum 5 capped players can be retained." };
    }
    if (uncappedCount > 1) {
      return { success: false, error: "Maximum 1 uncapped player can be retained." };
    }

    const tx = db.transaction(() => {
      // Mark released players
      for (const id of releasedPlayerIds) {
        db.prepare(`
          UPDATE room_players
          SET status = 'RELEASED', former_team_id = current_team_id, current_team_id = NULL
          WHERE room_id = ? AND id = ?
        `).run(roomId, id);
      }

      // Mark retained players
      for (const id of retainedPlayerIds) {
        db.prepare(`
          UPDATE room_players
          SET status = 'SQUAD'
          WHERE room_id = ? AND id = ?
        `).run(roomId, id);
      }

      // Mark participant retention as confirmed
      db.prepare(`
        UPDATE room_participants
        SET retention_confirmed = 1
        WHERE room_id = ? AND session_id = ?
      `).run(roomId, sessionId);

      // Update live purse deduction preview immediately for spectators & teams
      const retainedCost = db.prepare(`
        SELECT COALESCE(SUM(price), 0) as total
        FROM room_players
        WHERE room_id = ? AND current_team_id = ? AND status = 'SQUAD'
      `).get(roomId, participant.team_id).total;

      db.prepare(`
        UPDATE room_purses
        SET contract_deductions = ?,
            purse_remaining = starting_purse - ? + trade_adjustments
        WHERE room_id = ? AND team_id = ?
      `).run(retainedCost, retainedCost, roomId, participant.team_id);

      db.prepare(`
        INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
        VALUES (?, ?, 'RETENTION_CONFIRMED', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        roomId,
        participant.team_id,
        JSON.stringify({
          retainedCount: retainedPlayerIds.length,
          releasedCount: releasedPlayerIds.length,
          retainedCost
        }),
        Date.now()
      );
    });

    tx();
    return { success: true };
  }

  /**
   * Auto-confirms any claimed team that has not submitted retention by retaining the first 5 players in their squad list.
   */
  static autoConfirmPendingRetentions(roomId) {
    const pendingParticipants = db.prepare(`
      SELECT session_id, team_id
      FROM room_participants
      WHERE room_id = ? AND team_id IS NOT NULL AND retention_confirmed = 0
    `).all(roomId);

    if (pendingParticipants.length === 0) return;

    const tx = db.transaction(() => {
      for (const participant of pendingParticipants) {
        const squad = db.prepare(`
          SELECT id, price
          FROM room_players
          WHERE room_id = ? AND current_team_id = ? AND status = 'SQUAD'
        `).all(roomId, participant.team_id);

        const retained = squad.slice(0, 5);
        const released = squad.slice(5);

        for (const p of released) {
          db.prepare(`
            UPDATE room_players
            SET status = 'RELEASED', former_team_id = current_team_id, current_team_id = NULL
            WHERE room_id = ? AND id = ?
          `).run(roomId, p.id);
        }

        db.prepare(`
          UPDATE room_participants
          SET retention_confirmed = 1
          WHERE room_id = ? AND session_id = ?
        `).run(roomId, participant.session_id);

        const retainedCost = retained.reduce((sum, p) => sum + (p.price || 0), 0);

        db.prepare(`
          UPDATE room_purses
          SET contract_deductions = ?,
              purse_remaining = starting_purse - ? + trade_adjustments
          WHERE room_id = ? AND team_id = ?
        `).run(retainedCost, retainedCost, roomId, participant.team_id);

        db.prepare(`
          INSERT INTO room_events (id, room_id, event_type, actor_team_id, payload, created_at)
          VALUES (?, ?, 'RETENTION_CONFIRMED', ?, ?, ?)
        `).run(
          crypto.randomUUID(),
          roomId,
          participant.team_id,
          JSON.stringify({
            retainedCount: retained.length,
            releasedCount: released.length,
            retainedCost,
            autoConfirmed: true
          }),
          Date.now()
        );
      }
    });

    tx();
  }

  static finalizeRetentionAndStartAuction(roomId, io) {
    const room = db.prepare("SELECT phase, phase_ends_at FROM rooms WHERE id = ?").get(roomId);
    if (room && room.phase === "RETENTION" && room.phase_ends_at && Date.now() >= room.phase_ends_at) {
      this.autoConfirmPendingRetentions(roomId);
    }

    // Verify all claimed teams have confirmed retentions (if 3-min timer hasn't expired yet)
    const pendingParticipants = db.prepare(`
      SELECT p.user_name, t.short_name
      FROM room_participants p
      LEFT JOIN teams t ON p.team_id = t.id
      WHERE p.room_id = ? AND p.team_id IS NOT NULL AND p.retention_confirmed = 0
    `).all(roomId);

    if (pendingParticipants.length > 0) {
      const pendingNames = pendingParticipants.map(p => p.short_name || p.user_name).join(", ");
      return {
        success: false,
        error: `Cannot proceed to auction! All players must confirm their retentions first (or wait for the 3-min timer). Pending: ${pendingNames}`
      };
    }

    clearPhaseTimer(roomId);

    const tx = db.transaction(() => {
      // 1. Calculate each team's contract deductions & purse
      const teams = db.prepare("SELECT id FROM teams").all();
      for (const t of teams) {
        const retainedCost = db.prepare(`
          SELECT COALESCE(SUM(price), 0) as total
          FROM room_players
          WHERE room_id = ? AND current_team_id = ? AND status = 'SQUAD'
        `).get(roomId, t.id).total;

        db.prepare(`
          UPDATE room_purses
          SET contract_deductions = ?,
              purse_remaining = starting_purse - ? + trade_adjustments
          WHERE room_id = ? AND team_id = ?
        `).run(retainedCost, retainedCost, roomId, t.id);
      }

      // 2. Put all released players into AUCTION_POOL
      db.prepare(`
        UPDATE room_players SET status = 'AUCTION_POOL' WHERE room_id = ? AND status = 'RELEASED'
      `).run(roomId);

      // 3. Add New Pool Candidates from master players who aren't in this room yet
      const newPoolMaster = db.prepare(`
        SELECT * FROM players WHERE starting_team_id IS NULL
      `).all();

      const insertPool = db.prepare(`
        INSERT OR IGNORE INTO room_players (id, room_id, player_id, current_team_id, status, price, former_team_id, set_name, set_number, set_order, image_url)
        VALUES (?, ?, ?, NULL, 'AUCTION_POOL', ?, NULL, ?, ?, ?, ?)
      `);

      for (const p of newPoolMaster) {
        insertPool.run(
          crypto.randomUUID(),
          roomId,
          p.id,
          p.default_price,
          p.set_name || 'Open Pool',
          p.set_number || 10,
          p.set_order || 1,
          p.image_url
        );
      }

      // Sync set metadata and avatars for all players in AUCTION_POOL from master players table
      db.prepare(`
        UPDATE room_players
        SET set_name = COALESCE((SELECT set_name FROM players WHERE players.id = room_players.player_id), 'Open Pool'),
            set_number = COALESCE((SELECT set_number FROM players WHERE players.id = room_players.player_id), 1),
            set_order = COALESCE((SELECT set_order FROM players WHERE players.id = room_players.player_id), 1),
            image_url = COALESCE((SELECT image_url FROM players WHERE players.id = room_players.player_id), room_players.image_url)
        WHERE room_id = ? AND (status = 'AUCTION_POOL' OR status = 'RELEASED')
      `).run(roomId);

      // Re-sequence set_order cleanly per set_number for all auction pool players in this room
      const setNumbers = db.prepare(`
        SELECT DISTINCT set_number FROM room_players WHERE room_id = ? AND status = 'AUCTION_POOL' ORDER BY set_number ASC
      `).all(roomId);

      for (const row of setNumbers) {
        const poolPlayersInSet = db.prepare(`
          SELECT id FROM room_players 
          WHERE room_id = ? AND status = 'AUCTION_POOL' AND set_number = ?
          ORDER BY price DESC, id ASC
        `).all(roomId, row.set_number);

        let orderIdx = 1;
        const updateOrderStmt = db.prepare(`UPDATE room_players SET set_order = ? WHERE id = ?`);
        for (const p of poolPlayersInSet) {
          updateOrderStmt.run(orderIdx++, p.id);
        }
      }

      // 4. Update room phase to AUCTION
      db.prepare(`
        UPDATE rooms SET phase = 'AUCTION', phase_started_at = ?, phase_ends_at = NULL WHERE id = ?
      `).run(Date.now(), roomId);
    });

    tx();

    // 5. Initialize & start Automated Auctioneer (safely stopping any previous instance)
    const existing = liveAuctionRooms.get(roomId);
    if (existing) {
      existing.stop();
    }
    const auctioneer = new AutomatedAuctioneer(roomId, io);
    liveAuctionRooms.set(roomId, auctioneer);
    auctioneer.start();

    RoomManager.bumpSeq(roomId);
    io.to(roomId).emit("ROOM_STATE_UPDATED", RoomManager.getFullRoomState(roomId));
    return { success: true };
  }
}
