import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ENT503_DECK_ID, ENT503_UNITS } from "../data/summit-ent503.js";
import {
  STORAGE_KEYS,
  loadEnt503CustomUnits,
  loadEnt503Scope,
  loadPersonalDecks,
  loadSavedEssays,
  loadVocabProgress,
  readJson,
  readRaw,
  saveVocabProgress,
  writeJson,
  writeRaw,
} from "../lib/storage.js";
import { countSummitTotal } from "../lib/search.js";
import { recordStudyOutcome } from "../lib/study-engine.js";

const AppContext = createContext(null);

export function AppProvider({ onReloadAudio, children }) {
  const [theme, setTheme] = useState(() =>
    readRaw(STORAGE_KEYS.THEME) === "dark" ? "dark" : "light"
  );
  const [essays, setEssays] = useState(() => loadSavedEssays());
  const [personalDecks, setPersonalDecks] = useState(() => loadPersonalDecks(ENT503_DECK_ID));
  const [ent503State, setEnt503State] = useState(() => loadEnt503CustomUnits(ENT503_UNITS));
  const [ent503Scope, setEnt503Scope] = useState(() =>
    loadEnt503Scope(loadEnt503CustomUnits(ENT503_UNITS).units)
  );
  const [vocabProgress, setVocabProgress] = useState(() => loadVocabProgress());
  const [wordDictCache, setWordDictCache] = useState(() =>
    readJson(STORAGE_KEYS.WORD_DICT_CACHE, {})
  );

  // Vocab UI memory (search query & scroll position restored when returning from study)
  const [vocabUi, setVocabUi] = useState({ query: "", scrollY: 0 });

  // Global modals, toast & cross-feature storage sync revision
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [storageRevision, setStorageRevision] = useState(0);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(String(msg || ""));
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(""), 3000);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
    writeRaw(STORAGE_KEYS.THEME, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  // Reload everything from localStorage (used after Backup import or cross-tab storage event)
  const reloadAllFromStorage = useCallback(() => {
    const nextTheme = readRaw(STORAGE_KEYS.THEME) === "dark" ? "dark" : "light";
    setTheme(nextTheme);
    setEssays(loadSavedEssays());
    setPersonalDecks(loadPersonalDecks(ENT503_DECK_ID));
    const nextEnt = loadEnt503CustomUnits(ENT503_UNITS);
    setEnt503State(nextEnt);
    setEnt503Scope(loadEnt503Scope(nextEnt.units));
    setVocabProgress(loadVocabProgress());
    setWordDictCache(readJson(STORAGE_KEYS.WORD_DICT_CACHE, {}));
    setStorageRevision((r) => r + 1);
    onReloadAudio?.();
  }, [onReloadAudio]);

  useEffect(() => {
    const onStorage = (e) => {
      if (!e || !e.key) return;
      if (Object.values(STORAGE_KEYS).includes(e.key)) {
        reloadAllFromStorage();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [reloadAllFromStorage]);

  // Essay mutations
  const saveEssays = useCallback((nextEssays) => {
    setEssays(nextEssays);
    writeJson(STORAGE_KEYS.ESSAYS, nextEssays);
  }, []);

  // Word dictionary cache mutation
  const mergeWordDictCache = useCallback((entries) => {
    setWordDictCache((prev) => {
      let next = { ...prev, ...entries };
      const list = Object.entries(next);
      if (list.length > 2000) {
        next = Object.fromEntries(list.slice(list.length - 1600));
      }
      writeJson(STORAGE_KEYS.WORD_DICT_CACHE, next);
      return next;
    });
  }, []);

  // Personal deck mutations
  const savePersonalDecks = useCallback((nextDecks) => {
    setPersonalDecks(nextDecks);
    writeJson(STORAGE_KEYS.VOCAB_DECKS, nextDecks);
  }, []);

  // ENT503 custom units (.docx re-import / restore)
  const setCustomEnt503Units = useCallback((units) => {
    if (units && units.length) {
      writeJson(STORAGE_KEYS.ENT503_CUSTOM_UNITS, units);
      setEnt503State({ units, isCustom: true });
    } else {
      writeRaw(STORAGE_KEYS.ENT503_CUSTOM_UNITS, null);
      setEnt503State({ units: ENT503_UNITS, isCustom: false });
    }
  }, []);

  const updateEnt503Scope = useCallback((nextScope) => {
    setEnt503Scope((prev) => {
      const merged = { ...prev, ...nextScope };
      writeJson(STORAGE_KEYS.ENT503_SCOPE, merged);
      return merged;
    });
  }, []);

  // Vocab progress, active resume session & wrong words mutations
  const updateVocabProgress = useCallback((updater) => {
    setVocabProgress((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveVocabProgress(next);
      return next;
    });
  }, []);

  const setActiveStudySession = useCallback(
    (sessionSnapshot) => {
      updateVocabProgress((prev) => ({
        ...prev,
        activeSession: sessionSnapshot,
      }));
    },
    [updateVocabProgress]
  );

  const recordItemResult = useCallback(
    ({ deckId, itemId, isCorrect, mode, unitId, sectionId }) => {
      updateVocabProgress((prev) =>
        recordStudyOutcome(prev, { deckId, itemId, isCorrect, mode, unitId, sectionId })
      );
    },
    [updateVocabProgress]
  );

  const stats = useMemo(
    () => ({
      essaysCount: essays.length,
      personalDeckCount: personalDecks.length,
      personalWordCount: personalDecks.reduce((sum, d) => sum + (d.items?.length || 0), 0),
      ent503UnitCount: ent503State.units.length,
      ent503WordCount: countSummitTotal(ent503State.units),
    }),
    [essays.length, personalDecks, ent503State.units]
  );

  const value = useMemo(
    () => ({
      theme,
      toggleTheme,
      essays,
      saveEssays,
      personalDecks,
      savePersonalDecks,
      ent503Units: ent503State.units,
      isCustomEnt503: ent503State.isCustom,
      setCustomEnt503Units,
      ent503Scope,
      updateEnt503Scope,
      vocabProgress,
      updateVocabProgress,
      setActiveStudySession,
      recordItemResult,
      wordDictCache,
      mergeWordDictCache,
      vocabUi,
      setVocabUi,
      audioModalOpen,
      setAudioModalOpen,
      syncModalOpen,
      setSyncModalOpen,
      toastMsg,
      showToast,
      storageRevision,
      reloadAllFromStorage,
      stats,
    }),
    [
      theme,
      toggleTheme,
      essays,
      saveEssays,
      personalDecks,
      savePersonalDecks,
      ent503State.units,
      ent503State.isCustom,
      setCustomEnt503Units,
      ent503Scope,
      updateEnt503Scope,
      vocabProgress,
      updateVocabProgress,
      setActiveStudySession,
      recordItemResult,
      wordDictCache,
      mergeWordDictCache,
      vocabUi,
      audioModalOpen,
      syncModalOpen,
      toastMsg,
      showToast,
      storageRevision,
      reloadAllFromStorage,
      stats,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
