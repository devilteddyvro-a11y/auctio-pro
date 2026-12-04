import { io } from "socket.io-client";

// Resolve connection target:
// Supports optional public VITE_BACKEND_URL when static frontend is hosted on a separate CDN;
// defaults to local backend in Vite dev or same-origin in single-service production.
const configuredBackendOrigin = (import.meta.env?.VITE_BACKEND_URL || "").replace(/\/+$/, "");

const socketUrl =
  configuredBackendOrigin ||
  (window.location.port === "3000" || window.location.port === "5173"
    ? `http://${window.location.hostname}:4000`
    : window.location.origin);

export function apiUrl(pathname) {
  return configuredBackendOrigin ? `${configuredBackendOrigin}${pathname}` : pathname;
}

export const socket = io(socketUrl, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 20000,
  transports: ["websocket", "polling"]
});

// Helper for session token
export function getOrCreateSessionId() {
  let id = localStorage.getItem("ipl_auction_session_id");
  if (!id) {
    id = "sess_" + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
    localStorage.setItem("ipl_auction_session_id", id);
  }
  return id;
}

export function getSavedUserName() {
  return localStorage.getItem("ipl_auction_user_name") || "";
}

export function saveUserName(name) {
  localStorage.setItem("ipl_auction_user_name", name);
}
