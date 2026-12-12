/**
 * Cross-device Backup & Sync (JSON + VQ1 base64 format)
 * 100% backward-compatible with original Vocaquill src/studio.js VQ1 format!
 */

import {
  STORAGE_KEYS,
  readJson,
  readRaw,
  writeJson,
  writeRaw,
  normalizeVocabProgress,
} from "./storage.js";
import { SPEECH_RATES } from "./speech.js";

function bytesToBase64(bytes) {
  if (typeof btoa === "function") {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }
  return Buffer.from(bytes).toString("base64");
}

function base64ToBytes(b64) {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export function encodeSyncCode(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return "VQ1:" + bytesToBase64(bytes);
}

export function decodeSyncPayload(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) throw new Error("EMPTY");
  let jsonStr = trimmed;
  if (trimmed.startsWith("VQ1:")) {
    const b64 = trimmed.slice(4).replace(/\s+/g, "");
    const bytes = base64ToBytes(b64);
    jsonStr = new TextDecoder().decode(bytes);
  }
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== "object") throw new Error("INVALID");
  if (!Array.isArray(parsed.essays) && !Array.isArray(parsed.vocabDecks)) {
    throw new Error("INVALID");
  }
  return parsed;
}

export function collectSyncPayload(storage) {
  const essays = readJson(STORAGE_KEYS.ESSAYS, [], storage);
  const essayProgress = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {}, storage);
  const vocabDecks = readJson(STORAGE_KEYS.VOCAB_DECKS, [], storage);
  const vocabProgress = readJson(STORAGE_KEYS.VOCAB_PROGRESS, {}, storage);
  const vocabAutoRead = readRaw(STORAGE_KEYS.VOCAB_AUTOREAD, storage) ?? "1";
  const ent503Scope = readJson(STORAGE_KEYS.ENT503_SCOPE, null, storage);
  const ent503CustomUnits = readJson(STORAGE_KEYS.ENT503_CUSTOM_UNITS, null, storage);
  const wordDictCache = readJson(STORAGE_KEYS.WORD_DICT_CACHE, {}, storage);
  const readingProgress = readJson(STORAGE_KEYS.READING_PROGRESS, {}, storage);
  const listeningProgress = readJson(STORAGE_KEYS.LISTENING_PROGRESS, {}, storage);
  const writingDrafts = readJson(STORAGE_KEYS.WRITING_DRAFTS, {}, storage);
  const resumeActivity = readJson(STORAGE_KEYS.RESUME_ACTIVITY, null, storage);

  const theme = readRaw(STORAGE_KEYS.THEME, storage) === "dark" ? "dark" : "light";
  const speechLocale = readRaw(STORAGE_KEYS.SPEECH_LOCALE, storage) || "en-US";
  const speechRate = parseFloat(readRaw(STORAGE_KEYS.SPEECH_RATE, storage) || "1") || 1;
  const speechPitch = parseFloat(readRaw(STORAGE_KEYS.SPEECH_PITCH, storage) || "1") || 1;
  const autoSpeakDone = readRaw(STORAGE_KEYS.AUTO_SPEAK_DONE, storage) !== "0";
  const highlightTranslatePrefs = readJson(STORAGE_KEYS.HIGHLIGHT_TRANSLATE_PREFS, null, storage);

  return {
    app: "vocaquill",
    v: 3,
    exportedAt: new Date().toISOString(),
    essays: Array.isArray(essays) ? essays : [],
    essayProgress: essayProgress && typeof essayProgress === "object" ? essayProgress : {},
    vocabDecks: Array.isArray(vocabDecks) ? vocabDecks : [],
    vocabProgress: vocabProgress && typeof vocabProgress === "object" ? vocabProgress : {},
    ent503Scope,
    ent503CustomUnits: Array.isArray(ent503CustomUnits) ? ent503CustomUnits : null,
    wordDictCache: wordDictCache && typeof wordDictCache === "object" ? wordDictCache : {},
    readingProgress: readingProgress && typeof readingProgress === "object" ? readingProgress : {},
    listeningProgress:
      listeningProgress && typeof listeningProgress === "object" ? listeningProgress : {},
    writingDrafts: writingDrafts && typeof writingDrafts === "object" ? writingDrafts : {},
    resumeActivity: resumeActivity && typeof resumeActivity === "object" ? resumeActivity : null,
    prefs: {
      theme,
      speechLocale,
      speechRate,
      speechPitch,
      autoSpeakDone,
      vocabAutoRead,
      ...(highlightTranslatePrefs && typeof highlightTranslatePrefs === "object"
        ? { highlightTranslatePrefs }
        : {}),
    },
  };
}

