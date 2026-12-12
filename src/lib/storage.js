/**
 * Backward-compatible storage layer preserving all original localStorage keys
 * and non-destructive schema migration.
 */

export const STORAGE_KEYS = {
  ESSAYS: "essay_practice_list",
  LAST_ESSAY: "vocaquill_last_essay_id",
  ESSAY_PROGRESS: "vocaquill_essay_progress",
  WORD_DICT_CACHE: "vocaquill_word_dict_cache",
  STUDIO_TAB: "vocaquill_studio_tab",
  THEME: "vocaquill_studio_theme",
  SPEECH_LOCALE: "essay_speech_locale",
  SPEECH_RATE: "vocaquill_speech_rate",
  SPEECH_VOICE_URI: "vocaquill_speech_voice_uri",
  SPEECH_PITCH: "vocaquill_speech_pitch",
  AUTO_SPEAK_DONE: "vocaquill_auto_speak_done",
  VOCAB_DECKS: "vocaquill_vocab_decks",
  VOCAB_LAST_DECK: "vocaquill_vocab_last_deck",
  VOCAB_PROGRESS: "vocaquill_vocab_progress",
  VOCAB_AUTOREAD: "vocaquill_vocab_auto_read",
  ENT503_SCOPE: "vocaquill_ent503_scope",
  ENT503_CUSTOM_UNITS: "vocaquill_ent503_custom_units",
  VOCAB_PROGRESS_LEGACY_BACKUP: "vocaquill_vocab_progress_v1_backup",
  READING_PROGRESS: "vocaquill_reading_progress",
  LISTENING_PROGRESS: "vocaquill_listening_progress",
  WRITING_DRAFTS: "vocaquill_writing_drafts",
  RESUME_ACTIVITY: "vocaquill_resume_activity",
  HIGHLIGHT_TRANSLATE_PREFS: "vocaquill_highlight_translate_prefs",
  TRANSLATE_CACHE: "vocaquill_highlight_translate_cache",
};

export const LEGACY_SAMPLE_ESSAY_IDS = new Set(["default-1", "default-2"]);

function getStore(customStorage) {
  if (customStorage) return customStorage;
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  return null;
}

export function readRaw(key, storage) {
  const s = getStore(storage);
  if (!s) return null;
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

export function writeRaw(key, value, storage) {
  const s = getStore(storage);
  if (!s) return false;
  try {
    if (value === null || value === undefined) {
      s.removeItem(key);
    } else {
      s.setItem(key, String(value));
    }
    return true;
  } catch {
    return false;
  }
}

export function readJson(key, fallback, storage) {
  const raw = readRaw(key, storage);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value, storage) {
  try {
    return writeRaw(key, JSON.stringify(value), storage);
  } catch {
    return false;
  }
}

/**
 * Safely normalize vocabProgress object (vocaquill_vocab_progress).
 * Keeps any existing arbitrary legacy keys intact and backs up pre-migration
 * raw object once if upgrading from a non-versioned shape.
 */
export function createEmptyVocabProgress() {
  return {
    schemaVersion: 2,
    learned: {}, // { [deckId]: { [itemId]: { masteredAt, correctCount } } }
    wrong: {}, // { [deckId]: { [itemId]: { count, updatedAt, mode, unitId, sectionId } } }
    practiced: {}, // { [deckId]: { [itemId]: { updatedAt, mode, unitId, sectionId } } }
    activeSession: null, // exact resume snapshot
  };
}

export function normalizeVocabProgress(rawObj, storage) {
  const base = createEmptyVocabProgress();
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) {
    return base;
  }

  // Idempotent backup if legacy keys existed before schemaVersion 2
  const hasLegacyKeys =
    rawObj.schemaVersion !== 2 &&
    Object.keys(rawObj).some(
      (k) => !["schemaVersion", "learned", "wrong", "practiced", "activeSession"].includes(k)
    );
  if (hasLegacyKeys && storage) {
    if (!readRaw(STORAGE_KEYS.VOCAB_PROGRESS_LEGACY_BACKUP, storage)) {
      writeJson(STORAGE_KEYS.VOCAB_PROGRESS_LEGACY_BACKUP, rawObj, storage);
    }
  }

  // Preserve extra legacy properties non-destructively
  const merged = { ...rawObj, ...base };

  if (rawObj.learned && typeof rawObj.learned === "object" && !Array.isArray(rawObj.learned)) {
    merged.learned = rawObj.learned;
  }
  if (rawObj.wrong && typeof rawObj.wrong === "object" && !Array.isArray(rawObj.wrong)) {
    merged.wrong = rawObj.wrong;
  }
  if (rawObj.practiced && typeof rawObj.practiced === "object" && !Array.isArray(rawObj.practiced)) {
    merged.practiced = rawObj.practiced;
  }
  if (rawObj.activeSession && typeof rawObj.activeSession === "object") {
    merged.activeSession = rawObj.activeSession;
  }
  merged.schemaVersion = 2;
  return merged;
}

