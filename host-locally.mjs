import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicUrlFile = path.join(__dirname, "public_url.txt");
const cloudflaredBin = path.join(__dirname, "cloudflared.exe");

// Clear any stale tunnel URL from a previous run
try {
  if (fs.existsSync(publicUrlFile)) fs.unlinkSync(publicUrlFile);
} catch {}

process.env.NO_AUTO_LISTEN = "1";
const PORT = Number(process.env.PORT || 4000);

const { server, io } = await import(pathToFileURL(path.join(__dirname, "server/src/index.js")).href);
const { RoomManager } = await import(pathToFileURL(path.join(__dirname, "server/src/managers/RoomManager.js")).href);
const { db } = await import(pathToFileURL(path.join(__dirname, "server/src/db/schema.js")).href);

await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(PORT, "0.0.0.0", resolve);
});

const initialUrls = RoomManager.getHostUrls();
console.log("==========================================================");
console.log(`IPL 2027 Auction Local Server running on port ${PORT}`);
console.log(`  Local Admin URL : http://localhost:${PORT}`);
if (initialUrls.lanUrl) {
  console.log(`  Same-Wi-Fi URL  : ${initialUrls.lanUrl}`);
}
console.log("Starting Cloudflare Public Tunnel for external sharing...");
console.log("==========================================================");

let tunnelProc = null;

if (fs.existsSync(cloudflaredBin)) {
  tunnelProc = spawn(cloudflaredBin, ["tunnel", "--url", `http://localhost:${PORT}`, "--no-autoupdate"], {
    cwd: __dirname,
    stdio: ["ignore", "pipe", "pipe"]
  });

  let announced = false;
  const parseTunnelOutput = (chunk) => {
    const text = chunk.toString("utf8");
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match && !announced) {
      announced = true;
      const tunnelUrl = match[0];
      try {
        fs.writeFileSync(publicUrlFile, tunnelUrl, "utf8");
      } catch {}

      console.log("\n==========================================================");
      console.log("PUBLIC WORKING LINK READY (Share with participants/spectators):");
      console.log(`  ${tunnelUrl}`);
      if (initialUrls.lanUrl) {
        console.log(`  ${initialUrls.lanUrl}  (Fast Same-Wi-Fi backup)`);
      }
      console.log("Room Admin 'Copy Invite Link' buttons now use this public URL automatically!");
      console.log("Keep this window open for the duration of the auction.");
      console.log("==========================================================\n");

      // Refresh hostUrls in any active rooms so open Lobby/Header tabs immediately pick up the public link
      try {
        const activeRooms = db.prepare("SELECT id FROM rooms WHERE phase != 'ENDED'").all();
        for (const r of activeRooms) {
          RoomManager.bumpSeq(r.id);
          const st = RoomManager.getFullRoomState(r.id);
          if (st) io.to(r.id).emit("ROOM_STATE_UPDATED", st);
        }
      } catch {}
    }
  };

  tunnelProc.stdout.on("data", parseTunnelOutput);
  tunnelProc.stderr.on("data", parseTunnelOutput);
  tunnelProc.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.warn(`Cloudflare tunnel exited (code ${code}). Same-Wi-Fi URL remains active.`);
    }
  });
} else {
  console.warn("cloudflared.exe not found in project root — running in Local / Same-Wi-Fi mode only.");
}

function shutdown() {
  try {
    if (fs.existsSync(publicUrlFile)) fs.unlinkSync(publicUrlFile);
  } catch {}
  if (tunnelProc) {
    try { tunnelProc.kill(); } catch {}
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