function mergeVocabProgressObjects(existingRaw, incomingRaw, replaceMode, storage) {
  if (replaceMode) {
    return normalizeVocabProgress(incomingRaw || {}, storage);
  }
  const existing = normalizeVocabProgress(existingRaw || {}, storage);
  const incoming = normalizeVocabProgress(incomingRaw || {}, storage);

  const mergedLearned = { ...existing.learned };
  for (const [deckId, items] of Object.entries(incoming.learned || {})) {
    mergedLearned[deckId] = { ...(mergedLearned[deckId] || {}), ...items };
  }

  const mergedWrong = { ...existing.wrong };
  for (const [deckId, items] of Object.entries(incoming.wrong || {})) {
    mergedWrong[deckId] = { ...(mergedWrong[deckId] || {}), ...items };
  }

  const mergedPracticed = { ...existing.practiced };
  for (const [deckId, items] of Object.entries(incoming.practiced || {})) {
    mergedPracticed[deckId] = { ...(mergedPracticed[deckId] || {}), ...items };
  }

  // Keep newer activeSession if both exist
  let activeSession = existing.activeSession || null;
  if (incoming.activeSession) {
    if (!activeSession || (incoming.activeSession.updatedAt || 0) >= (activeSession.updatedAt || 0)) {
      activeSession = incoming.activeSession;
    }
  }

  return {
    ...existing,
    ...incoming,
    schemaVersion: 2,
    learned: mergedLearned,
    wrong: mergedWrong,
    practiced: mergedPracticed,
    activeSession,
  };
}

