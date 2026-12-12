import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApp } from "../../context/AppContext.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import {
  useHighlightContext,
  useHighlightTranslate,
} from "../../context/HighlightTranslateContext.jsx";
import { IconCheck, IconSpeaker } from "../../components/Icons.jsx";
import {
  STORAGE_KEYS,
  loadResumeActivity,
  loadWritingDrafts,
  readJson,
  readRaw,
  saveResumeActivity,
  saveWritingDrafts,
  writeJson,
  writeRaw,
} from "../../lib/storage.js";
import { SPEECH_RATES, formatRateLabel } from "../../lib/speech.js";
import {
  applyBackspace,
  applySingleCharHint,
  applyTypedChar,
  buildParsedEssay,
  cleanLookupKey,
  computeEssayMetrics,
  getMaskedWordDisplay,
  isWordCompletedCorrectly,
  lookupLocalMeaning,
  resetSentenceInSession,
  sanitizeWordMeaning,
  serializeEssayProgress,
  translateTextGtx,
} from "../../lib/essay-engine.js";
import { EssayLibraryModal } from "./EssayLibraryModal.jsx";
import { EssayCompletionModal } from "./EssayCompletionModal.jsx";
import { SelectionAudioBar } from "./SelectionAudioBar.jsx";

// Memoized word chip so typing a character only re-renders the active/completed chip, not the whole list
const EssayWordChip = memo(function EssayWordChip({
  cleanText,
  label,
  meaning,
  isActive,
  isDone,
  onPick,
}) {
  return (
    <button
      type="button"
      className={`vq-word-chip ${isActive ? "is-active" : isDone ? "is-done" : ""}`}
      onClick={() => onPick(cleanText)}
    >
      <span className="vq-word-chip__en" lang="en">
        {label}
      </span>
      <span className="vq-word-chip__vn">{meaning}</span>
    </button>
  );
});

