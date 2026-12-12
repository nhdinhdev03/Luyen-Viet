import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_UNITS } from "../../data/summit-ent503.js";
import { LISTENING_EXERCISES, getListeningByUnit } from "../../data/listening-ent503.js";
import {
  buildBlankHintMask,
  getUnitCompletionStats,
  gradeListeningExercise,
  splitLineByBlank,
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
import { useHighlightContext } from "../../context/HighlightTranslateContext.jsx";
import {
  IconCheck,
  IconCross,
  IconLock,
  IconPlay,
  IconSpeaker,
  IconStop,
} from "../../components/Icons.jsx";

const QUICK_RATES = [0.75, 0.9, 1, 1.25];

export default function ListeningPage() {
  const { unitId: paramUnitId, exerciseId: paramExerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { storageRevision } = useApp();
  const { prefs: audioPrefs, speakText, speakSequence, sequenceState, stopSpeech } = useAudio();

  const isReviewMode = searchParams.get("mode") === "review";
  const focusWrong = searchParams.get("focus") === "wrong";
  const isResumeVisit = searchParams.get("resume") === "1";

  const [progress, setProgress] = useState(() =>
    loadComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS)
  );
  const [playRate, setPlayRate] = useState(() =>
    QUICK_RATES.includes(audioPrefs.rate) ? audioPrefs.rate : 1
  );

  const activeUnit = useMemo(() => {
    const found = ENT503_UNITS.find((u) => u.id === paramUnitId);
    return found || ENT503_UNITS[0];
  }, [paramUnitId]);

  const unitExercises = useMemo(() => getListeningByUnit(activeUnit.id), [activeUnit.id]);

  const activeExercise = useMemo(() => {
    if (paramExerciseId) {
      const exact = unitExercises.find((ex) => ex.id === paramExerciseId);
      if (exact) return exact;
    }
    return unitExercises[0] || LISTENING_EXERCISES[0];
  }, [unitExercises, paramExerciseId]);

  const activeIndexInUnit = useMemo(
    () => Math.max(0, unitExercises.findIndex((ex) => ex.id === activeExercise?.id)),
    [unitExercises, activeExercise]
  );

  // Guided 3-stage state: step = 1 (Main Idea), 2 (Sentence Cloze), 3 (Results + Unlocked Transcript)
  const [step, setStep] = useState(1);
  const [playCount, setPlayCount] = useState(0);
  const [selectedMainIdea, setSelectedMainIdea] = useState(null);
  const [blankAnswers, setBlankAnswers] = useState({});
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [restoredBanner, setRestoredBanner] = useState("");
  const [revealedHints, setRevealedHints] = useState({});
  const [result, setResult] = useState(null);

  const listeningSentences = useMemo(
    () => (activeExercise?.lines || []).map((l) => l.text),
    [activeExercise]
  );

  useHighlightContext({
    unitId: activeUnit.id,
    unitTitle: activeUnit.displayTitle || activeUnit.title,
    lessonTag: activeExercise?.lessonTag || "",
    exerciseId: activeExercise?.id || "",
    readingTitle: activeExercise?.title || "",
    sentences: listeningSentences,
    resetKey: `${activeUnit.id}:${activeExercise?.id || ""}:${step}`,
  });

  const advanceTimerRef = useRef(null);
  const blankInputRefs = useRef({});
  const submittedRef = useRef(false);
  const stateRef = useRef({
    step: 1,
    playCount: 0,
    selectedMainIdea: null,
    blankAnswers: {},
    currentLineIndex: 0,
  });
  stateRef.current = { step, playCount, selectedMainIdea, blankAnswers, currentLineIndex };

  const clearPendingAdvance = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  // Hydrate saved draft for main mode (or start clean in review mode without touching main drafts!)
  useEffect(() => {
    clearPendingAdvance();
    stopSpeech();
    submittedRef.current = false;
    setRevealedHints({});
    setResult(null);
    setRestoredBanner("");

    if (!isReviewMode && activeExercise?.id) {
      const latest = loadComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS);
      setProgress(latest);
      const draft = latest?.[activeExercise.id]?.draft;
      if (draft) {
        const totalLines = (activeExercise.lines || []).length || 1;
        const safeLine = Math.min(totalLines - 1, Math.max(0, Number(draft.currentLineIndex) || 0));
        setStep(draft.step === 2 ? 2 : 1);
        setPlayCount(Number(draft.playCount) || 0);
        setSelectedMainIdea(draft.selectedMainIdea ?? null);
        setBlankAnswers(draft.blankAnswers && typeof draft.blankAnswers === "object" ? draft.blankAnswers : {});
        setCurrentLineIndex(safeLine);
        if (isResumeVisit || draft.step === 2 || safeLine > 0) {
          setRestoredBanner(`Đã khôi phục tại Câu ${safeLine + 1}/${totalLines}`);
        }
        return;
      }
    } else if (storageRevision > 0) {
      setProgress(loadComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS));
    }

    setStep(1);
    setPlayCount(0);
    setSelectedMainIdea(null);
    setBlankAnswers({});
    setCurrentLineIndex(0);
  }, [activeExercise?.id, isReviewMode, isResumeVisit, storageRevision, clearPendingAdvance, stopSpeech]);

  const persistListeningDraft = useCallback(
    (patch = {}) => {
      if (isReviewMode || !activeExercise?.id) return;
      const now = Date.now();
      const cur = stateRef.current;
      const nextDraft = {
        step: patch.step ?? cur.step,
        playCount: patch.playCount ?? cur.playCount,
        selectedMainIdea:
          patch.selectedMainIdea !== undefined ? patch.selectedMainIdea : cur.selectedMainIdea,
        blankAnswers: patch.blankAnswers ?? cur.blankAnswers,
        currentLineIndex:
          patch.currentLineIndex !== undefined ? patch.currentLineIndex : cur.currentLineIndex,
        updatedAt: now,
      };
      setProgress((prev) => {
        const prevRec = prev[activeExercise.id] || {};
        const next = {
          ...prev,
          [activeExercise.id]: {
            ...prevRec,
            unitId: activeExercise.unitId,
            draft: nextDraft,
            updatedAt: now,
          },
        };
        saveComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS, next);
        return next;
      });
      saveResumeActivity({
        skill: "listening",
        unitId: activeExercise.unitId,
        exerciseId: activeExercise.id,
        currentLineIndex: nextDraft.currentLineIndex,
        updatedAt: now,
      });
    },
    [isReviewMode, activeExercise]
  );

  useEffect(() => {
    return () => clearPendingAdvance();
  }, [clearPendingAdvance]);

  const unitStats = useMemo(
    () => getUnitCompletionStats(LISTENING_EXERCISES, progress, activeUnit.id),
    [progress, activeUnit.id]
  );
  const overallStats = useMemo(
    () => getUnitCompletionStats(LISTENING_EXERCISES, progress, "ALL"),
    [progress]
  );

  const blankLineIndices = useMemo(() => {
    if (!activeExercise) return [];
    const list = [];
    activeExercise.lines.forEach((ln, idx) => {
      if (ln.blank) list.push(idx);
    });
    return list;
  }, [activeExercise]);

  const goToExercise = useCallback(
    (unitId, exerciseId) => {
      navigate(`/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(exerciseId)}`);
    },
    [navigate]
  );

  const handleUnitChange = (nextUnitId) => {
    const list = getListeningByUnit(nextUnitId);
    if (list.length) goToExercise(nextUnitId, list[0].id);
  };

  const handlePlayFull = () => {
    if (!activeExercise) return;
    if (sequenceState.playing) {
      stopSpeech();
      return;
    }
    const nextPlayCount = playCount + 1;
    setPlayCount(nextPlayCount);
    if (!result) {
      persistListeningDraft({ playCount: nextPlayCount });
    }
    speakSequence(activeExercise.lines, {
      rateOverride: playRate,
      onLineStart: (lineIdx) => {
        if (!result) {
          setCurrentLineIndex(lineIdx);
          persistListeningDraft({ currentLineIndex: lineIdx, playCount: nextPlayCount });
        }
      },
    });
  };

  const handlePlayLine = (line, lineIdx) => {
    if (!line?.text) return;
    if (typeof lineIdx === "number" && !result) {
      setCurrentLineIndex(lineIdx);
      persistListeningDraft({ currentLineIndex: lineIdx });
    }
    speakText(line.text, { rate: playRate });
  };

  // Auto-advance from Step 1 (Main Idea) -> Step 2 (Sentence Cloze) cleanly after brief highlight
  const handlePickMainIdea = useCallback(
    (optionIdx) => {
      if (result) return;
      clearPendingAdvance();
      setSelectedMainIdea(optionIdx);
      const firstBlankIdx = blankLineIndices[0] ?? 0;
      const targetLine = currentLineIndex > 0 ? currentLineIndex : firstBlankIdx;
      persistListeningDraft({
        selectedMainIdea: optionIdx,
        step: 2,
        currentLineIndex: targetLine,
      });
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      advanceTimerRef.current = setTimeout(() => {
        advanceTimerRef.current = null;
        setStep(2);
      }, reduced ? 80 : 260);
    },
    [result, clearPendingAdvance, blankLineIndices, currentLineIndex, persistListeningDraft]
  );

  // Keyboard shortcuts 1-4 in Step 1
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (step === 1 && !result && ["1", "2", "3", "4"].includes(e.key)) {
        const optionIdx = Number(e.key) - 1;
        if (activeExercise?.mainIdea?.options?.[optionIdx]) {
          e.preventDefault();
          handlePickMainIdea(optionIdx);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, result, activeExercise, handlePickMainIdea]);

  // Autofocus active line's blank (restoring exact resumed sentence!) when entering Step 2
  useEffect(() => {
    if (step === 2 && !result && blankLineIndices.length > 0) {
      const targetIdx = blankLineIndices.includes(currentLineIndex)
        ? currentLineIndex
        : blankLineIndices[0];
      requestAnimationFrame(() =>
        blankInputRefs.current[targetIdx]?.focus({ preventScroll: true })
      );
    }
  }, [step, result, blankLineIndices, activeExercise?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmitListening = useCallback(() => {
    if (!activeExercise || selectedMainIdea === null || result || submittedRef.current) return;
    submittedRef.current = true;
    clearPendingAdvance();
    stopSpeech();
    const graded = gradeListeningExercise(activeExercise, {
      mainIdeaIndex: selectedMainIdea,
      blankAnswers,
    });
    const wrongLines = graded.blankResults.filter((r) => !r.isCorrect).map((r) => r.lineIndex);
    const wrongMainIdea = !graded.mainIdeaCorrect;
    const now = Date.now();

    setResult(graded);
    setStep(3);
    setRestoredBanner("");
    setProgress((prev) => {
      const prevRec = prev[activeExercise.id] || {};
      const next = {
        ...prev,
        [activeExercise.id]: {
          ...prevRec,
          unitId: activeExercise.unitId,
          completed: true,
          allCorrect: graded.allCorrect,
          accuracyPct: graded.scorePct,
          lastScorePct: graded.scorePct,
          wrongLines,
          wrongMainIdea,
          attempts: (Number(prevRec.attempts) || 0) + 1,
          draft: isReviewMode ? prevRec.draft || null : null,
          updatedAt: now,
        },
      };
      saveComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS, next);
      return next;
    });

    if (!isReviewMode) {
      const curResume = loadResumeActivity();
      if (curResume?.skill === "listening" && curResume.exerciseId === activeExercise.id) {
        saveResumeActivity(null);
      }
    }
  }, [activeExercise, selectedMainIdea, blankAnswers, isReviewMode, clearPendingAdvance, stopSpeech]);

  const handleReset = () => {
    clearPendingAdvance();
    stopSpeech();
    submittedRef.current = false;
    setStep(1);
    setSelectedMainIdea(null);
    setBlankAnswers({});
    setRevealedHints({});
    setResult(null);
  };

  const handleNextExercise = () => {
    if (activeIndexInUnit < unitExercises.length - 1) {
      goToExercise(activeUnit.id, unitExercises[activeIndexInUnit + 1].id);
      return;
    }
    const curUnitIdx = ENT503_UNITS.findIndex((u) => u.id === activeUnit.id);
    const nextUnit = ENT503_UNITS[(curUnitIdx + 1) % ENT503_UNITS.length];
    const nextList = getListeningByUnit(nextUnit.id);
    if (nextList.length) goToExercise(nextUnit.id, nextList[0].id);
  };

  if (!activeExercise) return null;

  const filledBlanksCount = blankLineIndices.filter(
    (idx) => String(blankAnswers[idx] || "").trim().length > 0
  ).length;
  const resultMap = new Map((result?.blankResults || []).map((r) => [r.lineIndex, r]));
  const isPlayingFull = sequenceState.playing;
  const playPct =
    isPlayingFull && activeExercise.lines.length
      ? Math.round(((sequenceState.index + 1) / activeExercise.lines.length) * 100)
      : 0;
  const prevRecord = progress[activeExercise.id] || null;
  const prevWrongLines = Array.isArray(prevRecord?.wrongLines) ? prevRecord.wrongLines : [];

  return (
    <div className="vq-comp-shell vq-view-enter">
      {isReviewMode ? (
        <div
          className="vq-alert vq-alert--warn"
          role="status"
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <span>
            <strong>Lượt ôn lại độc lập</strong> — không làm mất vị trí Học tiếp đang dở
            {focusWrong && (prevWrongLines.length || prevRecord?.wrongMainIdea)
              ? `. Lần trước cần xem lại: ${[
                  prevRecord?.wrongMainIdea ? "Ý chính" : null,
                  ...prevWrongLines.map((i) => `Câu ${i + 1}`),
                ]
                  .filter(Boolean)
                  .join(", ")}.`
              : "."}
          </span>
          <Link to="/progress" className="vq-btn vq-btn--sm">
            ← Về Tiến độ
          </Link>
        </div>
      ) : restoredBanner ? (
        <div
          className="vq-alert vq-alert--ok"
          role="status"
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <span>
            <strong>{restoredBanner}</strong> — tiếp tục nghe và điền từ từ đúng vị trí trước đó.
          </span>
          <button
            type="button"
            className="vq-btn vq-btn--sm vq-btn--ghost"
            onClick={() => setRestoredBanner("")}
          >
            Ẩn
          </button>
        </div>
      ) : null}
      {/* Unit & Exercise Picker */}
      <section className="vq-comp-header" aria-label="Chọn Unit và bài nghe">
        <div className="vq-comp-header__top">
          <div>
            <span className="vq-kicker">Luyện nghe Summit 2 – ENT503</span>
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
            <label htmlFor="listening-unit-select" className="sr-only">
              Chọn Unit giáo trình
            </label>
            <select
              id="listening-unit-select"
              className="vq-select"
              value={activeUnit.id}
              onChange={(e) => handleUnitChange(e.target.value)}
            >
              {ENT503_UNITS.map((u) => {
                const st = getUnitCompletionStats(LISTENING_EXERCISES, progress, u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {u.displayTitle} ({st.completedCount}/{st.total} bài)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="vq-comp-pills" role="tablist" aria-label="Danh sách bài nghe trong Unit">
            {unitExercises.map((ex, i) => {
              const rec = progress[ex.id];
              const isCurrent = ex.id === activeExercise.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={`vq-comp-pill ${isCurrent ? "is-active" : ""} ${
                    rec?.allCorrect ? "is-perfect" : rec?.completed ? "is-done" : ""
                  }`}
                  onClick={() => goToExercise(activeUnit.id, ex.id)}
                >
                  <span>Bài {i + 1}</span>
                  {rec?.completed ? <IconCheck size={14} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Step Listening Progress Indicator */}
      <nav className="vq-listen-stepper" aria-label="Các bước luyện nghe">
        <button
          type="button"
          className={`vq-listen-stepper__step ${step === 1 ? "is-current" : ""} ${
            selectedMainIdea !== null ? "is-done" : ""
          }`}
          disabled={Boolean(result)}
          onClick={() => {
            clearPendingAdvance();
            if (!result) setStep(1);
          }}
        >
          <span className="vq-listen-stepper__num">1</span>
          <span>Nghe ý chính</span>
        </button>

        <button
          type="button"
          className={`vq-listen-stepper__step ${step === 2 ? "is-current" : ""} ${
            result ? "is-done" : ""
          }`}
          disabled={Boolean(result) || selectedMainIdea === null}
          onClick={() => {
            clearPendingAdvance();
            if (!result && selectedMainIdea !== null) setStep(2);
          }}
        >
          <span className="vq-listen-stepper__num">2</span>
          <span>Điền từ từng câu</span>
        </button>

        <div className={`vq-listen-stepper__step ${step === 3 ? "is-current is-done" : "is-locked"}`}>
          <span className="vq-listen-stepper__num">3</span>
          <span>Đối chiếu lời thoại</span>
        </div>
      </nav>

      {/* Main Audio Player Card */}
      <section className="vq-audio-deck" aria-label="Trình phát đoạn nghe">
        <div className="vq-audio-deck__info">
          <p className="vq-audio-deck__context">
            <strong>Bối cảnh:</strong> {activeExercise.context}
          </p>
          {!result ? (
            <span className="vq-badge">
              <IconLock size={13} />
              <span>Lời thoại đang ẩn — hoàn thành để mở</span>
            </span>
          ) : (
            <span className="vq-badge vq-badge--ok">
              <IconCheck size={13} />
              <span>Đã mở lời thoại đối chiếu</span>
            </span>
          )}
        </div>

        <div className="vq-audio-deck__controls">
          <button
            type="button"
            className="vq-btn vq-btn--primary"
            onClick={handlePlayFull}
          >
            {isPlayingFull ? <IconStop size={16} /> : <IconPlay size={16} />}
            <span>
              {isPlayingFull
                ? `Dừng phát (Câu ${sequenceState.index + 1}/${activeExercise.lines.length})`
                : playCount > 0
                  ? "Nghe lại toàn bộ đoạn"
                  : "Nghe lần đầu (cả đoạn)"}
            </span>
          </button>

          <div className="vq-rate-group" role="group" aria-label="Tốc độ nghe">
            {QUICK_RATES.map((r) => (
              <button
                key={r}
                type="button"
                className={`vq-btn vq-btn--sm ${playRate === r ? "is-active" : ""}`}
                aria-pressed={playRate === r}
                onClick={() => setPlayRate(r)}
              >
                {r === 1 ? "1.0x" : `${r}x`}
              </button>
            ))}
          </div>

          {playCount > 0 ? (
            <span className="vq-audio-deck__count">Đã nghe {playCount} lần</span>
          ) : null}
        </div>

        <div className="vq-progress" aria-hidden="true">
          <div className="vq-progress__fill" style={{ width: `${playPct}%` }} />
        </div>
      </section>

      {/* STEP 1: Listen first & choose main idea (Transcript strictly hidden!) */}
      {step === 1 && !result ? (
        <section className="vq-question-card" aria-label="Bước 1: Nghe chọn ý chính">
          <div className="vq-question-card__head">
            <span className="vq-kicker">Bước 1 · Nghe lần đầu để chọn ý chính</span>
            <span style={{ fontSize: 13, color: "var(--vq-muted)" }}>
              Chọn đáp án để chuyển sang bước điền từ
            </span>
          </div>
          <h2 className="vq-comp-question-title">{activeExercise.mainIdea.question}</h2>

          <div className="vq-options-list">
            {activeExercise.mainIdea.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                className={`vq-option-btn ${selectedMainIdea === idx ? "is-selected" : ""}`}
                aria-pressed={selectedMainIdea === idx}
                onClick={() => handlePickMainIdea(idx)}
              >
                <span className="vq-option-btn__num">{idx + 1}</span>
                <span>{opt}</span>
              </button>
            ))}
          </div>

          {selectedMainIdea !== null ? (
            <div className="vq-comp-actions">
              <button
                type="button"
                className="vq-btn vq-btn--primary"
                onClick={() => {
                  clearPendingAdvance();
                  setStep(2);
                }}
              >
                Sang bước 2: Nghe từng câu điền từ →
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* STEP 2: Replay sentence-by-sentence & fill in missing target words */}
      {step === 2 && !result ? (
        <section className="vq-question-card" aria-label="Bước 2: Nghe từng câu và điền từ còn thiếu">
          <div className="vq-question-card__head">
            <div>
              <span className="vq-kicker">Bước 2 · Nghe lại từng câu để điền từ còn thiếu</span>
              <p className="vq-comp-hint" style={{ marginTop: 4 }}>
                Bấm nút <strong>Nghe câu</strong> trên từng dòng rồi điền cụm từ còn thiếu (
                {filledBlanksCount}/{blankLineIndices.length} câu đã điền). Lời thoại đầy đủ chỉ
                mở sau khi bạn nộp bài.
              </p>
            </div>
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              onClick={() => setStep(1)}
            >
              ← Đổi đáp án ý chính
            </button>
          </div>

          <div className="vq-cloze-list">
            {blankLineIndices.map((lineIdx, orderIdx) => {
              const line = activeExercise.lines[lineIdx];
              const split = splitLineByBlank(line.text, line.blank.answer);
              if (!split) return null;
              const val = blankAnswers[lineIdx] || "";
              const showLetterHint = Boolean(revealedHints[lineIdx]);

              const isFocusedLine = currentLineIndex === lineIdx;
              const wasWrongBefore = focusWrong && prevWrongLines.includes(lineIdx);

              return (
                <div
                  key={lineIdx}
                  data-line-index={lineIdx}
                  className={`vq-cloze-item ${isFocusedLine ? "is-active-line" : ""}`}
                >
                  <div className="vq-cloze-item__head">
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <span className="vq-badge vq-badge--accent">
                        Câu {lineIdx + 1}/{activeExercise.lines.length}
                        {line.speaker && line.speaker !== "Narrator" ? ` · ${line.speaker}` : ""}
                      </span>
                      {isFocusedLine ? (
                        <span className="vq-badge vq-badge--ok">Đang chọn</span>
                      ) : null}
                      {wasWrongBefore ? (
                        <span className="vq-badge vq-badge--warn">Câu cần ôn</span>
                      ) : null}
                      <span className="vq-cloze-item__hint">Gợi ý nghĩa: {line.blank.hint}</span>
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="vq-btn vq-btn--sm"
                        onClick={() => handlePlayLine(line, lineIdx)}
                      >
                        <IconSpeaker size={15} />
                        <span>Nghe câu {lineIdx + 1}</span>
                      </button>
                      <button
                        type="button"
                        className="vq-btn vq-btn--sm vq-btn--ghost"
                        onClick={() =>
                          setRevealedHints((prev) => ({ ...prev, [lineIdx]: !prev[lineIdx] }))
                        }
                      >
                        {showLetterHint ? "Ẩn chữ đầu" : "Gợi ý chữ"}
                      </button>
                    </div>
                  </div>

                  {showLetterHint ? (
                    <div className="vq-cloze-mask" lang="en">
                      Mẫu chữ: <code>{buildBlankHintMask(line.blank.answer)}</code>
                    </div>
                  ) : null}

                  <div className="vq-cloze-sentence" lang="en">
                    <span>{split.before}</span>
                    <input
                      ref={(el) => {
                        blankInputRefs.current[lineIdx] = el;
                      }}
                      type="text"
                      className="vq-cloze-input"
                      aria-label={`Điền từ còn thiếu ở câu ${lineIdx + 1}`}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      value={val}
                      placeholder="Nhập từ còn thiếu…"
                      onFocus={() => {
                        setCurrentLineIndex(lineIdx);
                        persistListeningDraft({ currentLineIndex: lineIdx });
                      }}
                      onChange={(e) => {
                        const nextAnswers = { ...blankAnswers, [lineIdx]: e.target.value };
                        setBlankAnswers(nextAnswers);
                        setCurrentLineIndex(lineIdx);
                        persistListeningDraft({
                          blankAnswers: nextAnswers,
                          currentLineIndex: lineIdx,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const nextBlankLineIdx = blankLineIndices[orderIdx + 1];
                          if (nextBlankLineIdx !== undefined) {
                            blankInputRefs.current[nextBlankLineIdx]?.focus();
                          } else {
                            handleSubmitListening();
                          }
                        }
                      }}
                    />
                    <span>{split.after}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="vq-comp-actions">
            <button
              type="button"
              className="vq-btn vq-btn--primary"
              onClick={handleSubmitListening}
            >
              Kiểm tra &amp; mở lời thoại đối chiếu
            </button>
          </div>
        </section>
      ) : null}

      {/* STEP 3: Graded Feedback + Unlocked Full Transcript & Vietnamese Translation */}
      {step === 3 && result ? (
        <div className="vq-stack">
          {/* Result Summary Card */}
          <section className="vq-question-card" aria-label="Kết quả bài nghe">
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
                      ? `Hoàn hảo! Bạn đạt ${result.earnedPoints}/${result.totalPoints} (${result.scorePct}%).`
                      : `Đạt ${result.earnedPoints}/${result.totalPoints} điểm (${result.scorePct}%) — đối chiếu lời thoại bên dưới.`}
                  </span>
                </div>
                <p style={{ marginTop: 6, fontSize: 14.5 }}>
                  <strong>Ý chính ({result.mainIdeaCorrect ? "Đúng" : "Chưa đúng"}):</strong>{" "}
                  {activeExercise.mainIdea.options[activeExercise.mainIdea.correctIndex]}
                </p>
                <p style={{ marginTop: 4, fontSize: 14, color: "var(--vq-ink-soft)" }}>
                  {activeExercise.mainIdea.explanation}
                </p>
              </div>
            </div>

            <div className="vq-summary-grid">
              <div className="vq-metric-box">
                <span>Ý chính</span>
                <strong style={{ color: result.mainIdeaCorrect ? "var(--vq-ok)" : "var(--vq-err)" }}>
                  {result.mainIdeaCorrect ? "Đúng" : "Sai"}
                </strong>
              </div>
              <div className="vq-metric-box">
                <span>Điền từ chính xác</span>
                <strong>
                  {result.correctBlanks}/{result.totalBlanks}
                </strong>
              </div>
              <div className="vq-metric-box">
                <span>Tổng điểm</span>
                <strong>{result.scorePct}%</strong>
              </div>
            </div>

            <div className="vq-comp-actions">
              <button type="button" className="vq-btn" onClick={handleReset}>
                Làm lại bài này
              </button>
              <button type="button" className="vq-btn vq-btn--primary" onClick={handleNextExercise}>
                {activeIndexInUnit < unitExercises.length - 1
                  ? "Bài nghe tiếp theo →"
                  : "Sang Unit tiếp theo →"}
              </button>
            </div>
          </section>

          {/* Unlocked Full Transcript with Per-line Audio & Highlighted Answers */}
          <section className="vq-transcript-card" aria-label="Lời thoại đầy đủ để đối chiếu">
            <div className="vq-transcript-card__head">
              <div>
                <span className="vq-kicker">Lời thoại đầy đủ &amp; bản dịch đối chiếu</span>
                <h2 style={{ fontSize: 19, marginTop: 3 }}>Nghe lại từng câu và kiểm tra từ khóa</h2>
              </div>
              <button type="button" className="vq-btn vq-btn--sm" onClick={handlePlayFull}>
                {isPlayingFull ? <IconStop size={15} /> : <IconPlay size={15} />}
                <span>{isPlayingFull ? "Dừng phát" : "Nghe cùng lời thoại"}</span>
              </button>
            </div>

            <div className="vq-transcript-list">
              {activeExercise.lines.map((line, idx) => {
                const blankRes = resultMap.get(idx);
                const split = line.blank ? splitLineByBlank(line.text, line.blank.answer) : null;
                const isSpeakingNow = isPlayingFull && sequenceState.index === idx;

                return (
                  <div
                    key={idx}
                    data-sentence-index={idx}
                    className={`vq-transcript-row ${isSpeakingNow ? "is-speaking" : ""}`}
                  >
                    <div className="vq-transcript-row__body">
                      <div className="vq-transcript-row__meta">
                        <span className="vq-badge">
                          Câu {idx + 1}
                          {line.speaker && line.speaker !== "Narrator" ? ` · ${line.speaker}` : ""}
                        </span>
                        {blankRes ? (
                          <span
                            className={`vq-badge ${
                              blankRes.isCorrect ? "vq-badge--ok" : "vq-badge--err"
                            }`}
                          >
                            {blankRes.isCorrect ? "Điền đúng" : "Cần sửa"}
                          </span>
                        ) : null}
                      </div>

                      <p className="vq-transcript-row__en" lang="en" data-sentence-content="1">
                        {split && blankRes ? (
                          <>
                            {split.before}
                            {blankRes.isCorrect ? (
                              <mark className="vq-diff-ok">{split.target}</mark>
                            ) : (
                              <>
                                {blankRes.userAnswer ? (
                                  <del className="vq-diff-wrong">{blankRes.userAnswer}</del>
                                ) : (
                                  <del className="vq-diff-wrong">(bỏ trống)</del>
                                )}{" "}
                                <mark className="vq-diff-ok">{split.target}</mark>
                              </>
                            )}
                            {split.after}
                          </>
                        ) : (
                          line.text
                        )}
                      </p>

                      <p className="vq-transcript-row__vi">{line.vi}</p>
                    </div>

                    <button
                      type="button"
                      className="vq-btn vq-btn--sm vq-btn--icon"
                      aria-label={`Nghe lại câu ${idx + 1}`}
                      onClick={() => handlePlayLine(line)}
                    >
                      <IconSpeaker size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
