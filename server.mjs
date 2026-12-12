/**
 * Vocaquill Static & Real-Time Multiplayer Room Server (Node.js HTTP + SSE + REST)
 * Powers cross-device / multi-session rooms for:
 *  1. Quizlet Live (team coordination, split/shared options, live team progress race)
 *  2. Blast (moving-target timed arcade round, server-synced clock & live leaderboard)
 *  3. Chơi nhóm Ghép thẻ (shared team board, atomic concurrent pair-claim resolution, ranked by completion time)
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const PORT = Number(process.env.PORT) || 4173;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const TEAM_PRESETS = [
  { id: "team-1", name: "Đội Hổ Báo", badge: "🐯", color: "#2563eb" },
  { id: "team-2", name: "Đội Đại Bàng", badge: "🦅", color: "#0d9488" },
  { id: "team-3", name: "Đội Cá Heo", badge: "🐬", color: "#d97706" },
  { id: "team-4", name: "Đội Sói Xám", badge: "🐺", color: "#dc2626" },
];

/** @type {Map<string, any>} */
const rooms = new Map();

function randomCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function createSeededRng(seed) {
  let s = (Number(seed) || 123456789) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function shuffleWithRng(arr, rng = Math.random) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  rawItems.slice(0, 1000).forEach((it, idx) => {
    if (!it || typeof it !== "object") return;
    const term = String(it.term || "").replace(/\s+/g, " ").trim();
    const meaning = String(it.meaning || "").replace(/\s+/g, " ").trim();
    if (!term || !meaning) return;
    out.push({
      id: String(it.id || `item-${idx}`),
      term,
      pos: String(it.pos || "").replace(/\s+/g, " ").trim(),
      meaning,
      example: String(it.example || "").replace(/\s+/g, " ").trim(),
    });
  });
  return out;
}

function sanitizePlayerName(name, fallback = "Người chơi") {
  const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 28);
  return clean || fallback;
}

/* ---------------- Team Assignment ---------------- */
function rebuildRoomTeams(room, shufflePlayers = false) {
  const players = shufflePlayers
    ? shuffleWithRng(Array.from(room.players.values()))
    : Array.from(room.players.values());

  let teamCount = 1;
  if (room.settings.teamMode === "coop") {
    teamCount = 1;
  } else {
    // Versus mode: 2 teams for 2-5 players, up to 3-4 teams for larger groups (1 team only if 1 solo host testing)
    if (players.length <= 1) teamCount = 1;
    else if (players.length <= 5) teamCount = 2;
    else if (players.length <= 8) teamCount = 3;
    else teamCount = 4;
  }

  const nextTeams = TEAM_PRESETS.slice(0, teamCount).map((preset) => ({
    id: preset.id,
    name: preset.name,
    badge: preset.badge,
    color: preset.color,
    memberIds: [],
    score: 0,
    mistakes: 0,
    questionIndex: 0,
    currentQuestion: null,
    lastEvent: null,
    board: [],
    totalPairs: 0,
    matchedPairs: 0,
    penaltyMs: 0,
    completedAt: null,
    elapsedMs: null,
  }));

  players.forEach((p, idx) => {
    const team = nextTeams[idx % nextTeams.length];
    p.teamId = team.id;
    team.memberIds.push(p.id);
  });

  room.teams = nextTeams;
}

function assignPlayerToLeastPopulatedTeam(room, player) {
  if (!room.teams || !room.teams.length) {
    rebuildRoomTeams(room, false);
    return;
  }
  // If room was in versus mode with 1 player (1 team) and a 2nd player joins in lobby, expand to 2 teams!
  if (room.status === "lobby") {
    rebuildRoomTeams(room, false);
    return;
  }
  let targetTeam = room.teams[0];
  for (const t of room.teams) {
    if (t.memberIds.length < targetTeam.memberIds.length) {
      targetTeam = t;
    }
  }
  player.teamId = targetTeam.id;
  if (!targetTeam.memberIds.includes(player.id)) {
    targetTeam.memberIds.push(player.id);
  }
}

/* ---------------- Game 1: Quizlet Live Mechanics ---------------- */
function buildLiveQuestionForTeam(room, team) {
  const items = room.items;
  const target = team.questionOrder[team.questionIndex % team.questionOrder.length];
  if (!target) return null;

  // Build distractor meanings with distinct Vietnamese text
  const seenMeanings = new Set([target.meaning.toLowerCase()]);
  const distractors = [];
  const pool = shuffleWithRng(items.filter((it) => it.id !== target.id));
  for (const cand of pool) {
    if (distractors.length >= 5) break;
    const key = cand.meaning.toLowerCase();
    if (seenMeanings.has(key)) continue;
    seenMeanings.add(key);
    distractors.push(cand);
  }

  // Determine active teammates (prefer connected members; fallback to all team members if all momentarily disconnected)
  const allMembers = team.memberIds.filter((id) => room.players.has(id));
  const connectedMembers = allMembers.filter((id) => room.players.get(id)?.connected);
  const activeReceivers = connectedMembers.length > 0 ? connectedMembers : allMembers;

  // Total options: scale nicely with active teammates (at least 4 if pool allows, up to 2-3 per teammate, max 6)
  const desiredTotal = Math.min(
    1 + distractors.length,
    Math.max(Math.min(4, 1 + distractors.length), Math.min(6, activeReceivers.length * 2))
  );
  const optionItems = shuffleWithRng([target, ...distractors.slice(0, desiredTotal - 1)]);
  const options = optionItems.map((it) => ({
    itemId: it.id,
    meaning: it.meaning,
    term: it.term,
  }));

  // Split options across active teammates so ONLY ONE teammate holds the winning answer when activeReceivers.length >= 2!
  const assignments = {};
  allMembers.forEach((id) => {
    assignments[id] = [];
  });

  if (activeReceivers.length <= 1) {
    const soleId = activeReceivers[0];
    if (soleId) assignments[soleId] = options;
  } else {
    options.forEach((opt, idx) => {
      const ownerId = activeReceivers[idx % activeReceivers.length];
      assignments[ownerId].push(opt);
    });
    // Ensure every active receiver gets at least 1 option even when deck is tiny (< activeReceivers.length)
    activeReceivers.forEach((memberId, idx) => {
      if (!assignments[memberId].length && options.length > 0) {
        // Give a distractor copy (never duplicate the winning answer unless only 1 option exists)
        const nonWinning = options.filter((o) => o.itemId !== target.id);
        const fallbackOpt = nonWinning.length
          ? nonWinning[idx % nonWinning.length]
          : options[0];
        assignments[memberId].push(fallbackOpt);
      }
    });
  }

  return {
    index: team.questionIndex,
    targetId: target.id,
    term: target.term,
    pos: target.pos,
    correctMeaning: target.meaning,
    options,
    assignments,
  };
}

