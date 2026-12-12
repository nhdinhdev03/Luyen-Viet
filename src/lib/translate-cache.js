/**
 * Two-tier Highlight-to-Translate Cache:
 *  - Fast session Map in memory
 *  - Persistent LRU store in localStorage (STORAGE_KEYS.TRANSLATE_CACHE, capped at 300 entries)
 */

import { STORAGE_KEYS, readJson, writeJson } from "./storage.js";

const MAX_PERSISTED_ENTRIES = 300;
const memoryCache = new Map();

export function buildTranslateCacheKey({
  text = "",
  kind = "word",
  unitId = "",
  exerciseId = "",
  lang = "en-vi",
} = {}) {
  const normText = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!normText) return "";
  // Single words share cache across exercises; phrases & sentences include exercise scope for contextual accuracy
  const scope = kind === "word" ? "global" : `${unitId || "any"}:${exerciseId || "any"}`;
  return `${lang}|${kind}|${scope}|${normText}`;
}

export function getCachedTranslation(cacheKey, storage) {
  if (!cacheKey) return null;
  if (memoryCache.has(cacheKey)) {
    const hit = memoryCache.get(cacheKey);
    // Refresh LRU position
    memoryCache.delete(cacheKey);
    memoryCache.set(cacheKey, hit);
    return hit;
  }
  const persisted = readJson(STORAGE_KEYS.TRANSLATE_CACHE, null, storage);
  if (persisted && typeof persisted === "object" && persisted[cacheKey]) {
    const entry = persisted[cacheKey];
    memoryCache.set(cacheKey, entry);
    return entry;
  }
  return null;
}

export function setCachedTranslation(cacheKey, entry, storage) {
  if (!cacheKey || !entry || typeof entry !== "object" || !entry.meaning) return;
  const stamped = {
    ...entry,
    updatedAt: Date.now(),
  };
  memoryCache.set(cacheKey, stamped);

  const persisted = readJson(STORAGE_KEYS.TRANSLATE_CACHE, {}, storage);
  const next = persisted && typeof persisted === "object" && !Array.isArray(persisted)
    ? { ...persisted }
    : {};
  next[cacheKey] = stamped;

  const keys = Object.keys(next);
  if (keys.length > MAX_PERSISTED_ENTRIES) {
    keys
      .sort((a, b) => (next[a]?.updatedAt || 0) - (next[b]?.updatedAt || 0))
      .slice(0, keys.length - MAX_PERSISTED_ENTRIES)
      .forEach((k) => {
        delete next[k];
      });
  }

  writeJson(STORAGE_KEYS.TRANSLATE_CACHE, next, storage);
}

export function clearMemoryTranslateCache() {
  memoryCache.clear();
}