export function applySyncPayload(payload, replaceMode = false, storage) {
  const incomingEssays = Array.isArray(payload.essays)
    ? payload.essays.filter(
        (it) => it && typeof it.id === "string" && typeof it.en === "string" && it.en.trim()
      )
    : [];
  const incomingDecks = Array.isArray(payload.vocabDecks)
    ? payload.vocabDecks.filter(
        (d) => d && typeof d.id === "string" && Array.isArray(d.items) && d.items.length
      )
    : [];

  // 1. Essays
  let nextEssays;
  if (replaceMode) {
    nextEssays = incomingEssays;
  } else {
    const existing = readJson(STORAGE_KEYS.ESSAYS, [], storage);
    const byId = new Map((Array.isArray(existing) ? existing : []).map((e) => [e.id, e]));
    incomingEssays.forEach((e) => byId.set(e.id, e));
    nextEssays = Array.from(byId.values());
  }
  writeJson(STORAGE_KEYS.ESSAYS, nextEssays, storage);

  // 2. Essay progress
  const existingEssayProg = replaceMode ? {} : readJson(STORAGE_KEYS.ESSAY_PROGRESS, {}, storage);
  const nextEssayProg = {
    ...(existingEssayProg && typeof existingEssayProg === "object" ? existingEssayProg : {}),
    ...(payload.essayProgress && typeof payload.essayProgress === "object" ? payload.essayProgress : {}),
  };
  writeJson(STORAGE_KEYS.ESSAY_PROGRESS, nextEssayProg, storage);

  // 3. Personal vocab decks
  const existingDecks = replaceMode ? [] : readJson(STORAGE_KEYS.VOCAB_DECKS, [], storage);
  const deckMap = new Map(
    (Array.isArray(existingDecks) ? existingDecks : []).map((d) => [d.id, d])
  );
  incomingDecks.forEach((d) => deckMap.set(d.id, d));
  const nextDecks = Array.from(deckMap.values());
  writeJson(STORAGE_KEYS.VOCAB_DECKS, nextDecks, storage);

  // 4. Vocab progress (preserving legacy keys + deep merging v2 learned/wrong/activeSession)
  const existingVocabProg = readJson(STORAGE_KEYS.VOCAB_PROGRESS, {}, storage);
  const nextVocabProg = mergeVocabProgressObjects(
    existingVocabProg,
    payload.vocabProgress,
    replaceMode,
    storage
  );
  writeJson(STORAGE_KEYS.VOCAB_PROGRESS, nextVocabProg, storage);

  // 5. Word dict cache
  if (payload.wordDictCache && typeof payload.wordDictCache === "object") {
    const existingCache = replaceMode ? {} : readJson(STORAGE_KEYS.WORD_DICT_CACHE, {}, storage);
    writeJson(
      STORAGE_KEYS.WORD_DICT_CACHE,
      { ...(existingCache || {}), ...payload.wordDictCache },
      storage
    );
  }

  // 6. ENT503 scope & custom units
  if (payload.ent503Scope && typeof payload.ent503Scope === "object") {
    writeJson(STORAGE_KEYS.ENT503_SCOPE, payload.ent503Scope, storage);
  }
  if (Array.isArray(payload.ent503CustomUnits) && payload.ent503CustomUnits.length) {
    writeJson(STORAGE_KEYS.ENT503_CUSTOM_UNITS, payload.ent503CustomUnits, storage);
  }

  // 6b. Reading & Listening progress (optional, backward-compatible with older VQ1 backups)
  if (payload.readingProgress && typeof payload.readingProgress === "object") {
    const existingRead = replaceMode ? {} : readJson(STORAGE_KEYS.READING_PROGRESS, {}, storage);
    writeJson(
      STORAGE_KEYS.READING_PROGRESS,
      { ...(existingRead || {}), ...payload.readingProgress },
      storage
    );
  }
  if (payload.listeningProgress && typeof payload.listeningProgress === "object") {
    const existingListen = replaceMode ? {} : readJson(STORAGE_KEYS.LISTENING_PROGRESS, {}, storage);
    writeJson(
      STORAGE_KEYS.LISTENING_PROGRESS,
      { ...(existingListen || {}), ...payload.listeningProgress },
      storage
    );
  }
  if (payload.writingDrafts && typeof payload.writingDrafts === "object") {
    const existingDrafts = replaceMode ? {} : readJson(STORAGE_KEYS.WRITING_DRAFTS, {}, storage);
    writeJson(
      STORAGE_KEYS.WRITING_DRAFTS,
      { ...(existingDrafts || {}), ...payload.writingDrafts },
      storage
    );
  }
  if (payload.resumeActivity && typeof payload.resumeActivity === "object") {
    const existingResume = replaceMode ? null : readJson(STORAGE_KEYS.RESUME_ACTIVITY, null, storage);
    if (
      !existingResume ||
      (payload.resumeActivity.updatedAt || 0) >= (existingResume.updatedAt || 0)
    ) {
      writeJson(STORAGE_KEYS.RESUME_ACTIVITY, payload.resumeActivity, storage);
    }
  }

  // 7. Preferences
  if (payload.prefs && typeof payload.prefs === "object") {
    const p = payload.prefs;
    if (p.theme === "dark" || p.theme === "light") {
      writeRaw(STORAGE_KEYS.THEME, p.theme, storage);
    }
    if (p.vocabAutoRead === "0" || p.vocabAutoRead === "1") {
      writeRaw(STORAGE_KEYS.VOCAB_AUTOREAD, p.vocabAutoRead, storage);
    }
    if (typeof p.speechLocale === "string" && /^en-[A-Z]{2}$/i.test(p.speechLocale)) {
      writeRaw(STORAGE_KEYS.SPEECH_LOCALE, p.speechLocale, storage);
    }
    if (Number.isFinite(Number(p.speechRate)) && SPEECH_RATES.includes(Number(p.speechRate))) {
      writeRaw(STORAGE_KEYS.SPEECH_RATE, String(Number(p.speechRate)), storage);
    }
    if (Number.isFinite(Number(p.speechPitch)) && p.speechPitch >= 0.8 && p.speechPitch <= 1.25) {
      writeRaw(STORAGE_KEYS.SPEECH_PITCH, String(p.speechPitch), storage);
    }
    if (typeof p.autoSpeakDone === "boolean") {
      writeRaw(STORAGE_KEYS.AUTO_SPEAK_DONE, p.autoSpeakDone ? "1" : "0", storage);
    }
    if (p.highlightTranslatePrefs && typeof p.highlightTranslatePrefs === "object") {
      writeJson(STORAGE_KEYS.HIGHLIGHT_TRANSLATE_PREFS, p.highlightTranslatePrefs, storage);
    }
  }

  return {
    essaysCount: nextEssays.length,
    decksCount: nextDecks.length,
  };
}
