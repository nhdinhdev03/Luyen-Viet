/**
 * Multiplayer Room REST API & sessionStorage helpers
 * Preserves exact /api/rooms contract from server.mjs
 */

const SESSION_PLAYER_ID_KEY = "vocaquill_mp_player_id";
const SESSION_PLAYER_NAME_KEY = "vocaquill_mp_player_name";
const SESSION_ACTIVE_ROOM_KEY = "vocaquill_mp_active_room";

export function getOrCreatePlayerId() {
  try {
    let id = sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
    if (!id) {
      id = `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(SESSION_PLAYER_ID_KEY, id);
    }
    return id;
  } catch {
    return `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function setPlayerId(id) {
  try {
    if (id) sessionStorage.setItem(SESSION_PLAYER_ID_KEY, id);
  } catch {}
}

export function getSavedPlayerName() {
  try {
    return sessionStorage.getItem(SESSION_PLAYER_NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function savePlayerName(name) {
  try {
    if (name) sessionStorage.setItem(SESSION_PLAYER_NAME_KEY, name);
  } catch {}
}

export function saveActiveRoomSession(code, gameType, deckId) {
  try {
    if (code) {
      sessionStorage.setItem(
        SESSION_ACTIVE_ROOM_KEY,
        JSON.stringify({ code, gameType, deckId: deckId || "" })
      );
    } else {
      sessionStorage.removeItem(SESSION_ACTIVE_ROOM_KEY);
    }
  } catch {}
}

export function loadActiveRoomSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_ACTIVE_ROOM_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function postJson(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: Boolean(res.ok && data.ok !== false), data };
}

export function createRoom(payload) {
  return postJson("/api/rooms", payload);
}

export function joinRoom(payload) {
  return postJson("/api/rooms/join", payload);
}

export async function fetchRoomSnapshot(code, playerId) {
  const res = await fetch(
    `/api/rooms/${encodeURIComponent(code)}?playerId=${encodeURIComponent(playerId)}`
  );
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: Boolean(res.ok && data.ok !== false), data };
}

export function postRoomAction(code, payload) {
  return postJson(`/api/rooms/${encodeURIComponent(code)}/action`, payload);
}

export function getRoomEventsUrl(code, playerId) {
  return `/api/rooms/${encodeURIComponent(code)}/events?playerId=${encodeURIComponent(playerId)}`;
}

export function formatSeconds(ms) {
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