function redistributeTeamLiveOptions(room, team) {
  const q = team?.currentQuestion;
  if (!q || !Array.isArray(q.options)) return;
  const allMembers = team.memberIds.filter((id) => room.players.has(id));
  const connectedMembers = allMembers.filter((id) => room.players.get(id)?.connected);
  const activeReceivers = connectedMembers.length > 0 ? connectedMembers : allMembers;

  const assignments = {};
  allMembers.forEach((id) => {
    assignments[id] = [];
  });

  if (activeReceivers.length <= 1) {
    if (activeReceivers[0]) assignments[activeReceivers[0]] = q.options;
  } else {
    q.options.forEach((opt, idx) => {
      const ownerId = activeReceivers[idx % activeReceivers.length];
      assignments[ownerId].push(opt);
    });
    activeReceivers.forEach((memberId, idx) => {
      if (!assignments[memberId].length && q.options.length > 0) {
        const nonWinning = q.options.filter((o) => o.itemId !== q.targetId);
        assignments[memberId].push(
          nonWinning.length ? nonWinning[idx % nonWinning.length] : q.options[0]
        );
      }
    });
  }
  q.assignments = assignments;
}

function startQuizletLive(room) {
  const targetScore = Math.max(
    2,
    Math.min(Number(room.settings.targetScore) || 8, Math.max(3, room.items.length))
  );
  room.live = { targetScore };
  room.winnerTeamId = null;

  room.players.forEach((p) => {
    p.score = 0;
    p.correctCount = 0;
    p.wrongCount = 0;
  });

  room.teams.forEach((team) => {
    team.score = 0;
    team.mistakes = 0;
    team.questionIndex = 0;
    team.lastEvent = null;
    // Build a long shuffled queue of items
    const roundsNeeded = Math.ceil((targetScore * 3) / Math.max(1, room.items.length)) + 2;
    const seq = [];
    for (let i = 0; i < roundsNeeded; i++) {
      seq.push(...shuffleWithRng(room.items));
    }
    team.questionOrder = seq;
    team.currentQuestion = buildLiveQuestionForTeam(room, team);
  });

  room.status = "playing";
  room.startedAt = Date.now();
  room.endsAt = null;
  room.finishedAt = null;
}

/* ---------------- Game 2: Blast Mechanics ---------------- */
function generateBlastQuestions(items, count = 80, seed = Date.now(), promptDir = "term-to-meaning") {
  const rng = createSeededRng(seed);
  const questions = [];
  let pool = [];

  for (let i = 0; i < count; i++) {
    if (!pool.length) pool = shuffleWithRng(items, rng);
    const target = pool.pop();
    const askTerm =
      promptDir === "mixed"
        ? i % 2 === 0
        : promptDir !== "meaning-to-term";

    const field = askTerm ? "meaning" : "term";
    const seen = new Set([target[field].toLowerCase()]);
    const distractors = [];
    const candidates = shuffleWithRng(items.filter((it) => it.id !== target.id), rng);
    for (const c of candidates) {
      if (distractors.length >= 4) break;
      const val = c[field].toLowerCase();
      if (seen.has(val)) continue;
      seen.add(val);
      distractors.push(c);
    }

    const targets = shuffleWithRng([target, ...distractors], rng).map((it, tIdx) => ({
      targetIdx: tIdx,
      itemId: it.id,
      label: it[field],
    }));

    questions.push({
      roundIndex: i,
      targetId: target.id,
      promptType: askTerm ? "term" : "meaning",
      promptLabel: askTerm ? "Chọn mục tiêu mang nghĩa đúng" : "Chọn mục tiêu mang từ tiếng Anh đúng",
      promptText: askTerm ? target.term : target.meaning,
      promptPos: target.pos,
      correctLabel: target[field],
      targets,
    });
  }
  return questions;
}

function startBlastGame(room) {
  const durationSec = Math.max(20, Math.min(180, Number(room.settings.durationSec) || 60));
  const seed = Date.now() & 0x7fffffff;
  const questions = generateBlastQuestions(
    room.items,
    90,
    seed,
    room.settings.promptDir || "term-to-meaning"
  );

  room.blast = {
    seed,
    durationSec,
    questions,
  };

  room.players.forEach((p) => {
    p.score = 0;
    p.streak = 0;
    p.bestStreak = 0;
    p.hits = 0;
    p.misses = 0;
    p.roundIndex = 0;
  });

  room.status = "playing";
  room.startedAt = Date.now();
  room.endsAt = room.startedAt + durationSec * 1000;
  room.finishedAt = null;
}

/* ---------------- Game 3: Team Match (Chơi nhóm Ghép thẻ) ---------------- */
function buildMatchBoardForTeam(items, pairCount, seed) {
  const rng = createSeededRng(seed);
  // Pick distinct term+meaning pairs so board never has ambiguous collisions
  const uniquePairs = [];
  const seenTerms = new Set();
  const seenMeanings = new Set();
  for (const it of shuffleWithRng(items, rng)) {
    if (uniquePairs.length >= pairCount) break;
    const tKey = it.term.toLowerCase();
    const mKey = it.meaning.toLowerCase();
    if (seenTerms.has(tKey) || seenMeanings.has(mKey)) continue;
    seenTerms.add(tKey);
    seenMeanings.add(mKey);
    uniquePairs.push(it);
  }
  // Fallback if deck had duplicate meanings
  if (!uniquePairs.length && items.length) {
    uniquePairs.push(items[0]);
  }

  const rawTiles = [];
  uniquePairs.forEach((it) => {
    rawTiles.push({
      tileId: `term-${it.id}`,
      pairId: it.id,
      kind: "term",
      text: it.term,
      pos: it.pos || "",
      matchedBy: null,
      matchedByName: null,
      matchedAt: null,
    });
    rawTiles.push({
      tileId: `def-${it.id}`,
      pairId: it.id,
      kind: "meaning",
      text: it.meaning,
      pos: "",
      matchedBy: null,
      matchedByName: null,
      matchedAt: null,
    });
  });

  return {
    tiles: shuffleWithRng(rawTiles, rng),
    totalPairs: uniquePairs.length,
  };
}

