import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconBookmark,
  IconCheck,
  IconCopy,
  IconCross,
  IconRefresh,
  IconSpeaker,
  IconStop,
} from "./Icons.jsx";
import { useAudio } from "../context/AudioContext.jsx";
import { computePopupPosition } from "../lib/popup-position.js";
import { enrichWordPhonetics, translateHighlightSelection } from "../lib/translate-engine.js";
import { findSavedVocabEntry, toggleSaveReadingVocab } from "../lib/vocab-saver.js";

function getPrefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

async function copyTextSafely(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to manual fallback
    }
  }
  // Safe fallback that preserves active browser selection
  try {
    const sel = window.getSelection?.();
    const savedRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (savedRange && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
    return ok;
  } catch {
    return false;
  }
}

export function HighlightTranslatePopup({
  selection,
  popupRef,
  onClose,
  onPickSuggestion,
  prefs,
  unitId = "",
  unitTitle = "",
  lessonTag = "",
  exerciseId = "",
  readingTitle = "",
  passagePhrases = [],
  ent503Units = [],
  personalDecks = [],
  savePersonalDecks,
  wordDictCache = {},
  mergeWordDictCache,
  showToast,
}) {
  const { speakText, stopSpeech, badgeLabel } = useAudio();

  const [renderedSel, setRenderedSel] = useState(selection);
  const [isClosing, setIsClosing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveFlash, setSaveFlash] = useState(false);
  const [position, setPosition] = useState({
    mode: "popover",
    left: 16,
    top: 96,
    placement: "top",
    arrowLeft: 160,
  });

  const abortRef = useRef(null);
  const reqSeqRef = useRef(0);
  const closeTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const saveTimerRef = useRef(null);
  const speakingRef = useRef(false);

  // Sync renderedSelection with graceful exit animation
  useEffect(() => {
    clearTimeout(closeTimerRef.current);
    if (selection) {
      setRenderedSel(selection);
      setIsClosing(false);
      return;
    }
    if (renderedSel) {
      if (speakingRef.current) {
        stopSpeech();
      }
      if (getPrefersReducedMotion()) {
        setRenderedSel(null);
        setIsClosing(false);
      } else {
        setIsClosing(true);
        closeTimerRef.current = setTimeout(() => {
          setRenderedSel(null);
          setIsClosing(false);
        }, 150);
      }
    }
  }, [selection]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup timers & in-flight requests on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearTimeout(closeTimerRef.current);
      clearTimeout(copyTimerRef.current);
      clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Translate whenever selection text / exercise / retry changes
  useEffect(() => {
    if (!selection?.text) {
      abortRef.current?.abort();
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const mySeq = ++reqSeqRef.current;

    if (speakingRef.current) {
      stopSpeech();
    }
    setCopied(false);
    setLoading(true);

    translateHighlightSelection(
      {
        rawText: selection.rawText || selection.text,
        contextSentence: selection.contextSentence || "",
        unitId,
        lessonTag,
        exerciseId,
        passagePhrases,
        ent503Units,
        personalDecks,
        wordDictCache,
      },
      {
        signal: ctrl.signal,
        skipCache: retryToken > 0,
      }
    )
      .then((res) => {
        if (ctrl.signal.aborted || mySeq !== reqSeqRef.current) return;
        setResult(res);
        setLoading(false);

        // Cache single-word meaning into shared wordDictCache for Essay studio reuse too
        if (res?.ok && res.kind === "word" && res.meaning && !res.offlineFallback && mergeWordDictCache) {
          const k = res.text.toLowerCase().trim();
          if (k && !wordDictCache[k]) {
            mergeWordDictCache({ [k]: res.meaning });
          }
        }

        // Non-blocking authentic IPA enrichment for local/Summit 2 single-word hits
        if (res?.ok && res.needsIpaEnrichment && prefs?.showPhonetics) {
          enrichWordPhonetics(res.text, res.lemmaCandidates || [], { signal: ctrl.signal }).then(
            (meta) => {
              if (!meta || ctrl.signal.aborted || mySeq !== reqSeqRef.current) return;
              if (!meta.ipa && !meta.pos) return;
              setResult((prev) => {
                if (!prev || prev.text !== res.text) return prev;
                return {
                  ...prev,
                  ipa: prev.ipa || meta.ipa || "",
                  pos: prev.pos || meta.pos || "",
                };
              });
            }
          );
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError" || ctrl.signal.aborted || mySeq !== reqSeqRef.current) return;
        setResult({
          ok: false,
          errorType: "network",
          message: "Không thể kết nối dịch vụ dịch lúc này. Vui lòng thử lại.",
          text: selection.text,
          kind: selection.kind,
        });
        setLoading(false);
      });

    return () => {
      ctrl.abort();
    };
  }, [
    selection?.text,
    selection?.contextSentence,
    selection?.seq,
    unitId,
    lessonTag,
    exerciseId,
    retryToken,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // Measure & clamp popup position whenever selection rect or content size updates
  useLayoutEffect(() => {
    if (!renderedSel?.rect) return;
    const el = popupRef?.current;
    const width = el?.offsetWidth || 356;
    const height = el?.offsetHeight || 220;
    const headerEl = document.querySelector(".vq-header");
    const headerHeight = headerEl ? Math.ceil(headerEl.getBoundingClientRect().bottom) : 84;

    const nextPos = computePopupPosition({
      selectionRect: renderedSel.rect,
      popupSize: { width, height },
      viewport: {
        width: window.innerWidth,
        height: window.visualViewport?.height || window.innerHeight,
      },
      headerHeight,
    });
    setPosition(nextPos);
  }, [renderedSel, loading, result, prefs?.showPhonetics, prefs?.showContext, popupRef]);

  const activeTerm = result?.text || renderedSel?.text || "";
  const isLongSentence = (result?.kind || renderedSel?.kind) === "sentence";

  const savedEntry = useMemo(
    () => (activeTerm ? findSavedVocabEntry(personalDecks, activeTerm) : null),
    [personalDecks, activeTerm]
  );
  const isSaved = Boolean(savedEntry);

  const handleToggleSpeak = useCallback(() => {
    if (!activeTerm) return;
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    speakText(activeTerm, {
      onStart: () => {
        speakingRef.current = true;
        setIsSpeaking(true);
      },
      onEnd: () => {
        speakingRef.current = false;
        setIsSpeaking(false);
      },
    });
  }, [activeTerm, isSpeaking, speakText, stopSpeech]);

  const handleCopy = useCallback(async () => {
    const textToCopy = result?.ok
      ? isLongSentence
        ? result.meaning
        : `${activeTerm} — ${result.meaning}`
      : activeTerm;
    if (!textToCopy) return;
    const ok = await copyTextSafely(textToCopy);
    if (ok) {
      setCopied(true);
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    }
  }, [activeTerm, result, isLongSentence]);

  const handleToggleSave = useCallback(() => {
    if (!savePersonalDecks || !activeTerm) return;
    if (!isSaved && (!result?.ok || !result.meaning)) return;

    const res = toggleSaveReadingVocab(personalDecks, {
      term: activeTerm,
      meaning: result?.meaning || "",
      ipa: isLongSentence ? "" : result?.ipa || "",
      pos: isLongSentence ? "" : result?.pos || "",
      example: renderedSel?.contextSentence || "",
      unitId,
      unitTitle,
      lessonTag,
      readingTitle,
    });

    if (!res.changed) return;
    savePersonalDecks(res.nextDecks);
    setSaveFlash(true);
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => setSaveFlash(false), 700);
    showToast?.(
      res.saved
        ? `Đã lưu “${activeTerm}” vào ${res.deckTitle}.`
        : `Đã bỏ lưu “${activeTerm}” khỏi ${res.deckTitle}.`
    );
  }, [
    savePersonalDecks,
    activeTerm,
    isSaved,
    result,
    isLongSentence,
    personalDecks,
    renderedSel?.contextSentence,
    unitId,
    unitTitle,
    lessonTag,
    readingTitle,
    showToast,
  ]);

  const handleClose = useCallback(() => {
    if (speakingRef.current) stopSpeech();
    onClose?.();
  }, [stopSpeech, onClose]);

  const handleRetry = useCallback(() => {
    setRetryToken((n) => n + 1);
  }, []);

  if (!renderedSel || typeof document === "undefined") return null;

  const isSheet = position.mode === "sheet";
  const showPhoneticLine = Boolean(!isLongSentence && prefs?.showPhonetics && result?.ipa);
  const showPosLine = Boolean(!isLongSentence && result?.pos);
  const showLemmaLine = Boolean(!isLongSentence && result?.lemma);
  const showContextBlock = Boolean(prefs?.showContext && result?.ok && result?.contextMeaning);
  const showAltMeanings = Boolean(
    !isLongSentence && result?.ok && Array.isArray(result.altMeanings) && result.altMeanings.length > 0
  );
  const showSuggestion = Boolean(
    !isLongSentence && result?.suggestedPhrase?.text && result.suggestedPhrase.text.toLowerCase() !== activeTerm.toLowerCase()
  );

  const popupStyle = isSheet
    ? undefined
    : {
        left: `${position.left}px`,
        top: `${position.top}px`,
        "--vq-ht-arrow-x": `${position.arrowLeft}px`,
      };

  const popupContent = (
    <>
      {isSheet ? (
        <div
          className={`vq-ht-backdrop ${isClosing ? "is-closing" : ""}`}
          aria-hidden="true"
          onClick={handleClose}
        />
      ) : null}

      <div
        ref={popupRef}
        className={`vq-ht-popup ${isSheet ? "is-sheet" : `is-popover is-${position.placement}`} ${
          isClosing ? "is-closing" : ""
        }`}
        style={popupStyle}
        role="dialog"
        aria-modal={isSheet ? "true" : "false"}
        aria-label={`Bản dịch cho ${activeTerm}`}
        onMouseDown={(e) => {
          // Keep user's highlighted text selection intact while interacting with popup controls
          e.preventDefault();
        }}
      >
        {isSheet ? <div className="vq-ht-popup__handle" aria-hidden="true" /> : null}

        {/* Header: Selected term/text + Pronounce + Close */}
        <div className="vq-ht-popup__head">
          <div className="vq-ht-popup__term-col">
            <div
              className={`vq-ht-popup__term ${isLongSentence ? "is-sentence" : ""}`}
              lang="en"
            >
              {activeTerm}
            </div>

            {!loading && (showPhoneticLine || showPosLine || showLemmaLine) ? (
              <div className="vq-ht-popup__meta">
                {showPhoneticLine ? (
                  <span className="vq-ht-popup__ipa" aria-label={`Phiên âm ${result.ipa}`}>
                    {result.ipa}
                  </span>
                ) : null}
                {showPosLine ? <span className="vq-ht-popup__pos">{result.pos}</span> : null}
                {showLemmaLine ? (
                  <span className="vq-ht-popup__lemma">
                    Nguyên mẫu: <strong>{result.lemma}</strong>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="vq-ht-popup__head-actions">
            <button
              type="button"
              className={`vq-ht-icon-btn ${isSpeaking ? "is-speaking" : ""}`}
              aria-label={isSpeaking ? "Dừng phát âm" : `Phát âm ${activeTerm} (${badgeLabel.short})`}
              aria-pressed={isSpeaking}
              title={isSpeaking ? "Dừng phát âm" : `Phát âm (${badgeLabel.full})`}
              onClick={handleToggleSpeak}
            >
              {isSpeaking ? <IconStop size={15} /> : <IconSpeaker size={16} />}
            </button>
            <button
              type="button"
              className="vq-ht-icon-btn"
              aria-label="Đóng bảng dịch"
              title="Đóng (Esc)"
              onClick={handleClose}
            >
              <IconCross size={15} />
            </button>
          </div>
        </div>

        {/* Body: Skeleton Loading / Translation Meaning / Context / Suggestion / Error */}
        <div className="vq-ht-popup__body" aria-live="polite">
          {loading ? (
            <div className="vq-ht-skeleton" aria-label="Đang dịch…">
              <div className="vq-ht-skeleton__line is-lg" />
              <div className="vq-ht-skeleton__line is-md" />
              <div className="vq-ht-skeleton__line is-sm" />
            </div>
          ) : result?.ok ? (
            <>
              <div className="vq-ht-popup__meaning">{result.meaning}</div>

              {showAltMeanings ? (
                <div className="vq-ht-popup__alts">
                  {result.altMeanings.join(" · ")}
                </div>
              ) : null}

              {showContextBlock ? (
                <div className="vq-ht-popup__context">
                  <span className="vq-ht-popup__context-label">Ngữ cảnh</span>
                  <p>{result.contextMeaning}</p>
                </div>
              ) : null}

              {showSuggestion ? (
                <button
                  type="button"
                  className="vq-ht-suggestion"
                  onClick={() => onPickSuggestion?.(result.suggestedPhrase.text)}
                >
                  <span className="vq-ht-suggestion__kicker">Gợi ý cụm đầy đủ</span>
                  <span className="vq-ht-suggestion__term" lang="en">
                    {result.suggestedPhrase.text}
                  </span>
                  {result.suggestedPhrase.meaning ? (
                    <span className="vq-ht-suggestion__meaning">
                      {result.suggestedPhrase.meaning}
                    </span>
                  ) : null}
                </button>
              ) : null}

              {result.sourceLabel ? (
                <div className="vq-ht-popup__source">
                  <span>{result.sourceLabel}</span>
                  {isSpeaking ? <span className="vq-ht-popup__speaking-pill">Đang phát âm…</span> : null}
                </div>
              ) : null}
            </>
          ) : result ? (
            <div className="vq-ht-error" role="alert">
              <p>{result.message || "Không thể dịch nội dung này lúc này."}</p>
              <button
                type="button"
                className="vq-btn vq-btn--sm vq-btn--soft"
                onClick={handleRetry}
              >
                <IconRefresh size={14} />
                <span>Thử lại</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Action Footer: Copy + Save to Personal Deck */}
        <div className="vq-ht-popup__foot">
          <button
            type="button"
            className={`vq-ht-action-btn ${copied ? "is-confirmed" : ""}`}
            onClick={handleCopy}
          >
            {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
            <span>{copied ? "Đã sao chép" : "Sao chép"}</span>
          </button>

          <button
            type="button"
            className={`vq-ht-action-btn vq-ht-action-btn--save ${isSaved ? "is-saved" : ""} ${
              saveFlash ? "is-pop" : ""
            }`}
            disabled={!isSaved && (loading || !result?.ok || !result?.meaning)}
            aria-pressed={isSaved}
            onClick={handleToggleSave}
          >
            <IconBookmark filled={isSaved} size={15} />
            <span>{isSaved ? "Đã lưu" : "Lưu vào Bộ từ riêng"}</span>
          </button>
        </div>
      </div>
    </>
  );

  return createPortal(popupContent, document.body);
}