export function loadVocabProgress(storage) {
  const raw = readJson(STORAGE_KEYS.VOCAB_PROGRESS, null, storage);
  return normalizeVocabProgress(raw, storage);
}

export function saveVocabProgress(progress, storage) {
  return writeJson(STORAGE_KEYS.VOCAB_PROGRESS, progress, storage);
}

export function loadSavedEssays(storage) {
  const parsed = readJson(STORAGE_KEYS.ESSAYS, [], storage);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item) =>
      item &&
      typeof item.id === "string" &&
      !LEGACY_SAMPLE_ESSAY_IDS.has(item.id) &&
      typeof item.en === "string" &&
      item.en.trim().length > 0
  );
}

export function loadPersonalDecks(ent503DeckId, storage) {
  const parsed = readJson(STORAGE_KEYS.VOCAB_DECKS, [], storage);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (d) =>
      d &&
      typeof d.id === "string" &&
      d.id !== ent503DeckId &&
      Array.isArray(d.items) &&
      d.items.length > 0
  );
}

export function loadEnt503CustomUnits(fallbackUnits, storage) {
  const parsed = readJson(STORAGE_KEYS.ENT503_CUSTOM_UNITS, null, storage);
  if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.sections) {
    return { units: parsed, isCustom: true };
  }
  return { units: fallbackUnits, isCustom: false };
}

export function loadEnt503Scope(units, storage) {
  const raw = readJson(STORAGE_KEYS.ENT503_SCOPE, null, storage);
  const firstUnit = units[0]?.id || "u01";
  if (!raw || typeof raw !== "object") {
    return { unitId: firstUnit, sectionId: "ALL" };
  }
  if (raw.unitId === "ALL") {
    return { unitId: "ALL", sectionId: "ALL" };
  }
  const validUnit = units.find((u) => u.id === raw.unitId);
  if (!validUnit) return { unitId: firstUnit, sectionId: "ALL" };
  const validSec =
    raw.sectionId === "ALL" || validUnit.sections.some((s) => s.id === raw.sectionId);
  return {
    unitId: validUnit.id,
    sectionId: validSec ? raw.sectionId : "ALL",
  };
}

export function loadComprehensionProgress(storageKey, storage) {
  const parsed = readJson(storageKey, {}, storage);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

export function saveComprehensionProgress(storageKey, progressMap, storage) {
  return writeJson(storageKey, progressMap || {}, storage);
}

export function loadWritingDrafts(storage) {
  const parsed = readJson(STORAGE_KEYS.WRITING_DRAFTS, {}, storage);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

export function saveWritingDrafts(draftsMap, storage) {
  return writeJson(STORAGE_KEYS.WRITING_DRAFTS, draftsMap || {}, storage);
}

export function loadResumeActivity(storage) {
  const parsed = readJson(STORAGE_KEYS.RESUME_ACTIVITY, null, storage);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
}

export function saveResumeActivity(activity, storage) {
  if (!activity) return writeRaw(STORAGE_KEYS.RESUME_ACTIVITY, null, storage);
  return writeJson(STORAGE_KEYS.RESUME_ACTIVITY, activity, storage);
}
