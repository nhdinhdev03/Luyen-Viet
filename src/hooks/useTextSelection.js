import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeSelectedText } from "../lib/translate-engine.js";

function getElementFromNode(node) {
  if (!node) return null;
  return node.nodeType === 1 ? node : node.parentElement || null;
}

function getSafeRangeRect(range) {
  if (!range) return null;
  const r = range.getBoundingClientRect();
  if (r && (r.width > 0 || r.height > 0)) {
    return {
      top: r.top,
      left: r.left,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  }
  const rects = range.getClientRects?.();
  if (rects && rects.length > 0) {
    const first = rects[0];
    return {
      top: first.top,
      left: first.left,
      right: first.right,
      bottom: first.bottom,
      width: first.width,
      height: first.height,
    };
  }
  return null;
}

function readSelectionInsideContainer(containerEl, sentences = null) {
  if (!containerEl || typeof window === "undefined") return null;
  const sel = window.getSelection?.();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;

  const range = sel.getRangeAt(0);
  const startEl = getElementFromNode(range.startContainer);
  const endEl = getElementFromNode(range.endContainer);
  if (!startEl || !endEl) return null;

  // Both ends must live inside the target English reading container
  if (!containerEl.contains(startEl) || !containerEl.contains(endEl)) {
    return null;
  }

  const rawText = sel.toString();
  if (!rawText || !rawText.trim()) return null;

  const startSentEl = startEl.closest("[data-sentence-index]");
  const endSentEl = endEl.closest("[data-sentence-index]");
  const startIdx = startSentEl ? Number(startSentEl.dataset.sentenceIndex) : -1;
  const endIdx = endSentEl ? Number(endSentEl.dataset.sentenceIndex) : -1;

  const sameSentence = Number.isInteger(startIdx) && startIdx >= 0 && startIdx === endIdx;
  const sentenceIndex = sameSentence ? startIdx : -1;

  let contextSentence = "";
  if (sameSentence) {
    if (Array.isArray(sentences) && typeof sentences[startIdx] === "string") {
      contextSentence = sentences[startIdx];
    } else {
      const contentNode = startSentEl.querySelector("[data-sentence-content]") || startSentEl;
      contextSentence = String(contentNode.textContent || "").replace(/\s+/g, " ").trim();
    }
  }

  const norm = normalizeSelectedText(rawText, contextSentence);
  if (!norm.clean) return null;

  const rect = getSafeRangeRect(range);
  if (!rect) return null;

  return {
    rawText,
    text: norm.clean,
    kind: norm.kind,
    wordCount: norm.wordCount,
    isMultiLine: norm.isMultiLine || !sameSentence,
    sentenceIndex,
    contextSentence,
    rect,
  };
}

/**
 * Reusable text-selection hook for Highlight-to-Translate.
 * - Zero setInterval polling
 * - Suppresses API churn while dragging mouse (emits on pointerup)
 * - Debounces touch selectionchange (supports long-press + handle dragging on mobile/tablet)
 * - Reposition-tracks via requestAnimationFrame on scroll & resize
 * - Provides shouldSuppressClick() so drag/double-click never collides with sentence click
 */
export function useTextSelection({
  containerRef,
  popupRef,
  enabled = true,
  debounceMs = 240,
  resetKey = "",
  sentences = null,
} = {}) {
  const [selection, setSelection] = useState(null);

  const isMouseDownRef = useRef(false);
  const pointerTypeRef = useRef("mouse");
  const debounceTimerRef = useRef(null);
  const settleTimerRef = useRef(null);
  const rafRef = useRef(0);
  const recentSelectionAtRef = useRef(0);
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;

  const clearSelection = useCallback((alsoClearBrowserSelection = false) => {
    clearTimeout(debounceTimerRef.current);
    clearTimeout(settleTimerRef.current);
    setSelection(null);
    if (alsoClearBrowserSelection && typeof window !== "undefined") {
      try {
        window.getSelection?.()?.removeAllRanges();
      } catch {
        // ignore
      }
    }
  }, []);

  const commitCurrentSelection = useCallback(() => {
    if (!enabled) {
      setSelection(null);
      return;
    }
    const next = readSelectionInsideContainer(containerRef?.current, sentencesRef.current);
    if (next) {
      recentSelectionAtRef.current = Date.now();
      setSelection((prev) => {
        if (
          prev &&
          prev.text === next.text &&
          prev.sentenceIndex === next.sentenceIndex &&
          Math.abs(prev.rect.top - next.rect.top) < 1 &&
          Math.abs(prev.rect.left - next.rect.left) < 1
        ) {
          return prev;
        }
        return { ...next, seq: (prev?.seq || 0) + 1 };
      });
    } else {
      setSelection(null);
    }
  }, [enabled, containerRef]);

  // Clear immediately when disabled or when switching Unit / Lesson / Passage
  useEffect(() => {
    clearSelection(false);
  }, [enabled, resetKey, clearSelection]);

  // Core selection listeners (Pointer Events + dblclick + debounced selectionchange)
  useEffect(() => {
    if (!enabled) return undefined;
    const container = containerRef?.current;
    if (!container) return undefined;

    const onPointerDown = (e) => {
      pointerTypeRef.current = e.pointerType || "mouse";
      const target = e.target;
      const inPopup = Boolean(popupRef?.current && target && popupRef.current.contains(target));
      if (inPopup) return;

      if (container.contains(target)) {
        if (pointerTypeRef.current === "mouse") {
          isMouseDownRef.current = true;
          clearTimeout(debounceTimerRef.current);
          clearTimeout(settleTimerRef.current);
        }
      } else {
        // Clicked outside both passage container & popup -> close cleanly
        clearSelection(false);
      }
    };

    const onPointerUp = (e) => {
      const pType = e.pointerType || pointerTypeRef.current || "mouse";
      const target = e.target;
      const inPopup = Boolean(popupRef?.current && target && popupRef.current.contains(target));
      if (inPopup) {
        isMouseDownRef.current = false;
        return;
      }

      if (isMouseDownRef.current) {
        isMouseDownRef.current = false;
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = setTimeout(() => {
          commitCurrentSelection();
        }, 35);
      } else if (pType === "touch" && container.contains(target)) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          commitCurrentSelection();
        }, debounceMs);
      }
    };

    const onDoubleClick = () => {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = setTimeout(() => {
        commitCurrentSelection();
      }, 20);
    };

    const onSelectionChange = () => {
      // Never churn while mouse button is held down mid-drag
      if (isMouseDownRef.current) return;

      const sel = window.getSelection?.();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        // Only clear if we weren't interacting inside the popup
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          const live = window.getSelection?.();
          if (!live || live.isCollapsed) {
            setSelection((prev) => (prev?.isManualOverride ? prev : null));
          }
        }, 120);
        return;
      }

      // Check if selection actually belongs to our container
      const range = sel.getRangeAt(0);
      const startEl = getElementFromNode(range.startContainer);
      const endEl = getElementFromNode(range.endContainer);
      if (!startEl || !endEl || !container.contains(startEl) || !container.contains(endEl)) {
        return;
      }

      recentSelectionAtRef.current = Date.now();
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        commitCurrentSelection();
      }, debounceMs);
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        clearSelection(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    container.addEventListener("dblclick", onDoubleClick);
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(debounceTimerRef.current);
      clearTimeout(settleTimerRef.current);
      isMouseDownRef.current = false;
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      container.removeEventListener("dblclick", onDoubleClick);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, containerRef, popupRef, debounceMs, commitCurrentSelection, clearSelection]);

  // Keep popup rect synchronized on scroll & resize (via rAF, zero layout thrash)
  useEffect(() => {
    if (!selection) return undefined;
    const container = containerRef?.current;
    if (!container) return undefined;

    const scheduleRectRefresh = () => {
      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        const sel = window.getSelection?.();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const range = sel.getRangeAt(0);
        const startEl = getElementFromNode(range.startContainer);
        if (!startEl || !container.contains(startEl)) return;
        const rect = getSafeRangeRect(range);
        if (!rect) return;
        setSelection((prev) => {
          if (!prev) return null;
          if (
            Math.abs(prev.rect.top - rect.top) < 1 &&
            Math.abs(prev.rect.left - rect.left) < 1 &&
            Math.abs(prev.rect.width - rect.width) < 1
          ) {
            return prev;
          }
          return { ...prev, rect };
        });
      });
    };

    window.addEventListener("scroll", scheduleRectRefresh, { capture: true, passive: true });
    window.addEventListener("resize", scheduleRectRefresh, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleRectRefresh, { passive: true });

    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      window.removeEventListener("scroll", scheduleRectRefresh, { capture: true });
      window.removeEventListener("resize", scheduleRectRefresh);
      window.visualViewport?.removeEventListener("resize", scheduleRectRefresh);
    };
  }, [selection !== null, containerRef]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guard for ReadingPage sentence/phrase onClick so highlighting NEVER selects evidence
  const shouldSuppressClick = useCallback(() => {
    if (Date.now() - recentSelectionAtRef.current < 340) return true;
    const container = containerRef?.current;
    if (!container || typeof window === "undefined") return false;
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    const startEl = getElementFromNode(range.startContainer);
    return Boolean(startEl && container.contains(startEl) && sel.toString().trim().length > 0);
  }, [containerRef]);

  // Allow switching popup directly to a suggested full phrase without losing anchor position
  const overrideSelectionText = useCallback((nextRawText) => {
    setSelection((prev) => {
      if (!prev) return null;
      const norm = normalizeSelectedText(nextRawText, prev.contextSentence);
      if (!norm.clean) return prev;
      return {
        ...prev,
        rawText: nextRawText,
        text: norm.clean,
        kind: norm.kind,
        wordCount: norm.wordCount,
        isManualOverride: true,
        seq: (prev.seq || 0) + 1,
      };
    });
  }, []);

  return {
    selection,
    clearSelection,
    shouldSuppressClick,
    overrideSelectionText,
  };
}