export function EssayStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    essays,
    saveEssays,
    wordDictCache,
    mergeWordDictCache,
    audioModalOpen,
    setAudioModalOpen,
    syncModalOpen,
    storageRevision,
    showToast,
  } = useApp();
  const { prefs: audioPrefs, badgeLabel, isSpeakingSentence, updatePrefs, speakText, stopSpeech } =
    useAudio();
  const { htPrefs, selection: globalSelection, shouldSuppressClick } = useHighlightTranslate();

  const queryEssayId = searchParams.get("essayId") || "";
  const queryUnitId = searchParams.get("unit") || "";
  const queryOpenDraft = searchParams.get("draft") === "1";
  const isReviewMode = searchParams.get("mode") === "review";

  const [mode, setMode] = useState("mask"); // "ghost" | "first" | "mask"
  const [errMode, setErrMode] = useState("stop"); // "stop" | "free"
  const [view, setView] = useState("sentence"); // "sentence" | "full"

  const [libraryOpen, setLibraryOpen] = useState(() => queryOpenDraft);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [completedExplicitMap, setCompletedExplicitMap] = useState(() => {
    const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
    const map = {};
    for (const [id, rec] of Object.entries(all || {})) {
      if (rec?.completedExplicitly) map[id] = true;
    }
    return map;
  });
  const [shakeIdx, setShakeIdx] = useState(-1);
  const [selectionInfo, setSelectionInfo] = useState(null);

  const arenaRef = useRef(null);
  const displayRef = useRef(null);
  const mobileInputRef = useRef(null);
  const activeCharRef = useRef(null);
  const isComposingRef = useRef(false);
  const inFlightLookupRef = useRef(new Set());
  const progressTimerRef = useRef(null);
  const pendingPersistRef = useRef(null);
  const shakeTimerRef = useRef(null);

  const loadEssaySession = useCallback(
    (essayObj, restoreProgress = true) => {
      if (!essayObj) return null;
      const allProg = restoreProgress ? readJson(STORAGE_KEYS.ESSAY_PROGRESS, {}) : {};
      const saved = restoreProgress ? allProg?.[essayObj.id] : null;
      return buildParsedEssay(essayObj, wordDictCache, saved);
    },
    [wordDictCache]
  );

  const [session, setSession] = useState(() => {
    if (!essays.length) return null;
    if (queryEssayId) {
      const requested = essays.find((e) => e.id === queryEssayId);
      if (requested) return loadEssaySession(requested, !isReviewMode);
    }
    const lastId = readRaw(STORAGE_KEYS.LAST_ESSAY);
    const initial = essays.find((e) => e.id === lastId) || essays[0];
    return loadEssaySession(initial, true);
  });

  // React to URL query parameters (?essayId=..., ?draft=1, ?unit=...)
  useEffect(() => {
    if (queryOpenDraft) {
      setLibraryOpen(true);
    }
    if (queryEssayId && essays.length) {
      const requested = essays.find((e) => e.id === queryEssayId);
      if (requested && requested.id !== session?.essayId) {
        setSession(loadEssaySession(requested, !isReviewMode));
        setCompletionOpen(false);
      }
    }
  }, [queryOpenDraft, queryEssayId, isReviewMode, essays, loadEssaySession]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep session synchronized if essays are updated from Sync/other tab
  useEffect(() => {
    if (!essays.length) {
      setSession(null);
      return;
    }
    setSession((prev) => {
      if (prev && essays.some((e) => e.id === prev.essayId)) return prev;
      const lastId = readRaw(STORAGE_KEYS.LAST_ESSAY);
      const target = essays.find((e) => e.id === lastId) || essays[0];
      return loadEssaySession(target, true);
    });
  }, [essays, loadEssaySession]);

  // Persist last essay id
  useEffect(() => {
    writeRaw(STORAGE_KEYS.LAST_ESSAY, session?.essayId || null);
  }, [session?.essayId]);

  // Re-sync explicit completion flags after Backup/Sync import in same tab
  useEffect(() => {
    if (storageRevision === 0) return;
    const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
    const map = {};
    for (const [id, rec] of Object.entries(all || {})) {
      if (rec?.completedExplicitly) map[id] = true;
    }
    setCompletedExplicitMap(map);
  }, [storageRevision]);

  // Debounced progress persistence to vocaquill_essay_progress
  // Flushes synchronously on unmount/pagehide so navigating away right after typing NEVER drops keystrokes!
  const persistProgress = useCallback(
    (sess, immediate = false, markCompleted = false) => {
      clearTimeout(progressTimerRef.current);
      pendingPersistRef.current = null;
      if (!sess?.essayId || !sess.sentences?.length) return;
      const doSave = () => {
        pendingPersistRef.current = null;
        const now = Date.now();
        const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
        const prevRec = all?.[sess.essayId] || {};
        const isNowDone = Boolean(markCompleted || prevRec.completedExplicitly);

        if (isReviewMode) {
          if (markCompleted) {
            all[sess.essayId] = {
              ...prevRec,
              completedExplicitly: true,
              updatedAt: now,
            };
            writeJson(STORAGE_KEYS.ESSAY_PROGRESS, all);
          }
          return;
        }

        all[sess.essayId] = {
          ...serializeEssayProgress(sess),
          completedExplicitly: isNowDone,
          updatedAt: now,
        };
        writeJson(STORAGE_KEYS.ESSAY_PROGRESS, all);

        if (isNowDone) {
          setCompletedExplicitMap((prev) => ({ ...prev, [sess.essayId]: true }));
          const curResume = loadResumeActivity();
          if (curResume?.skill === "writing" && curResume.essayId === sess.essayId) {
            saveResumeActivity(null);
          }
        } else {
          const anyTyped = sess.sentences.some(
            (s) => s.isCompleted || (Number(s.typedCharIndex) || 0) > 0
          );
          if (anyTyped) {
            const targetEssay = essays.find((e) => e.id === sess.essayId);
            saveResumeActivity({
              skill: "writing",
              isDraftOnly: false,
              essayId: sess.essayId,
              unitId: targetEssay?.unitId || "",
              updatedAt: now,
            });
          }
        }
      };
      if (immediate) {
        doSave();
      } else {
        pendingPersistRef.current = doSave;
        progressTimerRef.current = setTimeout(doSave, 220);
      }
    },
    [isReviewMode, essays]
  );

  useEffect(() => {
    const flushNow = () => {
      clearTimeout(progressTimerRef.current);
      if (typeof pendingPersistRef.current === "function") {
        pendingPersistRef.current();
      }
    };
    window.addEventListener("pagehide", flushNow);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      flushNow();
      clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const currentSentence = session?.sentences?.[session.currentSentenceIndex] || null;
  const activeWord = currentSentence?.words?.[currentSentence.typedWordIndex] || null;

  const activeEssayObj = useMemo(
    () => (session?.essayId ? essays.find((e) => e.id === session.essayId) || null : null),
    [essays, session?.essayId]
  );
  const essaySentences = useMemo(
    () => (session?.sentences || []).map((s) => s.text),
    [session?.sentences]
  );

  useHighlightContext({
    unitId: activeEssayObj?.unitId || "",
    readingTitle: session?.title || "Gõ essay",
    sentences: essaySentences,
    resetKey: `${session?.essayId || ""}:${session?.currentSentenceIndex ?? 0}`,
  });

  // Background lookup for unknown English words in current sentence
  useEffect(() => {
    if (!currentSentence) return;
    const unknown = [];
    const seen = new Set();
    for (const w of currentSentence.words) {
      if (!w.isWord || lookupLocalMeaning(w.text, wordDictCache)) continue;
      const key = cleanLookupKey(w.text);
      if (!key || !/[a-z]/.test(key) || seen.has(key) || inFlightLookupRef.current.has(key)) continue;
      seen.add(key);
      unknown.push(key);
    }
    if (!unknown.length) return;
    unknown.forEach((k) => inFlightLookupRef.current.add(k));

    translateTextGtx(unknown.join("\n"))
      .then((translated) => {
        if (!translated) return;
        const lines = translated.replace(/\r/g, "").trim().split("\n").map((l) => l.trim());
        if (lines.length !== unknown.length) return;
        const patch = {};
        unknown.forEach((key, idx) => {
          const safe = sanitizeWordMeaning(lines[idx], key);
          if (safe) patch[key] = safe;
        });
        if (Object.keys(patch).length) mergeWordDictCache(patch);
      })
      .finally(() => {
        unknown.forEach((k) => inFlightLookupRef.current.delete(k));
      });
  }, [currentSentence, wordDictCache, mergeWordDictCache]);

  // Mobile virtual keyboard viewport adaptation so typing line is NEVER obscured
  useEffect(() => {
    const syncVv = () => {
      const vv = window.visualViewport;
      if (vv) {
        const kbOpen = vv.height < window.innerHeight * 0.82 && window.innerWidth <= 920;
        document.documentElement.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
        document.documentElement.dataset.kbOpen = kbOpen ? "true" : "false";
        if (kbOpen && activeCharRef.current) {
          activeCharRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
    };
    window.addEventListener("resize", syncVv, { passive: true });
    window.visualViewport?.addEventListener("resize", syncVv, { passive: true });
    syncVv();
    return () => {
      window.removeEventListener("resize", syncVv);
      window.visualViewport?.removeEventListener("resize", syncVv);
      delete document.documentElement.dataset.kbOpen;
    };
  }, []);

  // Scroll active character gently into view inside arena
  useEffect(() => {
    if (activeCharRef.current) {
      activeCharRef.current.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [session?.currentSentenceIndex, currentSentence?.typedCharIndex]);

  const focusTypingArena = useCallback(() => {
    if (libraryOpen || completionOpen || audioModalOpen || syncModalOpen || !session) return;
    const isCoarse =
      window.matchMedia("(pointer: coarse)").matches ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 920);
    if (isCoarse && mobileInputRef.current) {
      mobileInputRef.current.focus({ preventScroll: true });
    } else {
      arenaRef.current?.focus({ preventScroll: true });
    }
  }, [libraryOpen, completionOpen, audioModalOpen, syncModalOpen, session]);

  const triggerShake = useCallback((idx) => {
    clearTimeout(shakeTimerRef.current);
    setShakeIdx(idx);
    shakeTimerRef.current = setTimeout(() => setShakeIdx(-1), 200);
  }, []);

  const handleSpeakChipWord = useCallback(
    (wordText) => {
      speakText(wordText);
      focusTypingArena();
    },
    [speakText, focusTypingArena]
  );

  const processSingleChar = useCallback(
    (ch) => {
      setSession((prev) => {
        if (!prev) return prev;
        const res = applyTypedChar(prev, ch, { mode, errMode, now: Date.now() });
        if (res.event === "already_completed") {
          showToast("Câu này đã gõ xong — nhấn Làm lại (Esc) hoặc › để sang câu tiếp.");
          return prev;
        }
        if (res.event === "wrong_stop" && typeof res.shakeIndex === "number") {
          triggerShake(res.shakeIndex);
        }
        if (res.event === "sentence_done") {
          persistProgress(res.session, true);
          if (audioPrefs.autoSpeakDone && res.finishedSentenceText) {
            speakText(res.finishedSentenceText);
          }
          if (res.wrappedToSentence) {
            showToast(`Chuyển sang câu ${res.wrappedToSentence} chưa hoàn thành.`);
          }
        } else if (res.event === "essay_done") {
          persistProgress(res.session, true, true);
          if (audioPrefs.autoSpeakDone && res.finishedSentenceText) {
            speakText(res.finishedSentenceText);
          }
          setCompletionOpen(true);
        } else if (res.event !== "noop" && res.event !== "space_ignored") {
          persistProgress(res.session, false);
        }
        return res.session;
      });
    },
    [mode, errMode, audioPrefs.autoSpeakDone, persistProgress, speakText, showToast, triggerShake]
  );

  const handleHint = useCallback(() => {
    setSession((prev) => {
      if (!prev) return prev;
      const res = applySingleCharHint(prev, mode, false);
      if (res.reason) showToast(res.reason);
      if (res.shake) {
        const curSent = prev.sentences[prev.currentSentenceIndex];
        if (curSent) triggerShake(curSent.typedCharIndex);
      }
      return res.session;
    });
    focusTypingArena();
  }, [mode, showToast, triggerShake, focusTypingArena]);

  const handleChangeSentence = useCallback(
    (offset) => {
      setSession((prev) => {
        if (!prev) return prev;
        const nextIdx = prev.currentSentenceIndex + offset;
        if (nextIdx < 0 || nextIdx >= prev.sentences.length) return prev;
        stopSpeech();
        const next = { ...prev, currentSentenceIndex: nextIdx, consecutiveErrors: 0 };
        persistProgress(next, true);
        return next;
      });
      setSelectionInfo(null);
    },
    [persistProgress, stopSpeech]
  );

  const handleResetSentence = useCallback(() => {
    stopSpeech();
    setSession((prev) => {
      if (!prev) return prev;
      const next = resetSentenceInSession(prev);
      persistProgress(next, true);
      return next;
    });
  }, [persistProgress, stopSpeech]);

  const handleToggleSpeakSentence = useCallback(() => {
    if (isSpeakingSentence) {
      stopSpeech();
      return;
    }
    if (currentSentence?.text) {
      speakText(currentSentence.text, { isSentenceButton: true });
    }
  }, [isSpeakingSentence, stopSpeech, currentSentence, speakText]);

  // Scoped Keyboard Handler (respects IME composition!)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (libraryOpen || completionOpen || audioModalOpen || syncModalOpen) return;
      if (e.isComposing || e.keyCode === 229 || isComposingRef.current) return;

      if (e.key === "Escape" && (selectionInfo || globalSelection)) {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        setSelectionInfo(null);
        return;
      }

      const active = document.activeElement;
      const arenaFocused =
        active === arenaRef.current ||
        active === mobileInputRef.current ||
        (active && arenaRef.current?.contains(active));
      if (!arenaFocused || !session) return;

      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && displayRef.current?.contains(sel.anchorNode)) return;

      if (e.key === "Tab") {
        e.preventDefault();
        handleHint();
        return;
      }
      if (e.code === "KeyS" && (e.ctrlKey || e.altKey)) {
        e.preventDefault();
        handleToggleSpeakSentence();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        handleResetSentence();
        return;
      }
      if (e.key === "Enter" && currentSentence?.isCompleted) {
        if (session.currentSentenceIndex + 1 < session.sentences.length) {
          e.preventDefault();
          handleChangeSentence(1);
        }
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleChangeSentence(-1);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        handleChangeSentence(1);
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        setSession((prev) => {
          const next = applyBackspace(prev, errMode);
          persistProgress(next, false);
          return next;
        });
        return;
      }

      if (
        e.target !== mobileInputRef.current &&
        e.key.length === 1 &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        processSingleChar(e.key);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    libraryOpen,
    completionOpen,
    audioModalOpen,
    syncModalOpen,
    selectionInfo,
    globalSelection,
    session,
    currentSentence,
    errMode,
    handleHint,
    handleToggleSpeakSentence,
    handleResetSentence,
    handleChangeSentence,
    persistProgress,
    processSingleChar,
  ]);

  // Selection-to-speech detection inside typing display
  const syncSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed || !displayRef.current || !session) {
      setSelectionInfo(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (
      !displayRef.current.contains(range.startContainer) ||
      !displayRef.current.contains(range.endContainer)
    ) {
      setSelectionInfo(null);
      return;
    }
    const spans = Array.from(displayRef.current.querySelectorAll("[data-sel-char]")).filter((sp) =>
      range.intersectsNode(sp)
    );
    if (!spans.length) {
      setSelectionInfo(null);
      return;
    }

    let hasHiddenChar = false;
    const bySent = new Map();
    spans.forEach((sp) => {
      const sIdx = Number(sp.dataset.sentIdx);
      const off = Number(sp.dataset.srcOff);
      if (sp.dataset.hidden === "1") hasHiddenChar = true;
      if (!bySent.has(sIdx)) bySent.set(sIdx, { min: off, max: off });
      else {
        const b = bySent.get(sIdx);
        if (off < b.min) b.min = off;
        if (off > b.max) b.max = off;
      }
    });

    const parts = [];
    Array.from(bySent.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([sIdx, { min, max }]) => {
        const sent = session.sentences[sIdx];
        if (sent) parts.push(sent.text.slice(min, max + 1));
      });
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    if (!text) {
      setSelectionInfo(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    setSelectionInfo({ text, hasHiddenChar, rect });
  }, [session]);

  useEffect(() => {
    const onSelChange = () => requestAnimationFrame(syncSelection);
    document.addEventListener("selectionchange", onSelChange);
    return () => document.removeEventListener("selectionchange", onSelChange);
  }, [syncSelection]);

  // Essay CRUD handlers
  const handleSaveEssay = ({ editingId, title, en, vn, unitId = "" }) => {
    const now = Date.now();
    const nextList = essays.slice();
    let target;
    if (editingId) {
      const idx = nextList.findIndex((x) => x.id === editingId);
      if (idx >= 0) {
        target = { ...nextList[idx], title, en, vn, unitId, updatedAt: now };
        nextList[idx] = target;
      }
    }
    if (!target) {
      target = { id: `essay-${now}`, title, en, vn, unitId, updatedAt: now };
      nextList.unshift(target);
    }
    saveEssays(nextList);

    // Clear the unsaved draft for this unit/general slot
    const draftKey = unitId || "general";
    const drafts = loadWritingDrafts();
    if (drafts[draftKey]) {
      delete drafts[draftKey];
      saveWritingDrafts(drafts);
    }
    const curResume = loadResumeActivity();
    if (curResume?.skill === "writing" && curResume.isDraftOnly && (curResume.unitId || "") === unitId) {
      saveResumeActivity(null);
    }

    // Clear stale progress on edit
    if (editingId) {
      const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
      delete all[target.id];
      writeJson(STORAGE_KEYS.ESSAY_PROGRESS, all);
      setCompletedExplicitMap((prev) => {
        const copy = { ...prev };
        delete copy[target.id];
        return copy;
      });
    }
    setSession(loadEssaySession(target, false));
    setCompletionOpen(false);
    if (queryOpenDraft) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("draft");
      setSearchParams(nextParams, { replace: true });
    }
    showToast(editingId ? `Đã cập nhật "${target.title}".` : `Đã lưu "${target.title}".`);
  };

  const handleMarkEssayComplete = () => {
    if (!session) return;
    persistProgress(session, true, true);
    setCompletedExplicitMap((prev) => ({ ...prev, [session.essayId]: true }));
    showToast(`Đã đánh dấu hoàn tất bài viết "${session.title}".`);
  };

  const handleDeleteEssay = (essay) => {
    const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
    delete all[essay.id];
    writeJson(STORAGE_KEYS.ESSAY_PROGRESS, all);

    const nextList = essays.filter((x) => x.id !== essay.id);
    saveEssays(nextList);
    if (session?.essayId === essay.id) {
      setSession(nextList.length ? loadEssaySession(nextList[0], true) : null);
    }
    showToast(`Đã xóa bài "${essay.title}".`);
  };

  const handleClearAllEssays = () => {
    writeJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
    saveEssays([]);
    setSession(null);
    showToast("Đã xóa toàn bộ bài essay đã lưu.");
  };

  const handleRestartEssay = () => {
    if (!session) return;
    const all = readJson(STORAGE_KEYS.ESSAY_PROGRESS, {});
    delete all[session.essayId];
    writeJson(STORAGE_KEYS.ESSAY_PROGRESS, all);
    const essayObj = essays.find((e) => e.id === session.essayId);
    if (essayObj) {
      setSession(loadEssaySession(essayObj, false));
    }
    setCompletionOpen(false);
    focusTypingArena();
  };

  const metrics = useMemo(() => computeEssayMetrics(session), [session]);

  const sentencesToRender = useMemo(() => {
    if (!session) return [];
    return view === "sentence"
      ? [session.sentences[session.currentSentenceIndex]].filter(Boolean)
      : session.sentences;
  }, [session, view]);

  return (
    <div className="vq-essay-shell vq-view-enter">
      {isReviewMode ? (
        <div
          className="vq-alert vq-alert--warn"
          role="status"
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <span>
            <strong>Lượt ôn lại bài viết</strong> — luyện gõ lại từ đầu mà không ảnh hưởng trạng
            thái hoàn thành hay vị trí Học tiếp chính.
          </span>
          <Link to="/progress" className="vq-btn vq-btn--sm">
            ← Về Tiến độ
          </Link>
        </div>
      ) : null}

      {/* Compact Control Ribbon */}
      <div className="vq-essay-header">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", flex: "1 1 auto" }}>
          <button
            type="button"
            className="vq-btn vq-btn--primary"
            onClick={() => setLibraryOpen(true)}
          >
            {session ? session.title : "Nhập bài essay"}
          </button>

          <div className="vq-essay-metrics" aria-label="Chỉ số luyện gõ">
            <span className="vq-essay-metrics__item">
              WPM <strong>{metrics.wpm}</strong>
            </span>
            <span className="vq-essay-metrics__item">
              Đúng <strong>{metrics.accuracy}%</strong>
            </span>
            <span className="vq-essay-metrics__item">
              Gợi ý <strong>{metrics.hints}</strong>
            </span>
          </div>
        </div>

        <div className="vq-essay-header__controls">
          <div className="vq-seg" role="group" aria-label="Chế độ hiển thị chữ">
            {[
              ["ghost", "Chữ mờ"],
              ["first", "Đầu từ"],
              ["mask", "Ẩn hết"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={mode === val ? "is-active" : ""}
                aria-pressed={mode === val}
                onClick={() => {
                  setMode(val);
                  focusTypingArena();
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="vq-seg" role="group" aria-label="Chế độ kiểm lỗi">
            {[
              ["stop", "Khóa sai"],
              ["free", "Tự do"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={errMode === val ? "is-active" : ""}
                aria-pressed={errMode === val}
                onClick={() => {
                  setErrMode(val);
                  focusTypingArena();
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="vq-seg" role="group" aria-label="Bố cục hiển thị bài">
            {[
              ["sentence", "Từng câu"],
              ["full", "Cả bài"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={view === val ? "is-active" : ""}
                aria-pressed={view === val}
                onClick={() => {
                  setView(val);
                  focusTypingArena();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress Hairline */}
      <div className="vq-progress" aria-hidden="true">
        <div
          className="vq-progress__fill"
          style={{ width: `${Math.round(metrics.overallRatio * 100)}%` }}
        />
      </div>

      {!session ? (
        <div className="vq-scope-card" style={{ alignItems: "flex-start" }}>
          <span className="vq-kicker">Gõ essay tiếng Anh</span>
          <h1>Chưa có bài essay nào</h1>
          <p style={{ color: "var(--vq-muted)", maxWidth: "56ch" }}>
            Dán bài viết tiếng Anh của bạn để tách câu tự động, dịch nghĩa tiếng Việt và luyện gõ
            thuộc từng ký tự.
          </p>
          <button
            type="button"
            className="vq-btn vq-btn--primary"
            onClick={() => setLibraryOpen(true)}
          >
            + Nhập bài essay của bạn
          </button>
        </div>
      ) : (
        <div className="vq-essay-workspace">
          {/* Primary Area: Model Sentence & Typing Arena */}
          <div className="vq-essay-pane">
            {/* Stepper & Audio Bar */}
            <div className="vq-essay-subbar">
              <div className={`vq-stepper ${currentSentence?.isCompleted ? "is-done" : ""}`}>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm vq-btn--icon"
                  aria-label="Câu trước"
                  disabled={session.currentSentenceIndex <= 0}
                  onClick={() => handleChangeSentence(-1)}
                >
                  ‹
                </button>
                <span>
                  Câu <strong>{session.currentSentenceIndex + 1}</strong>/
                  {session.sentences.length}
                </span>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm vq-btn--icon"
                  aria-label="Câu tiếp theo"
                  disabled={session.currentSentenceIndex >= session.sentences.length - 1}
                  onClick={() => handleChangeSentence(1)}
                >
                  ›
                </button>
                <span className={`vq-badge ${currentSentence?.isCompleted ? "vq-badge--ok" : ""}`}>
                  {currentSentence?.isCompleted ? "✓ Đã gõ" : `${metrics.sentencePct}%`}
                </span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm vq-essay-voice-dup"
                  onClick={() => setAudioModalOpen(true)}
                >
                  Giọng {badgeLabel.accentWithVoice}
                </button>
                <select
                  className="vq-select vq-select--compact"
                  aria-label="Tốc độ đọc tiếng Anh"
                  value={String(audioPrefs.rate)}
                  onChange={(e) => {
                    updatePrefs({ rate: parseFloat(e.target.value) });
                    focusTypingArena();
                  }}
                >
                  {SPEECH_RATES.map((r) => (
                    <option key={r} value={String(r)}>
                      {formatRateLabel(r)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  onClick={handleResetSentence}
                  title="Làm lại câu hiện tại (Esc)"
                >
                  Làm lại
                </button>
                {session && !completedExplicitMap[session.essayId] ? (
                  <button
                    type="button"
                    className="vq-btn vq-btn--sm vq-btn--soft"
                    onClick={handleMarkEssayComplete}
                  >
                    <IconCheck size={15} />
                    <span>Hoàn tất bài</span>
                  </button>
                ) : session ? (
                  <span className="vq-badge vq-badge--ok">✓ Đã hoàn tất</span>
                ) : null}
              </div>
            </div>

            {/* Large Typing Canvas */}
            <div
              ref={arenaRef}
              className="vq-typing-arena"
              tabIndex={0}
              role="region"
              aria-label="Vùng gõ bài essay tiếng Anh. Nhấp để gõ hoặc bôi đen chữ để nghe phát âm."
              onClick={(e) => {
                if (e.target.closest("button") || shouldSuppressClick()) return;
                if (!window.getSelection()?.toString().trim()) focusTypingArena();
              }}
            >
              {/* IME-safe hidden input for mobile virtual keyboard & Vietnamese IME */}
              <input
                ref={mobileInputRef}
                className="vq-mobile-ime-input"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                tabIndex={-1}
                aria-label="Ô nhập luyện gõ cho điện thoại và bộ gõ IME"
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  const committed = e.data || e.currentTarget.value || "";
                  e.currentTarget.value = "";
                  for (const ch of committed) {
                    processSingleChar(ch);
                  }
                }}
                onBeforeInput={(e) => {
                  if (e.nativeEvent?.inputType === "deleteContentBackward" && !isComposingRef.current) {
                    e.preventDefault();
                    setSession((prev) => {
                      const next = applyBackspace(prev, errMode);
                      persistProgress(next, false);
                      return next;
                    });
                  }
                }}
                onChange={(e) => {
                  if (isComposingRef.current) return;
                  const val = e.currentTarget.value;
                  if (val) {
                    e.currentTarget.value = "";
                    for (const ch of val) {
                      processSingleChar(ch);
                    }
                  }
                }}
              />

              <div ref={displayRef} className="vq-essay-text" lang="en">
                {sentencesToRender.map((sent) => {
                  const isCurrent = sent.index === session.currentSentenceIndex;
                  const blockCls = isCurrent
                    ? "vq-sent-block"
                    : sent.isCompleted
                      ? "vq-sent-block is-done-block"
                      : "vq-sent-block is-dim";

                  return (
                    <span key={sent.index} className={blockCls}>
                      {sent.words.map((wObj) => {
                        const isActiveW =
                          isCurrent && !sent.isCompleted && wObj.index === sent.typedWordIndex;

                        return (
                          <React.Fragment key={`${sent.index}-${wObj.index}`}>
                            <span className={`vq-word-wrap ${isActiveW ? "is-active-word" : ""}`}>
                              {wObj.text.split("").map((ch, cIdx) => {
                                const flatIdx = wObj.charStart + cIdx;
                                const flatItem = sent.flatChars[flatIdx];
                                const isTyped = sent.isCompleted || flatIdx < sent.typedCharIndex;
                                const wrongCh = wObj.wrongChars?.[cIdx];
                                const isCursor =
                                  isCurrent && !sent.isCompleted && flatIdx === sent.typedCharIndex;
                                const isHinted = isCursor && wObj.hintedCharIndex === cIdx;

                                let displayChar = ch;
                                let cls = "vq-char";
                                let isHiddenForSel = false;

                                if (isTyped) {
                                  if (wrongCh) {
                                    displayChar = wrongCh;
                                    cls += " vq-char--wrong";
                                  } else {
                                    displayChar = ch;
                                    cls += " vq-char--correct";
                                  }
                                } else if (isHinted) {
                                  displayChar = ch;
                                  cls += " vq-char--hinted";
                                } else if (!wObj.isWord) {
                                  displayChar = ch;
                                  cls += " vq-char--masked";
                                } else if (mode === "ghost") {
                                  displayChar = ch;
                                  cls += " vq-char--ghost";
                                } else if (mode === "first" && cIdx === 0) {
                                  displayChar = ch;
                                  cls += " vq-char--first";
                                } else {
                                  displayChar = "_";
                                  cls += " vq-char--masked";
                                  isHiddenForSel = true;
                                }

                                if (isCursor) cls += " vq-char--cursor";
                                if (isCurrent && flatIdx === shakeIdx) cls += " vq-char--shake";

                                return (
                                  <span
                                    key={flatIdx}
                                    ref={isCursor ? activeCharRef : undefined}
                                    className={cls}
                                    data-sel-char="1"
                                    data-sent-idx={sent.index}
                                    data-src-off={flatItem?.sourceOffset ?? 0}
                                    data-hidden={isHiddenForSel ? "1" : "0"}
                                  >
                                    {displayChar}
                                  </span>
                                );
                              })}
                            </span>{" "}
                          </React.Fragment>
                        );
                      })}
                    </span>
                  );
                })}
              </div>

              {view === "sentence" && currentSentence?.isCompleted ? (
                <div className="vq-alert vq-alert--ok" style={{ marginTop: 18, justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                    <IconCheck /> Đã gõ xong câu này
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="vq-btn vq-btn--sm" onClick={handleResetSentence}>
                      Gõ lại câu
                    </button>
                    {session.currentSentenceIndex + 1 < session.sentences.length ? (
                      <button
                        type="button"
                        className="vq-btn vq-btn--sm vq-btn--primary"
                        onClick={() => handleChangeSentence(1)}
                      >
                        Câu tiếp theo ›
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Inline Quick Action Dock right next to typing area ("Nghe câu" & "Gợi ý") */}
            <div className="vq-arena-dock">
              <div className="vq-arena-dock__group">
                <button
                  type="button"
                  className={`vq-btn ${isSpeakingSentence ? "is-active" : ""}`}
                  onClick={() => {
                    handleToggleSpeakSentence();
                    focusTypingArena();
                  }}
                >
                  <IconSpeaker size={17} />
                  <span>{isSpeakingSentence ? "Dừng đọc" : "Nghe câu"}</span>
                  <kbd>Ctrl+S</kbd>
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--soft"
                  disabled={Boolean(currentSentence?.isCompleted)}
                  onClick={handleHint}
                >
                  <span>Gợi ý 1 chữ</span>
                  <kbd>Tab</kbd>
                </button>
              </div>
              <span style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
                Bôi đen chữ tiếng Anh để dịch nghĩa và nghe phát âm
              </span>
            </div>

            {/* Word-by-word Breakdown Chips (clickable to speak, leak-free) */}
            {currentSentence ? (
              <div className="vq-chips-bar">
                <div className="vq-chips-bar__head">
                  <strong>Từ vựng trong câu</strong>
                  <span>Chạm vào thẻ từ để nghe phát âm</span>
                </div>
                <div className="vq-chips-bar__list">
                  {currentSentence.words
                    .filter((w) => w.isWord)
                    .map((w) => {
                      const isDone = isWordCompletedCorrectly(currentSentence, w.index);
                      const isActive =
                        !currentSentence.isCompleted && w.index === currentSentence.typedWordIndex;
                      const label = isDone
                        ? `✓ ${w.cleanText}`
                        : mode === "ghost"
                          ? w.cleanText
                          : isActive
                            ? getMaskedWordDisplay(currentSentence, w.index, mode)
                            : mode === "first"
                              ? `${w.cleanText[0]}…`
                              : "•••";
                      const meaning = lookupLocalMeaning(w.text, wordDictCache) || w.meaning;

                      return (
                        <EssayWordChip
                          key={w.index}
                          cleanText={w.cleanText}
                          label={label}
                          meaning={meaning}
                          isActive={isActive}
                          isDone={isDone}
                          onPick={handleSpeakChipWord}
                        />
                      );
                    })}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right Column: Vietnamese Translation + Active Word Inspector */}
          <aside className="vq-essay-side" aria-label="Bản dịch và từ đang gõ">
            <div className="vq-vn-card">
              <div className="vq-vn-card__head">
                <span>Bản dịch câu hiện tại</span>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  style={{ background: "rgb(255 255 255 / 0.12)", color: "#fff", borderColor: "transparent" }}
                  onClick={() => {
                    if (currentSentence?.translation) speakText(currentSentence.translation, "vi-VN");
                    focusTypingArena();
                  }}
                >
                  Nghe TV
                </button>
              </div>
              <p>{currentSentence?.translation || ""}</p>
            </div>

            <div className="vq-inspector-card">
              <div className="vq-inspector-card__row">
                <span>Từ đang gõ</span>
                <span className="vq-badge">
                  {currentSentence?.isCompleted
                    ? "Đã xong câu"
                    : `${activeWord?.cleanText?.length || activeWord?.text?.length || 0} ký tự`}
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span className="vq-inspector-card__word" lang="en">
                  {currentSentence?.isCompleted
                    ? "✓ Hoàn thành"
                    : activeWord
                      ? getMaskedWordDisplay(currentSentence, activeWord.index, mode)
                      : "—"}
                </span>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  onClick={() => {
                    if (currentSentence?.isCompleted) speakText(currentSentence.text);
                    else if (activeWord) speakText(activeWord.text);
                    focusTypingArena();
                  }}
                >
                  <IconSpeaker size={15} />
                  <span>Nghe từ</span>
                </button>
              </div>

              <div>
                <div style={{ fontSize: 12.5, color: "var(--vq-muted)", marginBottom: 3 }}>
                  Nghĩa ngữ cảnh
                </div>
                <div className="vq-inspector-card__meaning">
                  {currentSentence?.isCompleted
                    ? "Nhấn › hoặc Enter để chuyển sang câu tiếp theo."
                    : activeWord?.isWord
                      ? lookupLocalMeaning(activeWord.text, wordDictCache) || activeWord.meaning
                      : "Tự động bỏ qua dấu câu"}
                </div>
              </div>

              <button
                type="button"
                className="vq-btn"
                disabled={Boolean(currentSentence?.isCompleted)}
                onClick={handleHint}
              >
                Gợi ý 1 ký tự
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Selection Audio Bar (used for masked "_" letters or when Highlight-to-Translate is disabled) */}
      <SelectionAudioBar
        selectionInfo={selectionInfo && (selectionInfo.hasHiddenChar || !htPrefs.enabled) ? selectionInfo : null}
        onClose={() => {
          window.getSelection()?.removeAllRanges();
          setSelectionInfo(null);
        }}
      />

      {/* Modals */}
      <EssayLibraryModal
        open={libraryOpen}
        initialUnitId={queryUnitId}
        onClose={() => {
          setLibraryOpen(false);
          if (queryOpenDraft) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete("draft");
            setSearchParams(nextParams, { replace: true });
          }
          requestAnimationFrame(focusTypingArena);
        }}
        currentEssayId={session?.essayId || null}
        onSelectEssay={(essay) => {
          setSession(loadEssaySession(essay, true));
          setCompletionOpen(false);
        }}
        onSaveEssay={handleSaveEssay}
        onDeleteEssay={handleDeleteEssay}
        onClearAllEssays={handleClearAllEssays}
      />

      <EssayCompletionModal
        open={completionOpen}
        onClose={() => setCompletionOpen(false)}
        metrics={metrics}
        weakWords={session?.weakWords || []}
        wordDictCache={wordDictCache}
        onRestart={handleRestartEssay}
      />
    </div>
  );
}