function startTeamMatchGame(room) {
  const requestedPairs = Number(room.settings.pairCount) || 6;
  const pairCount = Math.max(1, Math.min(10, Math.min(requestedPairs, room.items.length)));
  const baseSeed = Date.now() & 0x7fffffff;

  room.players.forEach((p) => {
    p.score = 0;
    p.matches = 0;
    p.misses = 0;
  });

  room.teams.forEach((team, idx) => {
    const built = buildMatchBoardForTeam(room.items, pairCount, baseSeed + idx * 97);
    team.board = built.tiles;
    team.totalPairs = built.totalPairs;
    team.matchedPairs = 0;
    team.penaltyMs = 0;
    team.mistakes = 0;
    team.completedAt = null;
    team.elapsedMs = null;
    team.lastEvent = null;
  });

  room.match = { pairCount };
  room.status = "playing";
  room.startedAt = Date.now();
  room.endsAt = room.startedAt + 300 * 1000; // 5-minute safety cap
  room.finishedAt = null;
}

/* ---------------- Timer Check & Serialization ---------------- */
function checkRoomTimer(room) {
  if (!room || room.status !== "playing" || !room.endsAt) return false;
  if (Date.now() >= room.endsAt) {
    room.status = "finished";
    room.finishedAt = room.endsAt;
    return true;
  }
  return false;
}

function serializeRoomForPlayer(room, viewerId) {
  checkRoomTimer(room);
  const now = Date.now();
  const viewer = viewerId ? room.players.get(viewerId) : null;

  const playersList = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    isHost: Boolean(p.isHost),
    connected: Boolean(p.connected),
    teamId: p.teamId,
    score: p.score || 0,
    streak: p.streak || 0,
    bestStreak: p.bestStreak || 0,
    hits: p.hits || 0,
    misses: p.misses || 0,
    matches: p.matches || 0,
    correctCount: p.correctCount || 0,
    wrongCount: p.wrongCount || 0,
    roundIndex: p.roundIndex || 0,
  }));

  const teamsList = (room.teams || []).map((t) => {
    const base = {
      id: t.id,
      name: t.name,
      badge: t.badge,
      color: t.color,
      memberIds: t.memberIds,
      score: t.score || 0,
      mistakes: t.mistakes || 0,
      lastEvent: t.lastEvent || null,
    };

    if (room.gameType === "live" && room.status !== "lobby" && t.currentQuestion) {
      base.questionIndex = t.questionIndex;
      if (viewer && viewer.teamId === t.id) {
        base.prompt = {
          index: t.currentQuestion.index,
          term: t.currentQuestion.term,
          pos: t.currentQuestion.pos,
          myOptions: t.currentQuestion.assignments?.[viewer.id] || [],
          totalTeamOptions: t.currentQuestion.options.length,
        };
      }
    }

    if (room.gameType === "match") {
      base.totalPairs = t.totalPairs || 0;
      base.matchedPairs = t.matchedPairs || 0;
      base.penaltyMs = t.penaltyMs || 0;
      base.completedAt = t.completedAt || null;
      base.elapsedMs = t.elapsedMs ?? null;
      if (viewer && viewer.teamId === t.id) {
        base.board = t.board || [];
      }
    }

    return base;
  });

  let blastRound = null;
  if (room.gameType === "blast" && room.blast && viewer) {
    const qList = room.blast.questions || [];
    const q = qList[(viewer.roundIndex || 0) % qList.length] || null;
    if (q) {
      blastRound = {
        roundIndex: viewer.roundIndex || 0,
        promptType: q.promptType,
        promptLabel: q.promptLabel,
        promptText: q.promptText,
        promptPos: q.promptPos,
        targets: q.targets,
      };
    }
  }

  // Compute rankings for finished / live leaderboards
  const playerLeaderboard = playersList
    .slice()
    .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.hits || 0) - (a.hits || 0));

  const teamRankings = teamsList
    .filter((t) => t.memberIds.length > 0)
    .slice()
    .sort((a, b) => {
      if (room.gameType === "match") {
        if (a.elapsedMs !== null && b.elapsedMs !== null) return a.elapsedMs - b.elapsedMs;
        if (a.elapsedMs !== null) return -1;
        if (b.elapsedMs !== null) return 1;
        return (b.matchedPairs || 0) - (a.matchedPairs || 0);
      }
      return (b.score || 0) - (a.score || 0) || (a.mistakes || 0) - (b.mistakes || 0);
    });

  return {
    code: room.code,
    gameType: room.gameType,
    status: room.status,
    hostId: room.hostId,
    scopeTitle: room.scopeTitle,
    itemCount: room.items.length,
    settings: room.settings,
    serverNow: now,
    startedAt: room.startedAt,
    endsAt: room.endsAt,
    finishedAt: room.finishedAt,
    winnerTeamId: room.winnerTeamId || null,
    targetScore: room.live?.targetScore || room.settings.targetScore || 8,
    players: playersList,
    teams: teamsList,
    playerLeaderboard,
    teamRankings,
    myPlayerId: viewer?.id || viewerId || null,
    myTeamId: viewer?.teamId || null,
    blastRound,
  };
}

