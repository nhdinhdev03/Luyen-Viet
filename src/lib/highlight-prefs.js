/**
 * Persistent user preferences for Highlight-to-Translate.
 * Defaults to enabled with phonetics & contextual meaning shown.
 */

import { STORAGE_KEYS, readJson, writeJson } from "./storage.js";

export const DEFAULT_HIGHLIGHT_PREFS = Object.freeze({
  enabled: true,
  showPhonetics: true,
  showContext: true,
});

export function normalizeHighlightPrefs(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_HIGHLIGHT_PREFS };
  }
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_HIGHLIGHT_PREFS.enabled,
    showPhonetics:
      typeof raw.showPhonetics === "boolean"
        ? raw.showPhonetics
        : DEFAULT_HIGHLIGHT_PREFS.showPhonetics,
    showContext:
      typeof raw.showContext === "boolean" ? raw.showContext : DEFAULT_HIGHLIGHT_PREFS.showContext,
  };
}

export function loadHighlightPrefs(storage) {
  const raw = readJson(STORAGE_KEYS.HIGHLIGHT_TRANSLATE_PREFS, null, storage);
  return normalizeHighlightPrefs(raw);
}

export function saveHighlightPrefs(prefs, storage) {
  const clean = normalizeHighlightPrefs(prefs);
  writeJson(STORAGE_KEYS.HIGHLIGHT_TRANSLATE_PREFS, clean, storage);
  return clean;
}
