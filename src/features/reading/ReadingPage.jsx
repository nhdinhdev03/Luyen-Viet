import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_UNITS } from "../../data/summit-ent503.js";
import { READING_PASSAGES, getReadingByUnit } from "../../data/reading-ent503.js";
import {
  getUnitCompletionStats,
  gradeReadingExercise,
  segmentSentenceWithPhrases,
} from "../../lib/comprehension-engine.js";
import {
  STORAGE_KEYS,
  loadComprehensionProgress,
  loadResumeActivity,
  saveComprehensionProgress,
  saveResumeActivity,
} from "../../lib/storage.js";
import { useApp } from "../../context/AppContext.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import {
  IconCheck,
  IconCross,
  IconHighlighter,
  IconSliders,
  IconSpeaker,
  IconStop,
} from "../../components/Icons.jsx";
import { HighlightTranslatePopup } from "../../components/HighlightTranslatePopup.jsx";
import { useTextSelection } from "../../hooks/useTextSelection.js";
import { loadHighlightPrefs, saveHighlightPrefs } from "../../lib/highlight-prefs.js";

export default function ReadingPage() {
  const { unitId: paramUnitId, exerciseId: paramExerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    storageRevision,
    ent503Units,
    personalDecks,
    savePersonalDecks,
    wordDictCache,
    mergeWordDictCache,
    showToast,
  } = useApp();
  const { speakText, speakSequence, sequenceState, stopSpeech } = useAudio();
  const submittedRef = useRef(false);
  const evidenceClickTimerRef = useRef(null);
  const passageBodyRef = useRef(null);
  const translatePopupRef = useRef(null);

  const [htPrefs, setHtPrefs] = useState(() => loadHighlightPrefs());
  const [htSettingsOpen, setHtSettingsOpen] = useState(false);

  const updateHtPrefs = useCallback((patch) => {
    setHtPrefs((prev) => saveHighlightPrefs({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    if (storageRevision > 0) {
      setHtPrefs(loadHighlightPrefs());
    }
  }, [storageRevision]);

  const isReviewMode = searchParams.get("mode") === "review";
  const focusWrong = searchParams.get("focus") === "wrong";

  const [progress, setProgress] = useState(() =>
    loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS)
  );

  // Resolve current unit and exercise cleanly from URL or defaults
  const activeUnit = useMemo(() => {
    const found = ENT503_UNITS.find((u) => u.id === paramUnitId);
    return found || ENT503_UNITS[0];
  }, [paramUnitId]);

  const unitPassages = useMemo(() => getReadingByUnit(activeUnit.id), [activeUnit.id]);

  const activeExercise = useMemo(() => {
    if (paramExerciseId) {
      const exact = unitPassages.find((p) => p.id === paramExerciseId);
      if (exact) return exact;
    }
    return unitPassages[0] || READING_PASSAGES[0];
  }, [unitPassages, paramExerciseId]);

  const activeIndexInUnit = useMemo(
    () => Math.max(0, unitPassages.findIndex((p) => p.id === activeExercise?.id)),
    [unitPassages, activeExercise]
  );

  // Per-exercise interactive state
  const [selectedMainIdea, setSelectedMainIdea] = useState(null);
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  const [result, setResult] = useState(null);
  const [activePhrase, setActivePhrase] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);

  // Reusable Highlight-to-Translate selection tracking scoped to passage body
  const { selection, clearSelection, shouldSuppressClick, overrideSelectionText } =
    useTextSelection({
      containerRef: passageBodyRef,
      popupRef: translatePopupRef,
      enabled: htPrefs.enabled,
      resetKey: `${activeUnit.id}:${activeExercise?.id || ""}`,
      sentences: activeExercise?.sentences || null,
    });

  // Never display inline phrase panel and highlight popup simultaneously
  useEffect(() => {
    if (selection) {
      clearTimeout(evidenceClickTimerRef.current);
      setActivePhrase(null);
    }
  }, [selection]);

  useEffect(() => {
    return () => clearTimeout(evidenceClickTimerRef.current);
  }, []);

  // Hydrate saved draft for main mode (or start clean in review mode without touching main drafts!)
  useEffect(() => {
    stopSpeech();
    submittedRef.current = false;
    setResult(null);
    setActivePhrase(null);
    setShowTranslation(false);
    if (!isReviewMode && activeExercise?.id) {
      const latest = loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS);
      setProgress(latest);
      const draft = latest?.[activeExercise.id]?.draft;
      if (draft) {
        setSelectedMainIdea(draft.selectedMainIdea ?? null);
        setSelectedEvidence(draft.selectedEvidence ?? null);
        return;
      }
    } else if (storageRevision > 0) {
      setProgress(loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS));
    }
    setSelectedMainIdea(null);
    setSelectedEvidence(null);
  }, [activeExercise?.id, isReviewMode, storageRevision, stopSpeech]);

  const persistReadingDraft = useCallback(
    (nextMainIdea, nextEvidence, currentStep) => {
      if (isReviewMode || !activeExercise?.id) return;
      const now = Date.now();
      setProgress((prev) => {
        const prevRec = prev[activeExercise.id] || {};
        const next = {
          ...prev,
          [activeExercise.id]: {
            ...prevRec,
            unitId: activeExercise.unitId,
            draft: {
              selectedMainIdea: nextMainIdea,
              selectedEvidence: nextEvidence,
              currentStep,
              updatedAt: now,
            },
            updatedAt: now,
          },
        };
        saveComprehensionProgress(STORAGE_KEYS.READING_PROGRESS, next);
        return next;
      });
      saveResumeActivity({
        skill: "reading",
        unitId: activeExercise.unitId,
        exerciseId: activeExercise.id,
        updatedAt: now,
      });
    },
    [isReviewMode, activeExercise]
  );

  const handleSelectMainIdea = useCallback(
    (optionIdx) => {
      if (result) return;
      setSelectedMainIdea(optionIdx);
      persistReadingDraft(optionIdx, selectedEvidence, selectedEvidence === null ? 2 : 2);
    },
    [result, selectedEvidence, persistReadingDraft]
  );

  const handleSelectEvidence = useCallback(
    (sentenceIdx) => {
      if (result) return;
      setSelectedEvidence(sentenceIdx);
      persistReadingDraft(selectedMainIdea, sentenceIdx, selectedMainIdea === null ? 1 : 2);
    },
    [result, selectedMainIdea, persistReadingDraft]
  );

  const unitStats = useMemo(
    () => getUnitCompletionStats(READING_PASSAGES, progress, activeUnit.id),
    [progress, activeUnit.id]
  );
  const overallStats = useMemo(
    () => getUnitCompletionStats(READING_PASSAGES, progress, "ALL"),
    [progress]
  );

  const segmentedSentences = useMemo(() => {
    if (!activeExercise) return [];
    return activeExercise.sentences.map((s) =>
      segmentSentenceWithPhrases(s, activeExercise.phrases)
    );
  }, [activeExercise]);

  const goToExercise = useCallback(
    (unitId, exerciseId) => {
      navigate(`/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(exerciseId)}`);
    },
    [navigate]
  );

  const handleUnitChange = (nextUnitId) => {
    const list = getReadingByUnit(nextUnitId);
    if (list.length) {
      goToExercise(nextUnitId, list[0].id);
    }
  };

  const handleCheck = useCallback(() => {
    if (
      !activeExercise ||
      selectedMainIdea === null ||
      selectedEvidence === null ||
      result ||
      submittedRef.current
    ) {
      return;
    }
    submittedRef.current = true;
    const graded = gradeReadingExercise(activeExercise, {
      mainIdeaIndex: selectedMainIdea,
      evidenceIndex: selectedEvidence,
    });
    setResult(graded);
    const now = Date.now();
    const wrongItems = [
      !graded.mainIdeaCorrect ? "mainIdea" : null,
      !graded.evidenceCorrect ? "evidence" : null,
    ].filter(Boolean);
    const accuracyPct = Math.round((graded.score / graded.maxScore) * 100);

    setProgress((prev) => {
      const prevRec = prev[activeExercise.id] || {};
      const next = {
        ...prev,
        [activeExercise.id]: {
          ...prevRec,
          unitId: activeExercise.unitId,
          completed: true,
          allCorrect: graded.allCorrect,
          accuracyPct,
          lastScore: graded.score,
          wrongItems,
          attempts: (Number(prevRec.attempts) || 0) + 1,
          draft: isReviewMode ? prevRec.draft || null : null,
          updatedAt: now,
        },
      };
      saveComprehensionProgress(STORAGE_KEYS.READING_PROGRESS, next);
      return next;
    });

    if (!isReviewMode) {
      const curResume = loadResumeActivity();
      if (curResume?.skill === "reading" && curResume.exerciseId === activeExercise.id) {
        saveResumeActivity(null);
      }
    }
  }, [activeExercise, selectedMainIdea, selectedEvidence, isReviewMode]);

  const handleReset = () => {
    submittedRef.current = false;
    setSelectedMainIdea(null);
    setSelectedEvidence(null);
    setResult(null);
    setShowTranslation(false);
  };

  const handleNextExercise = () => {
    if (activeIndexInUnit < unitPassages.length - 1) {
      goToExercise(activeUnit.id, unitPassages[activeIndexInUnit + 1].id);
      return;
    }
    // Move to first passage of next Unit if at end of current Unit
    const curUnitIdx = ENT503_UNITS.findIndex((u) => u.id === activeUnit.id);
    const nextUnit = ENT503_UNITS[(curUnitIdx + 1) % ENT503_UNITS.length];
    const nextList = getReadingByUnit(nextUnit.id);
    if (nextList.length) goToExercise(nextUnit.id, nextList[0].id);
  };

  // Keyboard shortcuts 1-4 for main idea when not submitted
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!result && ["1", "2", "3", "4"].includes(e.key)) {
        const optionIdx = Number(e.key) - 1;
        if (activeExercise?.mainIdea?.options?.[optionIdx]) {
          e.preventDefault();
          handleSelectMainIdea(optionIdx);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, activeExercise, handleSelectMainIdea]);

  if (!activeExercise) return null;

  const isPlayingPassage = sequenceState.playing;
  const canCheck = selectedMainIdea !== null && selectedEvidence !== null;
  const prevRecord = progress[activeExercise.id] || null;
  const prevWrongLabels = (prevRecord?.wrongItems || []).map((k) =>
    k === "mainIdea" ? "Ý chính" : "Câu bằng chứng"
  );

  return (
    <div className="vq-comp-shell vq-view-enter">
      {isReviewMode ? (
        <div className="vq-alert vq-alert--warn" role="status" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <span>
            <strong>Lượt ôn lại độc lập</strong> — kết quả ôn không làm mất vị trí Học tiếp đang dở
            {focusWrong && prevWrongLabels.length
              ? `. Lần trước cần xem lại: ${prevWrongLabels.join(", ")}.`
              : "."}
          </span>
          <Link to="/progress" className="vq-btn vq-btn--sm">
            ← Về Tiến độ
          </Link>
        </div>
      ) : null}
      {/* Unit Selector & Progress Bar */}
      <section className="vq-comp-header" aria-label="Chọn Unit và bài đọc">
        <div className="vq-comp-header__top">
          <div>
            <span className="vq-kicker">Đọc hiểu Summit 2 – ENT503</span>
            <h1 className="vq-comp-header__title">{activeExercise.title}</h1>
            <p className="vq-comp-header__sub">{activeExercise.lessonTag}</p>
          </div>
          <div className="vq-comp-header__stats">
            <span className="vq-badge vq-badge--accent">
              Unit này: {unitStats.completedCount}/{unitStats.total} bài
            </span>
            <span className="vq-badge">
              Tổng: {overallStats.completedCount}/{overallStats.total}
            </span>
          </div>
        </div>

        <div className="vq-comp-controls">
          <div className="vq-comp-controls__unit">
            <label htmlFor="reading-unit-select" className="sr-only">
              Chọn Unit giáo trình
            </label>
            <select
              id="reading-unit-select"
              className="vq-select"
              value={activeUnit.id}
              onChange={(e) => handleUnitChange(e.target.value)}
            >
              {ENT503_UNITS.map((u) => {
                const st = getUnitCompletionStats(READING_PASSAGES, progress, u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {u.displayTitle} ({st.completedCount}/{st.total} bài)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="vq-comp-pills" role="tablist" aria-label="Danh sách bài đọc trong Unit">
            {unitPassages.map((p, i) => {
              const rec = progress[p.id];
              const isCurrent = p.id === activeExercise.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={`vq-comp-pill ${isCurrent ? "is-active" : ""} ${
                    rec?.allCorrect ? "is-perfect" : rec?.completed ? "is-done" : ""
                  }`}
                  onClick={() => goToExercise(activeUnit.id, p.id)}
                >
                  <span>Bài {i + 1}</span>
                  {rec?.completed ? <IconCheck size={14} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Split Grid: Passage Paper + Interactive Questions */}
      <div className="vq-comp-grid">
        {/* Left/Top Column: Reading Passage + Interactive Contextual Phrases */}
        <article className="vq-passage-card">
          <div className="vq-passage-card__head">
            <div className="vq-passage-card__meta">
              <IconHighlighter size={16} />
              <span>
                Bôi đen từ hoặc cụm từ để xem nghĩa. Bấm vào câu để chọn bằng chứng.
              </span>
            </div>

            <div className="vq-passage-card__tools">
              <button
                type="button"
                className={`vq-btn vq-btn--sm ${htSettingsOpen ? "is-active" : ""}`}
                aria-expanded={htSettingsOpen}
                aria-controls="reading-ht-settings"
                onClick={() => setHtSettingsOpen((v) => !v)}
              >
                <IconSliders size={15} />
                <span>Tùy chọn dịch</span>
              </button>

              <button
                type="button"
                className={`vq-btn vq-btn--sm ${isPlayingPassage ? "is-active" : ""}`}
                onClick={() => {
                  if (isPlayingPassage) {
                    stopSpeech();
                  } else {
                    speakSequence(activeExercise.sentences);
                  }
                }}
              >
                {isPlayingPassage ? <IconStop size={15} /> : <IconSpeaker size={16} />}
                <span>{isPlayingPassage ? "Dừng đọc" : "Nghe đoạn"}</span>
              </button>
            </div>
          </div>

          {htSettingsOpen ? (
            <div
              id="reading-ht-settings"
              className="vq-ht-settings"
              role="region"
              aria-label="Tùy chọn dịch khi bôi đen"
            >
              <label className="vq-ht-switch">
                <input
                  type="checkbox"
                  checked={htPrefs.enabled}
                  onChange={(e) => updateHtPrefs({ enabled: e.target.checked })}
                />
                <span>Dịch khi bôi đen</span>
              </label>

              <label className={`vq-ht-switch ${!htPrefs.enabled ? "is-disabled" : ""}`}>
                <input
                  type="checkbox"
                  checked={htPrefs.showPhonetics}
                  disabled={!htPrefs.enabled}
                  onChange={(e) => updateHtPrefs({ showPhonetics: e.target.checked })}
                />
                <span>Hiển thị phiên âm</span>
              </label>

              <label className={`vq-ht-switch ${!htPrefs.enabled ? "is-disabled" : ""}`}>
                <input
                  type="checkbox"
                  checked={htPrefs.showContext}
                  disabled={!htPrefs.enabled}
                  onChange={(e) => updateHtPrefs({ showContext: e.target.checked })}
                />
                <span>Hiển thị nghĩa theo ngữ cảnh</span>
              </label>
            </div>
          ) : null}

          {/* Numbered Sentences with Clickable Difficult Phrases & Highlight-to-Translate */}
          <div ref={passageBodyRef} className="vq-passage-body" lang="en">
            {activeExercise.sentences.map((sentence, sIdx) => {
              const isSelectedEvidence = selectedEvidence === sIdx;
              const isTrueEvidence = result && sIdx === activeExercise.evidenceSentenceIndex;
              const isWrongEvidence =
                result && isSelectedEvidence && sIdx !== activeExercise.evidenceSentenceIndex;
              const isSpeakingNow = isPlayingPassage && sequenceState.index === sIdx;

              let rowCls = "vq-sentence-block";
              if (isTrueEvidence) rowCls += " is-evidence-ok";
              else if (isWrongEvidence) rowCls += " is-evidence-wrong";
              else if (isSelectedEvidence) rowCls += " is-evidence-picked";
              if (isSpeakingNow) rowCls += " is-speaking";

              return (
                <div
                  key={sIdx}
                  data-sentence-index={sIdx}
                  className={rowCls}
                  onClick={(e) => {
                    clearTimeout(evidenceClickTimerRef.current);
                    if (e.detail >= 2 || shouldSuppressClick() || result) return;
                    if (!htPrefs.enabled) {
                      handleSelectEvidence(sIdx);
                      return;
                    }
                    // Brief defer lets double-click word highlight cancel evidence click cleanly
                    evidenceClickTimerRef.current = setTimeout(() => {
                      if (!shouldSuppressClick()) {
                        handleSelectEvidence(sIdx);
                      }
                    }, 220);
                  }}
                  onDoubleClick={() => {
                    clearTimeout(evidenceClickTimerRef.current);
                  }}
                >
                  <button
                    type="button"
                    className="vq-sentence-num"
                    aria-label={`Chọn câu ${sIdx + 1} làm bằng chứng`}
                    aria-pressed={isSelectedEvidence}
                    disabled={Boolean(result)}
                    onClick={(e) => {
                      e.stopPropagation();
                      clearTimeout(evidenceClickTimerRef.current);
                      if (!result) handleSelectEvidence(sIdx);
                    }}
                  >
                    {sIdx + 1}
                  </button>

                  <p className="vq-sentence-text" data-sentence-content="1">
                    {segmentedSentences[sIdx].map((seg, segIdx) => {
                      if (seg.type === "phrase") {
                        const isPickedPhrase =
                          activePhrase?.phrase?.toLowerCase() ===
                          seg.phraseObj.phrase.toLowerCase();
                        const togglePhraseCard = () => {
                          clearSelection(false);
                          setActivePhrase((cur) =>
                            cur?.phrase === seg.phraseObj.phrase ? null : seg.phraseObj
                          );
                        };
                        return (
                          <span
                            key={segIdx}
                            role="button"
                            tabIndex={0}
                            className={`vq-phrase-mark ${isPickedPhrase ? "is-active" : ""}`}
                            aria-expanded={isPickedPhrase}
                            onClick={(e) => {
                              e.stopPropagation();
                              clearTimeout(evidenceClickTimerRef.current);
                              if (e.detail >= 2 || shouldSuppressClick()) return;
                              togglePhraseCard();
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                e.stopPropagation();
                                togglePhraseCard();
                              }
                            }}
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      return <React.Fragment key={segIdx}>{seg.text}</React.Fragment>;
                    })}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Quick Phrase Explorer Strip */}
          <div className="vq-phrase-strip">
            <span className="vq-phrase-strip__label">Cụm từ cần chú ý:</span>
            <div className="vq-phrase-strip__chips">
              {activeExercise.phrases.map((ph) => {
                const isOpen = activePhrase?.phrase === ph.phrase;
                return (
                  <button
                    key={ph.phrase}
                    type="button"
                    className={`vq-phrase-chip ${isOpen ? "is-active" : ""}`}
                    aria-pressed={isOpen}
                    onClick={() => setActivePhrase((cur) => (cur?.phrase === ph.phrase ? null : ph))}
                  >
                    {ph.phrase}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Phrase Definition Note Card */}
          {activePhrase ? (
            <div className="vq-context-note" role="region" aria-label="Nghĩa cụm từ trong ngữ cảnh">
              <div className="vq-context-note__head">
                <div className="vq-context-note__term-row">
                  <strong lang="en">{activePhrase.phrase}</strong>
                  {activePhrase.pos ? (
                    <span className="vq-term-row__pos">{activePhrase.pos}</span>
                  ) : null}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="vq-btn vq-btn--sm"
                    aria-label={`Nghe phát âm ${activePhrase.phrase}`}
                    onClick={() => speakText(activePhrase.phrase)}
                  >
                    <IconSpeaker size={15} />
                    <span>Nghe</span>
                  </button>
                  <button
                    type="button"
                    className="vq-btn vq-btn--sm vq-btn--ghost"
                    onClick={() => setActivePhrase(null)}
                  >
                    Đóng
                  </button>
                </div>
              </div>
              <div className="vq-context-note__meaning">{activePhrase.meaning}</div>
              <p className="vq-context-note__detail">
                <strong>Trong ngữ cảnh:</strong> {activePhrase.contextNote}
              </p>
            </div>
          ) : null}

          {/* Post-check Translation Toggle */}
          {result ? (
            <div className="vq-translation-box">
              <button
                type="button"
                className="vq-btn vq-btn--sm"
                aria-expanded={showTranslation}
                onClick={() => setShowTranslation((v) => !v)}
              >
                {showTranslation ? "Ẩn bản dịch tiếng Việt" : "Xem bản dịch tiếng Việt đối chiếu"}
              </button>
              {showTranslation ? (
                <p className="vq-translation-box__text">{activeExercise.translationVi}</p>
              ) : null}
            </div>
          ) : null}
        </article>

        {/* Right/Bottom Column: Main Idea + Evidence Sentence Selection */}
        <section className="vq-comp-tasks" aria-label="Câu hỏi đọc hiểu">
          {/* Task 1: Main Idea */}
          <div className="vq-question-card">
            <div className="vq-question-card__head">
              <span className="vq-kicker">Bước 1 · Ý chính của đoạn văn</span>
              {result ? (
                <span className={`vq-badge ${result.mainIdeaCorrect ? "vq-badge--ok" : "vq-badge--err"}`}>
                  {result.mainIdeaCorrect ? "Đúng" : "Chưa đúng"}
                </span>
              ) : null}
            </div>
            <h2 className="vq-comp-question-title">{activeExercise.mainIdea.question}</h2>

            <div className="vq-options-list">
              {activeExercise.mainIdea.options.map((opt, idx) => {
                let cls = "vq-option-btn";
                if (result) {
                  if (idx === activeExercise.mainIdea.correctIndex) cls += " is-correct";
                  else if (selectedMainIdea === idx) cls += " is-wrong";
                } else if (selectedMainIdea === idx) {
                  cls += " is-selected";
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    className={cls}
                    disabled={Boolean(result)}
                    aria-pressed={selectedMainIdea === idx}
                    onClick={() => handleSelectMainIdea(idx)}
                  >
                    <span className="vq-option-btn__num">{idx + 1}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Task 2: Evidence Sentence */}
          <div className="vq-question-card">
            <div className="vq-question-card__head">
              <span className="vq-kicker">Bước 2 · Chọn câu làm bằng chứng</span>
              {result ? (
                <span className={`vq-badge ${result.evidenceCorrect ? "vq-badge--ok" : "vq-badge--err"}`}>
                  {result.evidenceCorrect
                    ? `Đúng (Câu ${activeExercise.evidenceSentenceIndex + 1})`
                    : `Đáp án: Câu ${activeExercise.evidenceSentenceIndex + 1}`}
                </span>
              ) : null}
            </div>
            <p className="vq-comp-hint">
              Câu nào trong đoạn văn chứng minh trực tiếp cho ý chính bạn vừa chọn? Bấm chọn bên dưới
              hoặc chạm trực tiếp vào câu trong đoạn đọc.
            </p>

            <div className="vq-evidence-picker" role="group" aria-label="Chọn số thứ tự câu bằng chứng">
              {activeExercise.sentences.map((_, sIdx) => {
                let cls = "vq-btn";
                if (result) {
                  if (sIdx === activeExercise.evidenceSentenceIndex) cls += " vq-btn--primary";
                  else if (selectedEvidence === sIdx) cls += " vq-btn--danger";
                } else if (selectedEvidence === sIdx) {
                  cls += " is-active";
                }
                return (
                  <button
                    key={sIdx}
                    type="button"
                    className={cls}
                    disabled={Boolean(result)}
                    aria-pressed={selectedEvidence === sIdx}
                    onClick={() => handleSelectEvidence(sIdx)}
                  >
                    Câu {sIdx + 1}
                  </button>
                );
              })}
            </div>

            {selectedEvidence !== null ? (
              <div className="vq-evidence-preview" lang="en">
                <strong>Câu {selectedEvidence + 1}:</strong>{" "}
                “{activeExercise.sentences[selectedEvidence]}”
              </div>
            ) : null}

            {/* Feedback & Explanation */}
            {result ? (
              <div
                className={`vq-feedback-box ${result.allCorrect ? "is-ok" : "is-err"}`}
                role="status"
                aria-live="polite"
              >
                <div>
                  <div
                    className="vq-feedback-box__title"
                    style={{ color: result.allCorrect ? "var(--vq-ok)" : "var(--vq-err)" }}
                  >
                    {result.allCorrect ? <IconCheck /> : <IconCross />}
                    <span>
                      {result.allCorrect
                        ? "Xuất sắc! Bạn đã chọn đúng cả ý chính và câu bằng chứng (2/2)."
                        : `Đạt ${result.score}/2 điểm — đối chiếu giải thích và câu bằng chứng tô xanh.`}
                    </span>
                  </div>
                  <p style={{ marginTop: 6, fontSize: 14.5, lineHeight: 1.5 }}>
                    {activeExercise.mainIdea.explanation}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Primary Action Footer */}
            <div className="vq-comp-actions">
              {!result ? (
                <button
                  type="button"
                  className="vq-btn vq-btn--primary"
                  disabled={!canCheck}
                  onClick={handleCheck}
                >
                  {canCheck
                    ? "Kiểm tra đáp án"
                    : selectedMainIdea === null
                      ? "Chọn ý chính và câu bằng chứng"
                      : "Chọn thêm câu làm bằng chứng"}
                </button>
              ) : (
                <>
                  <button type="button" className="vq-btn" onClick={handleReset}>
                    Làm lại bài này
                  </button>
                  <button
                    type="button"
                    className="vq-btn vq-btn--primary"
                    onClick={handleNextExercise}
                  >
                    {activeIndexInUnit < unitPassages.length - 1
                      ? "Bài đọc tiếp theo →"
                      : "Sang Unit tiếp theo →"}
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Portal Highlight-to-Translate Popup / Mobile Bottom Sheet */}
      <HighlightTranslatePopup
        selection={selection}
        popupRef={translatePopupRef}
        onClose={() => clearSelection(false)}
        onPickSuggestion={overrideSelectionText}
        prefs={htPrefs}
        unitId={activeUnit.id}
        unitTitle={activeUnit.displayTitle || activeUnit.title}
        lessonTag={activeExercise.lessonTag}
        exerciseId={activeExercise.id}
        readingTitle={activeExercise.title}
        passagePhrases={activeExercise.phrases}
        ent503Units={ent503Units}
        personalDecks={personalDecks}
        savePersonalDecks={savePersonalDecks}
        wordDictCache={wordDictCache}
        mergeWordDictCache={mergeWordDictCache}
        showToast={showToast}
      />
    </div>
  );
}
