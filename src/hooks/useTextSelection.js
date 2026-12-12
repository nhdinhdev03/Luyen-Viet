import { useCallback, useEffect, useRef, useState } from "react";
import { isEnglishSelectionCandidate, normalizeSelectedText } from "../lib/translate-engine.js";

const EXCLUDED_SELECTION_SELECTOR =
  'input, textarea, select, [contenteditable="true"], .vq-header, .vq-footer, .vq-toast, .vq-sel-bar, [data-no-translate="1"]';

const CONTEXT_BLOCK_SELECTOR =
  'p, li, blockquote, .vq-term-row__ex, .vq-flashcard__example, .vq-cloze-sentence, .vq-transcript-row__en, .vq-essay-text, .vq-study-card__example, .vq-study-card__reading-snippet, .vq-study-card__essay-line, [lang="en"]';

function getElementFromNode(node) {
  if (!node) return null;
  return node.nodeType === 1 ? node : node.parentElement || null;
}

function isExcludedElement(el, popupEl) {
  if (!el) return true;
  if (popupEl && popupEl.contains(el)) return true;
  return Boolean(el.closest?.(EXCLUDED_SELECTION_SELECTOR));
}

function extractFallbackContextSentence(startEl, strippedNeedle) {
  const blockEl = startEl.closest?.(CONTEXT_BLOCK_SELECTOR);
  if (!blockEl) return "";
  const full = String(blockEl.textContent || "").replace(/\s+/g, " ").trim();
  if (!full) return "";
  if (full.length <= 400 && !/[.!?]\s+\S/.test(full)) {
    return full;
  }
  const needleLower = String(strippedNeedle || "").toLowerCase();
  const sentences = full.split(/(?<=[.!?])\s+/);
  if (needleLower && sentences.length > 1) {
    const matched = sentences.find((s) => s.toLowerCase().includes(needleLower));
    if (matched) return matched.slice(0, 400).trim();
  }
  return full.slice(0, 400).trim();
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

function readSelectionInsideContainer(containerEl, sentences = null, popupEl = null) {
  if (!containerEl || typeof window === "undefined") return null;
  const sel = window.getSelection?.();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;

  const range = sel.getRangeAt(0);
  const startEl = getElementFromNode(range.startContainer);
  const endEl = getElementFromNode(range.endContainer);
  if (!startEl || !endEl) return null;

  // Both ends must live inside the target container and outside excluded controls/UI chrome
  if (!containerEl.contains(startEl) || !containerEl.contains(endEl)) {
    return null;
  }
  if (isExcludedElement(startEl, popupEl) || isExcludedElement(endEl, popupEl)) {
    return null;
  }

  // Never spoil masked ("_") essay typing letters — let SelectionAudioBar handle hidden audio
  const essayTextEl = startEl.closest?.(".vq-essay-text") || endEl.closest?.(".vq-essay-text");
  if (essayTextEl) {
    const hiddenChars = essayTextEl.querySelectorAll('[data-sel-char][data-hidden="1"]');
    for (const sp of hiddenChars) {
      if (range.intersectsNode(sp)) return null;
    }
  }

  const rawText = sel.toString();
  if (!rawText || !rawText.trim()) return null;

  const insideEnglishLang = Boolean(
    startEl.closest?.('[lang="en"]') && endEl.closest?.('[lang="en"]')
  );
  if (!isEnglishSelectionCandidate(rawText, { insideEnglishLang })) {
    return null;
  }

  const startSentEl = startEl.closest("[data-sentence-index]");
  const endSentEl = endEl.closest("[data-sentence-index]");
  const startIdx = startSentEl ? Number(startSentEl.dataset.sentenceIndex) : -1;
  const endIdx = endSentEl ? Number(endSentEl.dataset.sentenceIndex) : -1;

  const sameSentence = Number.isInteger(startIdx) && startIdx >= 0 && startIdx === endIdx;
  const sentenceIndex = sameSentence ? startIdx : -1;

  const preliminaryNorm = normalizeSelectedText(rawText);
  if (!preliminaryNorm.clean) return null;

  let contextSentence = "";
  if (sameSentence) {
    if (Array.isArray(sentences) && typeof sentences[startIdx] === "string") {
      contextSentence = sentences[startIdx];
    } else {
      const contentNode = startSentEl.querySelector("[data-sentence-content]") || startSentEl;
      contextSentence = String(contentNode.textContent || "").replace(/\s+/g, " ").trim();
    }
  } else if (!startSentEl && !endSentEl) {
    contextSentence = extractFallbackContextSentence(startEl, preliminaryNorm.stripped);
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
    isMultiLine: norm.isMultiLine || (Boolean(startSentEl || endSentEl) && !sameSentence),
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
    const next = readSelectionInsideContainer(
      containerRef?.current,
      sentencesRef.current,
      popupRef?.current
    );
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
  }, [enabled, containerRef, popupRef]);

  // Clear immediately when disabled or when switching Unit / Lesson / Passage / Route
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

      if (container.contains(target) && !isExcludedElement(getElementFromNode(target), popupRef?.current)) {
        if (pointerTypeRef.current === "mouse") {
          isMouseDownRef.current = true;
          clearTimeout(debounceTimerRef.current);
          clearTimeout(settleTimerRef.current);
        }
      } else {
        // Clicked outside container or inside an input/header/footer -> close popup cleanly
        isMouseDownRef.current = false;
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
      } else if (
        pType === "touch" &&
        container.contains(target) &&
        !isExcludedElement(getElementFromNode(target), popupRef?.current)
      ) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          commitCurrentSelection();
        }, debounceMs);
      }
    };

    const onDoubleClick = (e) => {
      if (isExcludedElement(getElementFromNode(e.target), popupRef?.current)) return;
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

      // Check if selection actually belongs to our container and is not inside excluded elements
      const range = sel.getRangeAt(0);
      const startEl = getElementFromNode(range.startContainer);
      const endEl = getElementFromNode(range.endContainer);
      if (
        !startEl ||
        !endEl ||
        !container.contains(startEl) ||
        !container.contains(endEl) ||
        isExcludedElement(startEl, popupRef?.current) ||
        isExcludedElement(endEl, popupRef?.current)
      ) {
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

  // Guard for container click handlers (e.g., Reading evidence, Flashcard flip) so highlighting never triggers click
  const shouldSuppressClick = useCallback(() => {
    if (Date.now() - recentSelectionAtRef.current < 340) return true;
    const container = containerRef?.current;
    if (!container || typeof window === "undefined") return false;
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    const startEl = getElementFromNode(range.startContainer);
    return Boolean(
      startEl &&
        container.contains(startEl) &&
        !isExcludedElement(startEl, popupRef?.current) &&
        sel.toString().trim().length > 0
    );
  }, [containerRef, popupRef]);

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
