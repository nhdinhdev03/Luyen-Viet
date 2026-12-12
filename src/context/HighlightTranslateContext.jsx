import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "./AppContext.jsx";
import { HighlightTranslatePopup } from "../components/HighlightTranslatePopup.jsx";
import { useTextSelection } from "../hooks/useTextSelection.js";
import { loadHighlightPrefs, saveHighlightPrefs } from "../lib/highlight-prefs.js";

const EMPTY_PAGE_CONTEXT = Object.freeze({
  unitId: "",
  unitTitle: "",
  lessonTag: "",
  exerciseId: "",
  readingTitle: "",
  passagePhrases: [],
  sentences: null,
  resetKey: "",
});

const HighlightTranslateContext = createContext(null);

export function HighlightTranslateProvider({ children }) {
  const location = useLocation();
  const {
    storageRevision,
    ent503Units,
    personalDecks,
    savePersonalDecks,
    wordDictCache,
    mergeWordDictCache,
    showToast,
  } = useApp();

  const mainContainerRef = useRef(null);
  const popupRef = useRef(null);

  const [htPrefs, setHtPrefs] = useState(() => loadHighlightPrefs());
  const [pageContext, setPageContextState] = useState(EMPTY_PAGE_CONTEXT);

  const updateHtPrefs = useCallback((patch) => {
    setHtPrefs((prev) => saveHighlightPrefs({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    if (storageRevision > 0) {
      setHtPrefs(loadHighlightPrefs());
    }
  }, [storageRevision]);

  const registerPageContext = useCallback((nextCtx) => {
    if (!nextCtx) {
      setPageContextState(EMPTY_PAGE_CONTEXT);
      return;
    }
    setPageContextState({
      unitId: nextCtx.unitId || "",
      unitTitle: nextCtx.unitTitle || "",
      lessonTag: nextCtx.lessonTag || "",
      exerciseId: nextCtx.exerciseId || "",
      readingTitle: nextCtx.readingTitle || "",
      passagePhrases: Array.isArray(nextCtx.passagePhrases) ? nextCtx.passagePhrases : [],
      sentences: Array.isArray(nextCtx.sentences) ? nextCtx.sentences : null,
      resetKey: nextCtx.resetKey || "",
    });
  }, []);

  const combinedResetKey = `${location.pathname}${location.search}:${pageContext.resetKey || ""}`;

  const { selection, clearSelection, shouldSuppressClick, overrideSelectionText } =
    useTextSelection({
      containerRef: mainContainerRef,
      popupRef,
      enabled: htPrefs.enabled,
      resetKey: combinedResetKey,
      sentences: pageContext.sentences,
    });

  const value = useMemo(
    () => ({
      mainContainerRef,
      htPrefs,
      updateHtPrefs,
      selection,
      clearSelection,
      shouldSuppressClick,
      registerPageContext,
    }),
    [htPrefs, updateHtPrefs, selection, clearSelection, shouldSuppressClick, registerPageContext]
  );

  return (
    <HighlightTranslateContext.Provider value={value}>
      {children}
      <HighlightTranslatePopup
        selection={selection}
        popupRef={popupRef}
        onClose={() => clearSelection(false)}
        onPickSuggestion={overrideSelectionText}
        prefs={htPrefs}
        unitId={pageContext.unitId}
        unitTitle={pageContext.unitTitle}
        lessonTag={pageContext.lessonTag}
        exerciseId={pageContext.exerciseId}
        readingTitle={pageContext.readingTitle}
        passagePhrases={pageContext.passagePhrases}
        ent503Units={ent503Units}
        personalDecks={personalDecks}
        savePersonalDecks={savePersonalDecks}
        wordDictCache={wordDictCache}
        mergeWordDictCache={mergeWordDictCache}
        showToast={showToast}
      />
    </HighlightTranslateContext.Provider>
  );
}

export function useHighlightTranslate() {
  const ctx = useContext(HighlightTranslateContext);
  if (!ctx) {
    throw new Error("useHighlightTranslate must be used within HighlightTranslateProvider");
  }
  return ctx;
}

/**
 * Registers route-specific learning metadata (Unit, Lesson, passage phrases, sentences)
 * for the global Highlight-to-Translate engine while the page is mounted,
 * and cleans up automatically on unmount.
 */
export function useHighlightContext(contextObj) {
  const { registerPageContext } = useHighlightTranslate();
  const latestRef = useRef(contextObj);
  latestRef.current = contextObj;

  const signature = [
    contextObj?.unitId || "",
    contextObj?.unitTitle || "",
    contextObj?.lessonTag || "",
    contextObj?.exerciseId || "",
    contextObj?.readingTitle || "",
    contextObj?.resetKey || "",
    Array.isArray(contextObj?.passagePhrases) ? contextObj.passagePhrases.length : 0,
    Array.isArray(contextObj?.sentences) ? contextObj.sentences.length : 0,
  ].join("|");

  useEffect(() => {
    registerPageContext(latestRef.current);
  }, [signature, registerPageContext]);

  useEffect(() => {
    return () => {
      registerPageContext(null);
    };
  }, [registerPageContext]);
}