function broadcastRoom(room) {
  room.updatedAt = Date.now();
  for (const client of room.sseClients) {
    try {
      const payload = serializeRoomForPlayer(room, client.playerId);
      client.res.write(`event: snapshot\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      room.sseClients.delete(client);
    }
  }
}

// Background sweep to auto-finish expired timed games and clean up abandoned rooms (>3h)
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > 3 * 3600 * 1000 && room.sseClients.size === 0) {
      rooms.delete(code);
      continue;
    }
    if (checkRoomTimer(room)) {
      broadcastRoom(room);
    }
  }
}, 1000).unref();

/* ---------------- HTTP Helpers ---------------- */
function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

/* ---------------- Highlight-to-Translate Backend Service ---------------- */
const TRANSLATE_CACHE_MAX = 500;
const TRANSLATE_CACHE_TTL_MS = 60 * 60 * 1000;
const TRANSLATE_TIMEOUT_MS = Math.max(2500, Math.min(12000, Number(process.env.TRANSLATE_API_TIMEOUT_MS) || 5500));
/** @type {Map<string, { data: any, expiresAt: number }>} */
const translateCache = new Map();

function normalizeTranslatePos(raw) {
  const key = String(raw || "").trim().toLowerCase();
  const map = {
    verb: "Verb (v)",
    noun: "Noun (n)",
    adjective: "Adjective (adj)",
    adverb: "Adverb (adv)",
    preposition: "Preposition (prep)",
    conjunction: "Conjunction (conj)",
    pronoun: "Pronoun (pron)",
    interjection: "Interjection (interj)",
    determiner: "Determiner (det)",
    article: "Article (art)",
    "phrasal verb": "Phrasal verb",
    idiom: "Idiom",
  };
  return map[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : "");
}

function getServerTranslateCache(key) {
  const entry = translateCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    translateCache.delete(key);
    return null;
  }
  // Refresh LRU order
  translateCache.delete(key);
  translateCache.set(key, entry);
  return entry.data;
}

function setServerTranslateCache(key, data) {
  if (translateCache.size >= TRANSLATE_CACHE_MAX) {
    const oldestKey = translateCache.keys().next().value;
    if (oldestKey !== undefined) translateCache.delete(oldestKey);
  }
  translateCache.set(key, { data, expiresAt: Date.now() + TRANSLATE_CACHE_TTL_MS });
}

function extractBestPhonetic(entry) {
  if (!entry || typeof entry !== "object") return "";
  const phonetics = Array.isArray(entry.phonetics) ? entry.phonetics : [];
  // Prefer US/UK entry with valid /.../ IPA text
  const withText = phonetics.filter((p) => typeof p?.text === "string" && p.text.trim());
  const us = withText.find((p) => /-us\.mp3/i.test(String(p.audio || "")));
  const uk = withText.find((p) => /-uk\.mp3/i.test(String(p.audio || "")));
  const raw = (us || uk || withText[0])?.text || (typeof entry.phonetic === "string" ? entry.phonetic : "");
  const clean = String(raw || "").trim();
  if (!clean) return "";
  return clean.startsWith("/") && clean.endsWith("/") ? clean : `/${clean.replace(/^\/+|\/+$/g, "")}/`;
}

async function fetchDictionaryMeta(rawWord, lemmaCandidates = []) {
  const cleanBase = String(rawWord || "")
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z]+$/g, "")
    .trim();
  if (!cleanBase || cleanBase.split(/\s+/).length > 2) return null;

  const tryList = [cleanBase];
  for (const c of Array.isArray(lemmaCandidates) ? lemmaCandidates : []) {
    const lc = String(c || "").toLowerCase().trim();
    if (lc && !tryList.includes(lc) && tryList.length < 3) {
      tryList.push(lc);
    }
  }

  for (const candidate of tryList) {
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(candidate)}`,
        { signal: AbortSignal.timeout(Math.min(4500, TRANSLATE_TIMEOUT_MS)) }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const first = Array.isArray(json) ? json[0] : null;
      if (!first) continue;
      const ipa = extractBestPhonetic(first);
      const meanings = Array.isArray(first.meanings) ? first.meanings : [];
      const firstPos = meanings.find((m) => typeof m?.partOfSpeech === "string" && m.partOfSpeech.trim())?.partOfSpeech || "";
      const pos = normalizeTranslatePos(firstPos);
      if (ipa || pos) {
        return {
          ipa,
          pos,
          matchedLemma: String(first.word || candidate).trim(),
        };
      }
    } catch {
      // ignore timeout/network failure for dictionary enrichment
    }
  }
  return null;
}

async function fetchGtxTranslation(text) {
  const clean = String(text || "").trim();
  if (!clean) return null;
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TRANSLATE_TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;

    const meaning = data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("")
      .replace(/\s+/g, " ")
      .trim();

    if (!meaning) return null;

    let dictPos = "";
    const altMeanings = [];
    if (Array.isArray(data[1])) {
      for (const group of data[1]) {
        if (!Array.isArray(group)) continue;
        if (!dictPos && typeof group[0] === "string" && group[0].trim()) {
          dictPos = normalizeTranslatePos(group[0]);
        }
        const terms = Array.isArray(group[1]) ? group[1] : [];
        for (const t of terms) {
          const val = String(t || "").trim();
          if (
            val &&
            val.toLowerCase() !== meaning.toLowerCase() &&
            !altMeanings.some((a) => a.toLowerCase() === val.toLowerCase()) &&
            altMeanings.length < 4
          ) {
            altMeanings.push(val);
          }
        }
      }
    }

    return { meaning, altMeanings, dictPos, source: "gtx" };
  } catch {
    return null;
  }
}

async function fetchMyMemoryTranslation(text) {
  const clean = String(text || "").trim();
  if (!clean) return null;
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=en|vi`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TRANSLATE_TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = await res.json();
    const meaning = String(data?.responseData?.translatedText || "").replace(/\s+/g, " ").trim();
    if (!meaning || /MYMEMORY WARNING/i.test(meaning)) return null;
    return { meaning, altMeanings: [], dictPos: "", source: "mymemory" };
  } catch {
    return null;
  }
}

/* ---------------- API Router ---------------- */
async function handleApiRequest(req, res, urlObj) {
  const pathname = urlObj.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    res.end();
    return;
  }

  // Health check
  if (req.method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, { ok: true, rooms: rooms.size, serverNow: Date.now() });
    return;
  }

  // POST /api/translate -> Context-aware English-Vietnamese translation + authentic dictionary IPA/POS
  if (req.method === "POST" && pathname === "/api/translate") {
    let body;
    try {
      body = await readJsonBody(req, 64 * 1024);
    } catch {
      sendJson(res, 400, { ok: false, error: "BAD_JSON", message: "Dữ liệu yêu cầu dịch không hợp lệ." });
      return;
    }

    const rawText = String(body.text || "").replace(/\s+/g, " ").trim();
    if (!rawText || rawText.length > 700) {
      sendJson(res, 400, {
        ok: false,
        error: "INVALID_TEXT",
        message: "Nội dung cần dịch phải dài từ 1 đến 700 ký tự.",
      });
      return;
    }

    const contextSentence = String(body.contextSentence || "").replace(/\s+/g, " ").trim().slice(0, 600);
    const suggestedPhrase = String(body.suggestedPhrase || "").replace(/\s+/g, " ").trim().slice(0, 160);
    const mode = ["word", "phrase", "sentence"].includes(body.mode)
      ? body.mode
      : rawText.split(/\s+/).length === 1
        ? "word"
        : rawText.split(/\s+/).length <= 5
          ? "phrase"
          : "sentence";
    const lemmaCandidates = Array.isArray(body.lemmaCandidates)
      ? body.lemmaCandidates.slice(0, 4).map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const phoneticsOnly = Boolean(body.phoneticsOnly);

    const cacheKey = `${mode}|${phoneticsOnly ? "ipa" : "full"}|${rawText.toLowerCase()}|${suggestedPhrase.toLowerCase()}|${contextSentence.toLowerCase().slice(0, 140)}`;
    const cached = getServerTranslateCache(cacheKey);
    if (cached) {
      sendJson(res, 200, { ...cached, cached: true });
      return;
    }

    if (phoneticsOnly) {
      const dictMeta = await fetchDictionaryMeta(rawText, lemmaCandidates);
      const payload = {
        ok: true,
        text: rawText,
        ipa: dictMeta?.ipa || "",
        pos: dictMeta?.pos || "",
        lemma: dictMeta?.matchedLemma || "",
        source: dictMeta ? "dictionaryapi" : "none",
      };
      setServerTranslateCache(cacheKey, payload);
      sendJson(res, 200, { ...payload, cached: false });
      return;
    }

    const shouldLookupDict = mode === "word" || (mode === "phrase" && rawText.split(/\s+/).length <= 2);
    const shouldTranslateContext =
      mode !== "sentence" &&
      contextSentence.length > 0 &&
      contextSentence.length <= 420 &&
      contextSentence.toLowerCase() !== rawText.toLowerCase();
    const shouldTranslateSuggested =
      suggestedPhrase.length > 0 && suggestedPhrase.toLowerCase() !== rawText.toLowerCase();

    const [txPrimary, dictMeta, suggestedTx, contextTx] = await Promise.all([
      fetchGtxTranslation(rawText),
      shouldLookupDict ? fetchDictionaryMeta(rawText, lemmaCandidates) : Promise.resolve(null),
      shouldTranslateSuggested ? fetchGtxTranslation(suggestedPhrase) : Promise.resolve(null),
      shouldTranslateContext ? fetchGtxTranslation(contextSentence) : Promise.resolve(null),
    ]);

    let finalTx = txPrimary;
    if (!finalTx) {
      finalTx = await fetchMyMemoryTranslation(rawText);
    }

    if (!finalTx) {
      sendJson(res, 502, {
        ok: false,
        error: "TRANSLATE_UNAVAILABLE",
        message: "Không thể kết nối dịch vụ dịch lúc này. Vui lòng thử lại sau.",
      });
      return;
    }

    const isLongSentence = mode === "sentence";
    const resolvedPos = isLongSentence ? "" : dictMeta?.pos || finalTx.dictPos || "";
    const resolvedIpa = isLongSentence ? "" : dictMeta?.ipa || "";
    const resolvedLemma = isLongSentence ? "" : dictMeta?.matchedLemma || "";
    const sourceTag = dictMeta ? `${finalTx.source}+dictionaryapi` : finalTx.source;

    const payload = {
      ok: true,
      text: rawText,
      meaning: finalTx.meaning,
      altMeanings: isLongSentence ? [] : finalTx.altMeanings || [],
      ipa: resolvedIpa,
      pos: resolvedPos,
      lemma: resolvedLemma,
      suggestedPhraseTranslation: suggestedTx?.meaning || "",
      contextTranslation: contextTx?.meaning || "",
      source: sourceTag,
    };

    setServerTranslateCache(cacheKey, payload);
    sendJson(res, 200, { ...payload, cached: false });
    return;
  }

  // POST /api/rooms -> Create room
  if (req.method === "POST" && pathname === "/api/rooms") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: "BAD_JSON", message: "Dữ liệu tạo phòng không hợp lệ." });
      return;
    }

    const gameType = ["live", "blast", "match"].includes(body.gameType) ? body.gameType : null;
    if (!gameType) {
      sendJson(res, 400, { ok: false, error: "INVALID_GAME", message: "Chế độ trò chơi không hợp lệ." });
      return;
    }

    const items = sanitizeItems(body.items);
    if (items.length < 2) {
      sendJson(res, 400, {
        ok: false,
        error: "TOO_FEW_ITEMS",
        message: "Cần ít nhất 2 mục từ trong phạm vi đang học để mở phòng nhiều người.",
      });
      return;
    }

    const hostId = String(body.playerId || `host-${Date.now()}`).slice(0, 64);
    const hostName = sanitizePlayerName(body.playerName, "Chủ phòng");
    const code = randomCode();

    const room = {
      code,
      gameType,
      status: "lobby",
      hostId,
      scopeTitle: String(body.scopeTitle || "Summit 2 – ENT503").slice(0, 160),
      items,
      settings: {
        teamMode: body.settings?.teamMode === "coop" ? "coop" : "versus",
        durationSec: Math.max(20, Math.min(180, Number(body.settings?.durationSec) || 60)),
        pairCount: Math.max(2, Math.min(10, Number(body.settings?.pairCount) || Math.min(6, items.length))),
        targetScore: Math.max(2, Math.min(15, Number(body.settings?.targetScore) || Math.min(8, items.length))),
        promptDir: body.settings?.promptDir || "term-to-meaning",
      },
      players: new Map(),
      teams: [],
      sseClients: new Set(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      startedAt: null,
      endsAt: null,
      finishedAt: null,
      winnerTeamId: null,
    };

    room.players.set(hostId, {
      id: hostId,
      name: hostName,
      isHost: true,
      connected: true,
      joinedAt: Date.now(),
      lastSeenAt: Date.now(),
      teamId: "team-1",
      score: 0,
    });

    rebuildRoomTeams(room, false);
    rooms.set(code, room);

    sendJson(res, 201, {
      ok: true,
      room: serializeRoomForPlayer(room, hostId),
    });
    return;
  }

  // POST /api/rooms/join -> Join or reconnect to existing room
  if (req.method === "POST" && pathname === "/api/rooms/join") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: "BAD_JSON", message: "Yêu cầu tham gia không hợp lệ." });
      return;
    }

    const rawCode = String(body.code || "").replace(/\s+/g, "").toUpperCase();
    if (!rawCode || !rooms.has(rawCode)) {
      sendJson(res, 404, {
        ok: false,
        error: "INVALID_ROOM_CODE",
        message: `Mã phòng "${rawCode || "trống"}" không tồn tại hoặc đã kết thúc. Vui lòng kiểm tra lại mã tham gia.`,
      });
      return;
    }

    const room = rooms.get(rawCode);
    const reqPlayerId = String(body.playerId || `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`).slice(0, 64);
    const cleanName = sanitizePlayerName(body.playerName, `Người chơi ${room.players.size + 1}`);

    // Case 1: Reconnecting with existing playerId
    let player = room.players.get(reqPlayerId) || null;
    let reconnected = false;

    // Case 2: Reclaiming a disconnected player slot with exact same name
    if (!player) {
      for (const existing of room.players.values()) {
        if (!existing.connected && existing.name.toLowerCase() === cleanName.toLowerCase()) {
          player = existing;
          break;
        }
      }
    }

    if (player) {
      reconnected = true;
      player.connected = true;
      player.lastSeenAt = Date.now();
      if (body.playerName && String(body.playerName).trim()) {
        player.name = cleanName;
      }
      if (room.gameType === "live" && room.status === "playing") {
        const team = room.teams.find((t) => t.id === player.teamId);
        if (team) redistributeTeamLiveOptions(room, team);
      }
    } else {
      player = {
        id: reqPlayerId,
        name: cleanName,
        isHost: false,
        connected: true,
        joinedAt: Date.now(),
        lastSeenAt: Date.now(),
        teamId: "team-1",
        score: 0,
        streak: 0,
        bestStreak: 0,
        hits: 0,
        misses: 0,
        matches: 0,
        correctCount: 0,
        wrongCount: 0,
        roundIndex: 0,
      };
      room.players.set(player.id, player);
      assignPlayerToLeastPopulatedTeam(room, player);

      if (room.gameType === "live" && room.status === "playing") {
        const team = room.teams.find((t) => t.id === player.teamId);
        if (team) redistributeTeamLiveOptions(room, team);
      }
    }

    broadcastRoom(room);
    sendJson(res, 200, {
      ok: true,
      reconnected,
      playerId: player.id,
      room: serializeRoomForPlayer(room, player.id),
    });
    return;
  }

  // Match /api/rooms/:code(/events|/action)?
  const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)(?:\/(events|action))?$/);
  if (roomMatch) {
    const code = roomMatch[1].toUpperCase();
    const subRoute = roomMatch[2] || "";
    const room = rooms.get(code);

    if (!room) {
      sendJson(res, 404, {
        ok: false,
        error: "INVALID_ROOM_CODE",
        message: `Mã phòng "${code}" không tồn tại hoặc đã đóng.`,
      });
      return;
    }

    // GET /api/rooms/:code -> Snapshot
    if (req.method === "GET" && !subRoute) {
      const playerId = urlObj.searchParams.get("playerId") || "";
      const p = room.players.get(playerId);
      if (p) {
        p.connected = true;
        p.lastSeenAt = Date.now();
      }
      sendJson(res, 200, { ok: true, room: serializeRoomForPlayer(room, playerId) });
      return;
    }

    // GET /api/rooms/:code/events -> SSE real-time stream
    if (req.method === "GET" && subRoute === "events") {
      const playerId = urlObj.searchParams.get("playerId") || "";
      const player = room.players.get(playerId);
      if (player) {
        const wasDisconnected = !player.connected;
        player.connected = true;
        player.lastSeenAt = Date.now();
        if (wasDisconnected && room.gameType === "live" && room.status === "playing") {
          const team = room.teams.find((t) => t.id === player.teamId);
          if (team) redistributeTeamLiveOptions(room, team);
        }
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });

      const clientEntry = { playerId, res };
      room.sseClients.add(clientEntry);

      // Push initial snapshot immediately + notify peers if player reconnected
      broadcastRoom(room);

      const pingTimer = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(pingTimer);
        }
      }, 15000);

      req.on("close", () => {
        clearInterval(pingTimer);
        room.sseClients.delete(clientEntry);
        if (player) {
          const stillHasOpenStream = Array.from(room.sseClients).some(
            (c) => c.playerId === player.id
          );
          if (!stillHasOpenStream) {
            player.connected = false;
            player.lastSeenAt = Date.now();
            if (room.gameType === "live" && room.status === "playing") {
              const team = room.teams.find((t) => t.id === player.teamId);
              if (team) redistributeTeamLiveOptions(room, team);
            }
            broadcastRoom(room);
          }
        }
      });
      return;
    }

    // POST /api/rooms/:code/action -> Authoritative room/game action
    if (req.method === "POST" && subRoute === "action") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, error: "BAD_JSON", message: "Dữ liệu thao tác không hợp lệ." });
        return;
      }

      const playerId = String(body.playerId || "");
      const player = room.players.get(playerId);
      if (!player) {
        sendJson(res, 403, {
          ok: false,
          error: "NOT_IN_ROOM",
          message: "Phiên người chơi không có trong phòng. Hãy tham gia lại bằng mã phòng.",
        });
        return;
      }

      player.connected = true;
      player.lastSeenAt = Date.now();
      const type = String(body.type || "");

      // 1. Host Lobby Configuration
      if (type === "configure") {
        if (player.id !== room.hostId) {
          sendJson(res, 403, { ok: false, error: "HOST_ONLY", message: "Chỉ chủ phòng mới đổi được cài đặt." });
          return;
        }
        if (body.teamMode === "coop" || body.teamMode === "versus") {
          room.settings.teamMode = body.teamMode;
        }
        if (body.durationSec !== undefined) {
          room.settings.durationSec = Math.max(20, Math.min(180, Number(body.durationSec) || 60));
        }
        if (body.pairCount !== undefined) {
          room.settings.pairCount = Math.max(
            2,
            Math.min(10, Math.min(room.items.length, Number(body.pairCount) || 6))
          );
        }
        if (body.targetScore !== undefined) {
          room.settings.targetScore = Math.max(2, Math.min(15, Number(body.targetScore) || 8));
        }
        if (body.promptDir) {
          room.settings.promptDir = body.promptDir;
        }
        if (room.status === "lobby") {
          rebuildRoomTeams(room, Boolean(body.shuffleTeams));
        }
        broadcastRoom(room);
        sendJson(res, 200, { ok: true, room: serializeRoomForPlayer(room, player.id) });
        return;
      }

      // 2. Host Start / Rematch
      if (type === "start") {
        if (player.id !== room.hostId) {
          sendJson(res, 403, { ok: false, error: "HOST_ONLY", message: "Chỉ chủ phòng mới có thể bắt đầu trận." });
          return;
        }
        if (!room.teams.length) rebuildRoomTeams(room, false);
        if (room.gameType === "live") startQuizletLive(room);
        else if (room.gameType === "blast") startBlastGame(room);
        else if (room.gameType === "match") startTeamMatchGame(room);

        broadcastRoom(room);
        sendJson(res, 200, { ok: true, room: serializeRoomForPlayer(room, player.id) });
        return;
      }

      // 3. Host Return to Lobby
      if (type === "back_to_lobby") {
        if (player.id !== room.hostId) {
          sendJson(res, 403, { ok: false, error: "HOST_ONLY", message: "Chỉ chủ phòng mới đưa phòng về sảnh chờ." });
          return;
        }
        room.status = "lobby";
        room.startedAt = null;
        room.endsAt = null;
        room.finishedAt = null;
        room.winnerTeamId = null;
        rebuildRoomTeams(room, false);
        broadcastRoom(room);
        sendJson(res, 200, { ok: true, room: serializeRoomForPlayer(room, player.id) });
        return;
      }

      // Check timer before gameplay actions
      if (checkRoomTimer(room)) {
        broadcastRoom(room);
        sendJson(res, 200, { ok: true, outcome: "time_up", room: serializeRoomForPlayer(room, player.id) });
        return;
      }

      if (room.status !== "playing") {
        sendJson(res, 409, { ok: false, error: "NOT_PLAYING", message: "Ván chơi chưa bắt đầu hoặc đã kết thúc." });
        return;
      }

      // 4. Quizlet Live Answer
      if (type === "live_answer" && room.gameType === "live") {
        const team = room.teams.find((t) => t.id === player.teamId);
        if (!team || !team.currentQuestion) {
          sendJson(res, 400, { ok: false, error: "NO_TEAM_QUESTION", message: "Không tìm thấy câu hỏi của đội." });
          return;
        }
        // Guard against simultaneous click on an already-answered question index
        if (body.questionIndex !== undefined && Number(body.questionIndex) !== team.questionIndex) {
          sendJson(res, 200, {
            ok: true,
            outcome: "stale_question",
            room: serializeRoomForPlayer(room, player.id),
          });
          return;
        }

        const q = team.currentQuestion;
        const chosenItemId = String(body.chosenItemId || "");
        const isCorrect = chosenItemId === q.targetId;

        if (isCorrect) {
          team.score = (team.score || 0) + 1;
          player.correctCount = (player.correctCount || 0) + 1;
          player.score = (player.score || 0) + 1;
          team.lastEvent = {
            ok: true,
            by: player.name,
            term: q.term,
            meaning: q.correctMeaning,
            at: Date.now(),
          };

          if (team.score >= (room.live?.targetScore || 8)) {
            room.status = "finished";
            room.winnerTeamId = team.id;
            room.finishedAt = Date.now();
          } else {
            team.questionIndex++;
            team.currentQuestion = buildLiveQuestionForTeam(room, team);
          }
        } else {
          team.mistakes = (team.mistakes || 0) + 1;
          team.score = Math.max(0, (team.score || 0) - 1);
          player.wrongCount = (player.wrongCount || 0) + 1;
          team.lastEvent = {
            ok: false,
            by: player.name,
            term: q.term,
            meaning: q.correctMeaning,
            at: Date.now(),
          };
          team.questionIndex++;
          team.currentQuestion = buildLiveQuestionForTeam(room, team);
        }

        broadcastRoom(room);
        sendJson(res, 200, {
          ok: true,
          outcome: isCorrect ? "correct" : "wrong",
          correctMeaning: q.correctMeaning,
          room: serializeRoomForPlayer(room, player.id),
        });
        return;
      }

      // 5. Blast Moving-Target Hit
      if (type === "blast_answer" && room.gameType === "blast") {
        const qList = room.blast?.questions || [];
        const q = qList[(player.roundIndex || 0) % qList.length];
        if (!q) {
          sendJson(res, 400, { ok: false, error: "NO_ROUND" });
          return;
        }
        if (body.roundIndex !== undefined && Number(body.roundIndex) !== (player.roundIndex || 0)) {
          sendJson(res, 200, { ok: true, outcome: "stale_round", room: serializeRoomForPlayer(room, player.id) });
          return;
        }

        const chosenItemId = String(body.chosenItemId || "");
        const isCorrect = chosenItemId === q.targetId;
        let delta = 0;

        if (isCorrect) {
          player.streak = (player.streak || 0) + 1;
          player.bestStreak = Math.max(player.bestStreak || 0, player.streak);
          delta = 100 + Math.min(6, player.streak - 1) * 25;
          player.score = (player.score || 0) + delta;
          player.hits = (player.hits || 0) + 1;
          player.roundIndex = (player.roundIndex || 0) + 1;
        } else {
          player.streak = 0;
          delta = -25;
          player.score = Math.max(0, (player.score || 0) - 25);
          player.misses = (player.misses || 0) + 1;
        }

        broadcastRoom(room);
        sendJson(res, 200, {
          ok: true,
          outcome: isCorrect ? "hit" : "miss",
          delta,
          correctLabel: q.correctLabel,
          room: serializeRoomForPlayer(room, player.id),
        });
        return;
      }

      // 6. Team Match Atomic Card Pair Claim (handles simultaneous clicks safely)
      if (type === "match_pair" && room.gameType === "match") {
        const team = room.teams.find((t) => t.id === player.teamId);
        if (!team || !Array.isArray(team.board)) {
          sendJson(res, 400, { ok: false, error: "NO_BOARD" });
          return;
        }
        if (team.completedAt) {
          sendJson(res, 200, {
            ok: true,
            outcome: "team_completed",
            room: serializeRoomForPlayer(room, player.id),
          });
          return;
        }

        const tileAId = String(body.tileAId || "");
        const tileBId = String(body.tileBId || "");
        if (!tileAId || !tileBId || tileAId === tileBId) {
          sendJson(res, 400, { ok: false, error: "INVALID_PAIR" });
          return;
        }

        const tileA = team.board.find((t) => t.tileId === tileAId);
        const tileB = team.board.find((t) => t.tileId === tileBId);
        if (!tileA || !tileB) {
          sendJson(res, 404, { ok: false, error: "TILE_NOT_FOUND" });
          return;
        }

        // Atomic race condition resolution: another teammate claimed one or both tiles first!
        if (tileA.matchedBy || tileB.matchedBy) {
          sendJson(res, 200, {
            ok: true,
            outcome: "already_matched",
            matchedByName: tileA.matchedByName || tileB.matchedByName || "Đồng đội",
            room: serializeRoomForPlayer(room, player.id),
          });
          return;
        }

        const isMatch = tileA.pairId === tileB.pairId && tileA.kind !== tileB.kind;
        if (isMatch) {
          const matchedAt = Date.now();
          tileA.matchedBy = player.id;
          tileA.matchedByName = player.name;
          tileA.matchedAt = matchedAt;
          tileB.matchedBy = player.id;
          tileB.matchedByName = player.name;
          tileB.matchedAt = matchedAt;

          team.matchedPairs = (team.matchedPairs || 0) + 1;
          player.matches = (player.matches || 0) + 1;
          player.score = (player.score || 0) + 100;
          team.lastEvent = {
            ok: true,
            by: player.name,
            pairText: tileA.kind === "term" ? `${tileA.text} = ${tileB.text}` : `${tileB.text} = ${tileA.text}`,
            at: matchedAt,
          };

          if (team.matchedPairs >= team.totalPairs) {
            team.completedAt = matchedAt;
            team.elapsedMs = matchedAt - room.startedAt + (team.penaltyMs || 0);
            const activeTeams = room.teams.filter((t) => t.memberIds.length > 0);
            if (activeTeams.every((t) => t.completedAt !== null)) {
              room.status = "finished";
              room.finishedAt = matchedAt;
              const fastest = activeTeams
                .slice()
                .sort((a, b) => (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity))[0];
              room.winnerTeamId = fastest ? fastest.id : team.id;
            }
          }

          broadcastRoom(room);
          sendJson(res, 200, {
            ok: true,
            outcome: "matched",
            room: serializeRoomForPlayer(room, player.id),
          });
          return;
        }

        // Mismatch: +1.0s penalty to team completion clock
        team.penaltyMs = (team.penaltyMs || 0) + 1000;
        team.mistakes = (team.mistakes || 0) + 1;
        player.misses = (player.misses || 0) + 1;
        team.lastEvent = {
          ok: false,
          by: player.name,
          penaltyMs: 1000,
          at: Date.now(),
        };

        broadcastRoom(room);
        sendJson(res, 200, {
          ok: true,
          outcome: "mismatch",
          penaltyAddedMs: 1000,
          room: serializeRoomForPlayer(room, player.id),
        });
        return;
      }

      sendJson(res, 400, { ok: false, error: "UNKNOWN_ACTION", message: "Thao tác không được hỗ trợ." });
      return;
    }
  }

  sendJson(res, 404, { ok: false, error: "API_NOT_FOUND", message: "Không tìm thấy API." });
}

/* ---------------- Static File Server & Valid SPA Route Fallback ---------------- */
const VALID_SPA_ROUTE_PATTERNS = [
  /^\/$/,
  /^\/essay\/?$/,
  /^\/vocab\/?$/,
  /^\/vocab\/[^/]+\/?$/,
  /^\/vocab\/[^/]+\/study\/(?:flashcards|learn|test)\/?$/,
  /^\/vocab\/[^/]+\/room\/(?:live|blast|match)(?:\/[A-Za-z0-9_-]+)?\/?$/,
  /^\/room\/join\/?$/,
  /^\/reading(?:\/u\d{2}(?:\/[A-Za-z0-9_-]+)?)?\/?$/,
  /^\/listening(?:\/u\d{2}(?:\/[A-Za-z0-9_-]+)?)?\/?$/,
  /^\/progress\/?$/,
];

export function isValidFrontendRoute(pathname) {
  return VALID_SPA_ROUTE_PATTERNS.some((re) => re.test(pathname));
}

function sendFileStream(req, res, filePath, cacheControl = "no-cache") {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control": cacheControl,
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function serveStaticFile(req, res, urlObj) {
  let reqPath;
  try {
    reqPath = decodeURIComponent(urlObj.pathname || "/");
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  const hasDist = fs.existsSync(path.join(DIST_DIR, "index.html"));
  const baseDir = hasDist ? DIST_DIR : ROOT_DIR;

  if (reqPath === "/") {
    const entry = path.join(baseDir, "index.html");
    if (fs.existsSync(entry)) {
      sendFileStream(req, res, entry, "no-cache");
      return;
    }
  }

  const candidateInBase = path.normalize(path.join(baseDir, reqPath));
  if (!candidateInBase.startsWith(baseDir)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(candidateInBase, (err, stat) => {
    if (!err && stat.isFile()) {
      const isImmutableAsset = reqPath.startsWith("/assets/") && /\.[a-f0-9]{8,}\./i.test(reqPath);
      sendFileStream(
        req,
        res,
        candidateInBase,
        isImmutableAsset ? "public, max-age=31536000, immutable" : "no-cache"
      );
      return;
    }

    // Fallback to public/ static legal/icon/share files if dist hasn't copied them
    const publicAllowed = new Set(["/privacy.html", "/terms.html", "/favicon.svg", "/share.jpg"]);
    if (publicAllowed.has(reqPath)) {
      const publicFile = path.join(PUBLIC_DIR, reqPath);
      if (fs.existsSync(publicFile) && fs.statSync(publicFile).isFile()) {
        sendFileStream(req, res, publicFile, "no-cache");
        return;
      }
    }

    // Only fallback to index.html for explicitly valid frontend routes
    if ((req.method === "GET" || req.method === "HEAD") && isValidFrontendRoute(reqPath)) {
      const indexEntry = path.join(baseDir, "index.html");
      if (fs.existsSync(indexEntry)) {
        sendFileStream(req, res, indexEntry, "no-cache");
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || `localhost:${PORT}`}`);
  if (urlObj.pathname.startsWith("/api/")) {
    handleApiRequest(req, res, urlObj).catch((err) => {
      console.error("API error:", err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: "SERVER_ERROR", message: "Lỗi máy chủ nội bộ." });
      }
    });
    return;
  }
  serveStaticFile(req, res, urlObj);
});

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  server.on("error", (err) => {
    if (err?.code === "EADDRINUSE") {
      console.error(
        `Cổng ${PORT} đang được sử dụng bởi tiến trình khác (có thể server Vocaquill đang chạy sẵn tại http://localhost:${PORT}).\n` +
          `Hãy tắt tiến trình cũ hoặc chạy với cổng khác, ví dụ:\n` +
          `  PowerShell: $env:PORT=4174; npm start\n` +
          `  Bash/macOS: PORT=4174 npm start`
      );
      process.exit(1);
    }
    console.error(`Không thể khởi động server: ${err?.message || err}`);
    process.exit(1);
  });

  let shuttingDown = false;
  const closeServer = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const room of rooms.values()) {
      for (const client of room.sseClients) {
        try {
          client.res.end();
        } catch {
          // ignore closed stream
        }
      }
      room.sseClients.clear();
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on("SIGINT", closeServer);
  process.on("SIGTERM", closeServer);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Vocaquill server running at http://localhost:${PORT}`);
  });
}

export { server };
