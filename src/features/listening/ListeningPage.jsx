import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_UNITS } from "../../data/summit-ent503.js";
import {
  LISTENING_CATALOG,
  getListeningCatalogByUnit,
  loadListeningUnit,
} from "../../data/listening-ent503.js";
import {
  buildBlankHintMask,
  getUnitCompletionStats,
  gradeListeningExercise,
  gradeMultiQuestionExercise,
  isMultiQuestionExercise,
  splitLineByBlank,
} from "../../lib/comprehension-engine.js";
import {
  STORAGE_KEYS,
  loadComprehensionProgress,
  loadResumeActivity,
  saveComprehensionProgress,
  saveResumeActivity,
} from "../../lib/storage.js";
import { findSavedVocabEntry, toggleSaveReadingVocab } from "../../lib/vocab-saver.js";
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
const OPTION_LETTERS = ["A", "B", "C", "D"];

const LEVEL_META = {
  foundation: { label: "Cơ bản · Hội thoại ngắn", short: "Cơ bản", badge: "vq-badge--ok" },
  intermediate: { label: "Trung cấp · Phỏng vấn/Thảo luận", short: "Trung cấp", badge: "vq-badge--accent" },
  exam: { label: "Luyện thi (PT/FE)", short: "Luyện thi", badge: "vq-badge--warn" },
  quick: { label: "Khởi động nhanh", short: "Nhanh", badge: "" },
};

const FILTER_TABS = [
  { id: "ALL", label: "Tất cả" },
  { id: "lesson-1", label: "Lesson 1" },
  { id: "lesson-2", label: "Lesson 2" },
  { id: "lesson-3", label: "Lesson 3" },
  { id: "lesson-4", label: "Lesson 4" },
  { id: "review-exam", label: "Ôn tập & Đề Unit" },
  { id: "quick", label: "Khởi động nhanh" },
];

function getFilterBucket(item) {
  if (!item) return "ALL";
  if (item.isLegacy || item.category === "quick") return "quick";
  if (item.category === "review" || item.category === "unit-exam") return "review-exam";
  const sec = String(item.sectionId || "");
  if (sec.endsWith("-lesson-1")) return "lesson-1";
  if (sec.endsWith("-lesson-2")) return "lesson-2";
  if (sec.endsWith("-lesson-3")) return "lesson-3";
  if (sec.endsWith("-lesson-4")) return "lesson-4";
  return "quick";
}

function formatPillLabel(item, quickIndex) {
  if (item.category === "unit-exam") return "Đề tổng hợp";
  if (item.category === "review") return "Ôn tập Unit";
  if (item.isLegacy || item.category === "quick") return `Nhanh ${quickIndex}`;
  const secMatch = String(item.sectionId || "").match(/lesson-(\d)/);
  const lPrefix = secMatch ? `L${secMatch[1]}` : "Bài";
  const lvl = LEVEL_META[item.level]?.short || "";
  return lvl ? `${lPrefix} · ${lvl}` : `${lPrefix}`;
}

function formatTimeSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

export default function ListeningPage() {
  const { unitId: paramUnitId, exerciseId: paramExerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { storageRevision, personalDecks, savePersonalDecks, showToast } = useApp();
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
  const [lessonFilter, setLessonFilter] = useState("ALL");
  const [unitExercises, setUnitExercises] = useState([]);
  const [loadingUnit, setLoadingUnit] = useState(true);

  const activeUnit = useMemo(() => {
    const found = ENT503_UNITS.find((u) => u.id === paramUnitId);
    return found || ENT503_UNITS[0];
  }, [paramUnitId]);

  const unitCatalog = useMemo(() => getListeningCatalogByUnit(activeUnit.id), [activeUnit.id]);

  // Lazy-load the active Unit's full Listening bank on demand
  useEffect(() => {
    let alive = true;
    setLoadingUnit(true);
    loadListeningUnit(activeUnit.id).then((items) => {
      if (!alive) return;
      setUnitExercises(items);
      setLoadingUnit(false);
    });
    return () => {
      alive = false;
    };
  }, [activeUnit.id]);

  const activeExercise = useMemo(() => {
    if (!unitExercises.length) return null;
    if (paramExerciseId) {
      const exact = unitExercises.find((ex) => ex.id === paramExerciseId);
      if (exact) return exact;
    }
    return unitExercises[0] || null;
  }, [unitExercises, paramExerciseId]);

  const activeCatalogMeta = useMemo(() => {
    if (!activeExercise) return null;
    return unitCatalog.find((c) => c.id === activeExercise.id) || null;
  }, [unitCatalog, activeExercise]);

  useEffect(() => {
    if (!activeCatalogMeta) return;
    if (lessonFilter !== "ALL" && getFilterBucket(activeCatalogMeta) !== lessonFilter) {
      setLessonFilter(getFilterBucket(activeCatalogMeta));
    }
  }, [activeCatalogMeta?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredCatalog = useMemo(() => {
    if (lessonFilter === "ALL") return unitCatalog;
    return unitCatalog.filter((c) => getFilterBucket(c) === lessonFilter);
  }, [unitCatalog, lessonFilter]);

  const activeIndexInUnit = useMemo(
    () => Math.max(0, unitCatalog.findIndex((ex) => ex.id === activeExercise?.id)),
    [unitCatalog, activeExercise]
  );

  const isExamMode = useMemo(() => isMultiQuestionExercise(activeExercise), [activeExercise]);

  // Legacy 3-step state + Exam MCQ state
  const [step, setStep] = useState(1);
  const [playCount, setPlayCount] = useState(0);
  const [selectedMainIdea, setSelectedMainIdea] = useState(null);
  const [blankAnswers, setBlankAnswers] = useState({});
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [restoredBanner, setRestoredBanner] = useState("");
  const [revealedHints, setRevealedHints] = useState({});
  const [result, setResult] = useState(null);
  const [focusedLineIdx, setFocusedLineIdx] = useState(null);

  const htmlAudioRef = useRef(null);
  const lineRefs = useRef({});
  const advanceTimerRef = useRef(null);
  const blankInputRefs = useRef({});
  const submittedRef = useRef(false);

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

  const stateRef = useRef({
    step: 1,
    playCount: 0,
    selectedMainIdea: null,
    blankAnswers: {},
    mcqAnswers: {},
    currentLineIndex: 0,
  });
  stateRef.current = {
    step,
    playCount,
    selectedMainIdea,
    blankAnswers,
    mcqAnswers,
    currentLineIndex,
  };

  const clearPendingAdvance = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  // Hydrate saved draft
  useEffect(() => {
    clearPendingAdvance();
    stopSpeech();
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current.currentTime = 0;
    }
    submittedRef.current = false;
    setRevealedHints({});
    setResult(null);
    setRestoredBanner("");
    setFocusedLineIdx(null);

    if (!isReviewMode && activeExercise?.id) {
      const latest = loadComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS);
      setProgress(latest);
      const draft = latest?.[activeExercise.id]?.draft;
      if (draft) {
        if (isMultiQuestionExercise(activeExercise)) {
          const restoredAns =
            draft.answers && typeof draft.answers === "object" ? draft.answers : {};
          const count = Object.values(restoredAns).filter(
            (v) => v !== null && v !== undefined && v !== ""
          ).length;
          setStep(1);
          setPlayCount(Number(draft.playCount) || 0);
          setMcqAnswers(restoredAns);
          setSelectedMainIdea(null);
          setBlankAnswers({});
          setCurrentLineIndex(Number(draft.currentLineIndex) || 0);
          if (isResumeVisit || count > 0) {
            setRestoredBanner(
              `Đã khôi phục ${count}/${activeExercise.questions.length} câu đã chọn`
            );
          }
          return;
        }
        const totalLines = (activeExercise.lines || []).length || 1;
        const safeLine = Math.min(totalLines - 1, Math.max(0, Number(draft.currentLineIndex) || 0));
        setStep(draft.step === 2 ? 2 : 1);
        setPlayCount(Number(draft.playCount) || 0);
        setSelectedMainIdea(draft.selectedMainIdea ?? null);
        setBlankAnswers(
          draft.blankAnswers && typeof draft.blankAnswers === "object" ? draft.blankAnswers : {}
        );
        setMcqAnswers({});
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
    setMcqAnswers({});
    setCurrentLineIndex(0);
  }, [activeExercise?.id, isReviewMode, isResumeVisit, storageRevision, clearPendingAdvance, stopSpeech]);

  const persistListeningDraft = useCallback(
    (patch = {}) => {
      if (isReviewMode || !activeExercise?.id) return;
      const now = Date.now();
      const cur = stateRef.current;
      const nextDraft = isMultiQuestionExercise(activeExercise)
        ? {
            playCount: patch.playCount ?? cur.playCount,
            answers: patch.answers ?? cur.mcqAnswers,
            currentLineIndex:
              patch.currentLineIndex !== undefined ? patch.currentLineIndex : cur.currentLineIndex,
            updatedAt: now,
          }
        : {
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

  useEffect(() => {
    if (htmlAudioRef.current) {
      htmlAudioRef.current.playbackRate = playRate;
    }
  }, [playRate]);

  const unitStats = useMemo(
    () => getUnitCompletionStats(LISTENING_CATALOG, progress, activeUnit.id),
    [progress, activeUnit.id]
  );
  const overallStats = useMemo(
    () => getUnitCompletionStats(LISTENING_CATALOG, progress, "ALL"),
    [progress]
  );

  const blankLineIndices = useMemo(() => {
    if (!activeExercise || isExamMode) return [];
    const list = [];
    (activeExercise.lines || []).forEach((ln, idx) => {
      if (ln.blank) list.push(idx);
    });
    return list;
  }, [activeExercise, isExamMode]);

  const evidenceLineMap = useMemo(() => {
    const map = new Map();
    if (!isExamMode || !activeExercise) return map;
    activeExercise.questions.forEach((q, idx) => {
      const li = q.evidenceLineIndex;
      if (Number.isInteger(li)) {
        const prev = map.get(li) || [];
        prev.push(idx + 1);
        map.set(li, prev);
      }
    });
    return map;
  }, [activeExercise, isExamMode]);

  const goToExercise = useCallback(
    (unitId, exerciseId) => {
      navigate(`/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(exerciseId)}`);
    },
    [navigate]
  );

  const handleUnitChange = (nextUnitId) => {
    const list = getListeningCatalogByUnit(nextUnitId);
    setLessonFilter("ALL");
    if (list.length) goToExercise(nextUnitId, list[0].id);
  };

  const handlePlayFull = (startIndex = 0) => {
    if (!activeExercise) return;
    if (sequenceState.playing && startIndex === 0) {
      stopSpeech();
      return;
    }
    const nextPlayCount = startIndex === 0 ? playCount + 1 : playCount;
    if (startIndex === 0) {
      setPlayCount(nextPlayCount);
      if (!result) {
        persistListeningDraft({ playCount: nextPlayCount });
      }
    }
    speakSequence(activeExercise.lines, {
      rateOverride: playRate,
      speakers: activeExercise.speakers || null,
      startIndex,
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
    if (activeExercise?.speakers && typeof lineIdx === "number") {
      // Play single line with speaker profile via speakSequence on 1-element slice or direct speakText
      speakText(line.text, { rate: playRate });
      return;
    }
    speakText(line.text, { rate: playRate });
  };

  const handleJumpEvidenceLine = (lineIdx) => {
    if (!activeExercise?.lines?.[lineIdx]) return;
    setFocusedLineIdx(lineIdx);
    const el = lineRefs.current[lineIdx];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    speakText(activeExercise.lines[lineIdx].text, { rate: playRate });
  };

  const handleToggleSaveVocab = useCallback(
    (kv) => {
      if (!kv) return;
      const term = kv.phrase || kv.term;
      const res = toggleSaveReadingVocab(personalDecks, {
        term,
        meaning: kv.meaning,
        pos: kv.pos || "",
        example: kv.note || "",
        unitId: activeUnit.id,
        unitTitle: activeUnit.displayTitle || activeUnit.title,
        lessonTag: activeExercise?.lessonTag || "",
        readingTitle: activeExercise?.title || "",
      });
      if (res.changed) {
        savePersonalDecks(res.nextDecks);
        showToast(res.saved ? `Đã lưu "${term}" vào sổ từ cá nhân.` : `Đã bỏ lưu "${term}".`);
      }
    },
    [personalDecks, savePersonalDecks, showToast, activeUnit, activeExercise]
  );

  // Legacy Step 1 -> Step 2 auto-advance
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

  const handleSelectMcq = useCallback(
    (qIdx, optIdx) => {
      if (result) return;
      setMcqAnswers((prev) => {
        const next = { ...prev, [qIdx]: optIdx };
        persistListeningDraft({ answers: next });
        return next;
      });
    },
    [result, persistListeningDraft]
  );

  useEffect(() => {
    if (isExamMode) return undefined;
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
  }, [isExamMode, step, result, activeExercise, handlePickMainIdea]);

  useEffect(() => {
    if (!isExamMode && step === 2 && !result && blankLineIndices.length > 0) {
      const targetIdx = blankLineIndices.includes(currentLineIndex)
        ? currentLineIndex
        : blankLineIndices[0];
      requestAnimationFrame(() =>
        blankInputRefs.current[targetIdx]?.focus({ preventScroll: true })
      );
    }
  }, [isExamMode, step, result, blankLineIndices, activeExercise?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmitLegacy = useCallback(() => {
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
  }, [activeExercise, selectedMainIdea, blankAnswers, result, isReviewMode, clearPendingAdvance, stopSpeech]);

  const handleSubmitMcq = useCallback(() => {
    if (!activeExercise || !isExamMode || result || submittedRef.current) return;
    submittedRef.current = true;
    stopSpeech();
    const graded = gradeMultiQuestionExercise(activeExercise, mcqAnswers);
    const now = Date.now();

    setResult(graded);
    setStep(2);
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
          wrongQuestions: graded.wrongQuestionIndices,
          wrongLines: [],
          wrongMainIdea: false,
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
  }, [activeExercise, isExamMode, mcqAnswers, result, isReviewMode, stopSpeech]);

  const handleReset = () => {
    clearPendingAdvance();
    stopSpeech();
    submittedRef.current = false;
    setStep(1);
    setSelectedMainIdea(null);
    setBlankAnswers({});
    setMcqAnswers({});
    setRevealedHints({});
    setFocusedLineIdx(null);
    setResult(null);
  };

  const handleNextExercise = () => {
    if (activeIndexInUnit < unitCatalog.length - 1) {
      goToExercise(activeUnit.id, unitCatalog[activeIndexInUnit + 1].id);
      return;
    }
    const curUnitIdx = ENT503_UNITS.findIndex((u) => u.id === activeUnit.id);
    const nextUnit = ENT503_UNITS[(curUnitIdx + 1) % ENT503_UNITS.length];
    const nextList = getListeningCatalogByUnit(nextUnit.id);
    if (nextList.length) goToExercise(nextUnit.id, nextList[0].id);
  };

  const filledBlanksCount = blankLineIndices.filter(
    (idx) => String(blankAnswers[idx] || "").trim().length > 0
  ).length;
  const totalMcq = isExamMode ? activeExercise.questions.length : 0;
  const answeredMcqCount = isExamMode
    ? Object.values(mcqAnswers).filter((v) => v !== null && v !== undefined && v !== "").length
    : 0;
  const resultMap = new Map((result?.blankResults || []).map((r) => [r.lineIndex, r]));
  const isPlayingFull = sequenceState.playing;
  const playPct =
    isPlayingFull && activeExercise?.lines?.length
      ? Math.round(((sequenceState.index + 1) / activeExercise.lines.length) * 100)
      : 0;
  const prevRecord = activeExercise ? progress[activeExercise.id] || null : null;
  const prevWrongLines = Array.isArray(prevRecord?.wrongLines) ? prevRecord.wrongLines : [];
  const prevWrongQuestions = Array.isArray(prevRecord?.wrongQuestions)
    ? prevRecord.wrongQuestions
    : [];

  const levelInfo = LEVEL_META[activeCatalogMeta?.level || activeExercise?.level || "quick"];

  let quickCounter = 0;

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
            {focusWrong && (prevWrongQuestions.length || prevWrongLines.length || prevRecord?.wrongMainIdea)
              ? `. Lần trước cần xem lại: ${[
                  ...prevWrongQuestions.map((i) => `Câu ${i + 1}`),
                  prevRecord?.wrongMainIdea ? "Ý chính" : null,
                  ...prevWrongLines.map((i) => `Dòng ${i + 1}`),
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
            <strong>{restoredBanner}</strong> — tiếp tục nghe và hoàn thiện bài làm của bạn.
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
            <h1 className="vq-comp-header__title">
              {activeExercise?.title || "Đang tải bài nghe…"}
            </h1>
            <p className="vq-comp-header__sub">{activeExercise?.lessonTag || activeUnit.displayTitle}</p>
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
                const st = getUnitCompletionStats(LISTENING_CATALOG, progress, u.id);
                return (
                  <option key={u.id} value={u.id}>
                    {u.displayTitle} ({st.completedCount}/{st.total} bài)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="vq-comp-filter-row" role="group" aria-label="Lọc theo Lesson">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.id === "ALL"
                  ? unitCatalog.length
                  : unitCatalog.filter((c) => getFilterBucket(c) === tab.id).length;
              if (tab.id !== "ALL" && count === 0) return null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`vq-filter-chip ${lessonFilter === tab.id ? "is-active" : ""}`}
                  aria-pressed={lessonFilter === tab.id}
                  onClick={() => setLessonFilter(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className="vq-filter-chip__cnt">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="vq-comp-pills" role="tablist" aria-label="Danh sách bài nghe trong Unit">
          {filteredCatalog.map((item) => {
            if (item.isLegacy || item.category === "quick") quickCounter++;
            const rec = progress[item.id];
            const isCurrent = item.id === activeExercise?.id;
            const label = formatPillLabel(item, quickCounter);
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                title={`${item.title} (${item.questionCount} câu · ~${formatTimeSec(item.estimatedDurationSec)})`}
                aria-selected={isCurrent}
                className={`vq-comp-pill ${isCurrent ? "is-active" : ""} ${
                  rec?.allCorrect ? "is-perfect" : rec?.completed ? "is-done" : ""
                }`}
                onClick={() => goToExercise(activeUnit.id, item.id)}
              >
                <span>{label}</span>
                {rec?.completed ? <IconCheck size={14} /> : null}
              </button>
            );
          })}
        </div>
      </section>

      {loadingUnit || !activeExercise ? (
        <div className="vq-question-card" role="status">
          <span>Đang tải ngân hàng bài nghe {activeUnit.displayTitle}…</span>
        </div>
      ) : (
        <>
          {/* Stepper: 2-Step for Exam Mode vs 3-Step for Legacy Cloze Mode */}
          {isExamMode ? (
            <nav
              className="vq-listen-stepper vq-listen-stepper--two"
              aria-label="Các bước luyện nghe"
            >
              <div
                className={`vq-listen-stepper__step ${!result ? "is-current" : "is-done"}`}
              >
                <span className="vq-listen-stepper__num">1</span>
                <span>Nghe &amp; Trả lời {totalMcq} câu A–D</span>
              </div>
              <div
                className={`vq-listen-stepper__step ${result ? "is-current is-done" : "is-locked"}`}
              >
                <span className="vq-listen-stepper__num">2</span>
                <span>Kết quả, Giải thích &amp; Lời thoại</span>
              </div>
            </nav>
          ) : (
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

              <div
                className={`vq-listen-stepper__step ${step === 3 ? "is-current is-done" : "is-locked"}`}
              >
                <span className="vq-listen-stepper__num">3</span>
                <span>Đối chiếu lời thoại</span>
              </div>
            </nav>
          )}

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

            {isExamMode ? (
              <div className="vq-meta-strip">
                {levelInfo ? (
                  <span className={`vq-badge ${levelInfo.badge}`}>{levelInfo.label}</span>
                ) : null}
                {activeExercise.format ? (
                  <span className="vq-badge">{activeExercise.format}</span>
                ) : null}
                {activeCatalogMeta?.estimatedDurationSec ? (
                  <span className="vq-badge">
                    ~{formatTimeSec(activeCatalogMeta.estimatedDurationSec)}
                  </span>
                ) : null}
                {Array.isArray(activeExercise.speakers) && activeExercise.speakers.length ? (
                  <span className="vq-badge">
                    {activeExercise.speakers.length} người nói (
                    {activeExercise.speakers.map((s) => s.name).join(", ")})
                  </span>
                ) : null}
              </div>
            ) : null}

            {activeExercise.audioMode === "url" && activeExercise.audioUrl ? (
              <audio
                ref={htmlAudioRef}
                controls
                preload="none"
                src={activeExercise.audioUrl}
                style={{ width: "100%" }}
              />
            ) : null}

            <div className="vq-audio-deck__controls">
              <button
                type="button"
                className="vq-btn vq-btn--primary"
                onClick={() => handlePlayFull(0)}
              >
                {isPlayingFull ? <IconStop size={16} /> : <IconPlay size={16} />}
                <span>
                  {isPlayingFull
                    ? `Dừng phát (Lượt ${sequenceState.index + 1}/${activeExercise.lines.length})`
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

          {/* ===================== UPGRADED MULTI-QUESTION EXAM FLOW ===================== */}
          {isExamMode ? (
            !result ? (
              <div className="vq-stack">
                <section className="vq-question-card">
                  <div className="vq-question-card__head">
                    <span className="vq-kicker">
                      Bước 1 · Nghe âm thanh và chọn đáp án đúng nhất ({answeredMcqCount}/{totalMcq})
                    </span>
                    <span style={{ fontSize: 13, color: "var(--vq-muted)" }}>
                      Đọc trước câu hỏi trước khi bấm nghe để bắt từ khóa và bẫy đổi ý.
                    </span>
                  </div>
                </section>

                {activeExercise.questions.map((q, qIdx) => {
                  const picked = mcqAnswers[qIdx];
                  const wasWrongBefore = focusWrong && prevWrongQuestions.includes(qIdx);
                  return (
                    <section key={q.id || qIdx} className="vq-question-card vq-mcq-card">
                      <div className="vq-question-card__head">
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <span className="vq-kicker">Câu {qIdx + 1}/{totalMcq}</span>
                          {q.type ? <span className="vq-badge">{q.type}</span> : null}
                          {wasWrongBefore ? (
                            <span className="vq-badge vq-badge--warn">Câu cần ôn</span>
                          ) : null}
                        </div>
                      </div>

                      <h2 className="vq-comp-question-title" lang="en">{q.prompt}</h2>

                      <div className="vq-options-list">
                        {q.options.map((opt, optIdx) => (
                          <button
                            key={optIdx}
                            type="button"
                            className={`vq-option-btn ${picked === optIdx ? "is-selected" : ""}`}
                            aria-pressed={picked === optIdx}
                            onClick={() => handleSelectMcq(qIdx, optIdx)}
                          >
                            <span className="vq-option-btn__num">{OPTION_LETTERS[optIdx]}</span>
                            <span lang="en">{opt}</span>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}

                <section className="vq-question-card">
                  <div className="vq-comp-actions">
                    <button
                      type="button"
                      className="vq-btn vq-btn--primary"
                      disabled={answeredMcqCount < totalMcq}
                      onClick={handleSubmitMcq}
                    >
                      {answeredMcqCount === totalMcq
                        ? "Kiểm tra & mở lời thoại đối chiếu"
                        : `Chọn đủ đáp án (${answeredMcqCount}/${totalMcq})`}
                    </button>
                  </div>
                </section>
              </div>
            ) : (
              /* Exam Listening Results + Detailed Explanations + Key Vocab + Full Unlocked Transcript */
              <div className="vq-stack">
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
                            ? `Hoàn hảo! Bạn trả lời đúng ${result.score}/${result.maxScore} câu (${result.scorePct}%).`
                            : `Đạt ${result.score}/${result.maxScore} câu (${result.scorePct}%) — xem phân tích đáp án và nghe lại câu bằng chứng bên dưới.`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="vq-summary-grid">
                    <div className="vq-metric-box">
                      <span>Số câu đúng</span>
                      <strong>
                        {result.score}/{result.maxScore}
                      </strong>
                    </div>
                    <div className="vq-metric-box">
                      <span>Tỉ lệ chính xác</span>
                      <strong>{result.scorePct}%</strong>
                    </div>
                    <div className="vq-metric-box">
                      <span>Số lần nghe</span>
                      <strong>{Math.max(1, playCount)} lần</strong>
                    </div>
                  </div>

                  <div className="vq-comp-actions">
                    <button type="button" className="vq-btn" onClick={handleReset}>
                      Làm lại bài này
                    </button>
                    <button
                      type="button"
                      className="vq-btn vq-btn--primary"
                      onClick={handleNextExercise}
                    >
                      {activeIndexInUnit < unitCatalog.length - 1
                        ? "Bài nghe tiếp theo →"
                        : "Sang Unit tiếp theo →"}
                    </button>
                  </div>
                </section>

                {/* Detailed Question-by-Question Review */}
                {activeExercise.questions.map((q, qIdx) => {
                  const qRes = result.results[qIdx];
                  const evLine = activeExercise.lines[q.evidenceLineIndex];
                  return (
                    <section key={q.id || qIdx} className="vq-question-card vq-mcq-card">
                      <div className="vq-question-card__head">
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <span className="vq-kicker">Câu {qIdx + 1}/{totalMcq}</span>
                          {q.type ? <span className="vq-badge">{q.type}</span> : null}
                        </div>
                        <span className={`vq-badge ${qRes?.isCorrect ? "vq-badge--ok" : "vq-badge--err"}`}>
                          {qRes?.isCorrect ? "Đúng" : `Đáp án ${OPTION_LETTERS[q.correctIndex]}`}
                        </span>
                      </div>

                      <h2 className="vq-comp-question-title" lang="en">{q.prompt}</h2>

                      <div className="vq-options-list">
                        {q.options.map((opt, optIdx) => {
                          let cls = "vq-option-btn";
                          if (optIdx === q.correctIndex) cls += " is-correct";
                          else if (qRes?.selectedIndex === optIdx) cls += " is-wrong";
                          return (
                            <div key={optIdx} className={cls}>
                              <span className="vq-option-btn__num">{OPTION_LETTERS[optIdx]}</span>
                              <span lang="en">{opt}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="vq-exam-explain">
                        <p className="vq-exam-explain__main">
                          <strong>Giải thích:</strong> {q.explanationVi}
                        </p>

                        {evLine ? (
                          <div className="vq-exam-evidence">
                            <div className="vq-exam-evidence__head">
                              <strong>
                                Dẫn chứng · Lượt {q.evidenceLineIndex + 1} ({evLine.speaker} ·{" "}
                                {formatTimeSec(evLine.timeSec)}):
                              </strong>
                              <button
                                type="button"
                                className="vq-btn vq-btn--sm"
                                onClick={() => handleJumpEvidenceLine(q.evidenceLineIndex)}
                              >
                                <IconSpeaker size={14} />
                                <span>Nghe câu bằng chứng</span>
                              </button>
                            </div>
                            <blockquote lang="en">“{q.evidenceQuote}”</blockquote>
                          </div>
                        ) : null}

                        {Array.isArray(q.distractorAnalysis) && q.distractorAnalysis.length ? (
                          <ul className="vq-distractor-list">
                            {q.distractorAnalysis.map((note, dIdx) => (
                              <li key={dIdx} className={dIdx === q.correctIndex ? "is-key" : ""}>
                                <span className="vq-distractor-letter">{OPTION_LETTERS[dIdx]}</span>
                                <span>{note}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {Array.isArray(q.keywords) && q.keywords.length ? (
                          <div className="vq-keyword-chips">
                            {q.keywords.map((kw, kIdx) => (
                              <span key={kIdx} className="vq-keyword-chip">
                                <strong lang="en">{kw.text}</strong>
                                {kw.paraphrase ? (
                                  <>
                                    {" ≈ "}
                                    <em lang="en">{kw.paraphrase}</em>
                                  </>
                                ) : null}
                                {kw.meaningVi ? ` (${kw.meaningVi})` : ""}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </section>
                  );
                })}

                {/* Key Vocabulary Panel with Audio & Save */}
                {Array.isArray(activeExercise.keyVocab) && activeExercise.keyVocab.length ? (
                  <section className="vq-question-card" aria-label="Từ vựng trọng tâm trong bài nghe">
                    <span className="vq-kicker">Từ vựng &amp; cụm từ trọng tâm Summit 2</span>
                    <div className="vq-keyvocab-grid">
                      {activeExercise.keyVocab.map((kv, idx) => {
                        const isSaved = Boolean(findSavedVocabEntry(personalDecks, kv.phrase));
                        return (
                          <div key={idx} className="vq-keyvocab-item">
                            <div className="vq-keyvocab-item__head">
                              <div>
                                <strong lang="en">{kv.phrase}</strong>
                                {kv.pos ? <span className="vq-term-row__pos"> {kv.pos}</span> : null}
                              </div>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  type="button"
                                  className="vq-btn vq-btn--sm vq-btn--icon"
                                  aria-label={`Nghe ${kv.phrase}`}
                                  onClick={() => speakText(kv.phrase)}
                                >
                                  <IconSpeaker size={14} />
                                </button>
                                <button
                                  type="button"
                                  className={`vq-btn vq-btn--sm ${isSaved ? "is-active" : ""}`}
                                  onClick={() => handleToggleSaveVocab(kv)}
                                >
                                  {isSaved ? "Đã lưu" : "Lưu từ"}
                                </button>
                              </div>
                            </div>
                            <div className="vq-keyvocab-item__meaning">{kv.meaning}</div>
                            {kv.note ? <p className="vq-keyvocab-item__note">{kv.note}</p> : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {/* Full Unlocked Transcript */}
                <section className="vq-transcript-card" aria-label="Lời thoại đầy đủ để đối chiếu">
                  <div className="vq-transcript-card__head">
                    <div>
                      <span className="vq-kicker">Lời thoại đầy đủ &amp; bản dịch đối chiếu</span>
                      <h2 style={{ fontSize: 19, marginTop: 3 }}>
                        Bôi đen từ để dịch nhanh · Bấm loa để nghe từng lượt nói
                      </h2>
                    </div>
                    <button type="button" className="vq-btn vq-btn--sm" onClick={() => handlePlayFull(0)}>
                      {isPlayingFull ? <IconStop size={15} /> : <IconPlay size={15} />}
                      <span>{isPlayingFull ? "Dừng phát" : "Nghe cùng lời thoại"}</span>
                    </button>
                  </div>

                  {activeExercise.sourceNote ? (
                    <p className="vq-source-note">{activeExercise.sourceNote}</p>
                  ) : null}

                  <div className="vq-transcript-list">
                    {activeExercise.lines.map((line, idx) => {
                      const isSpeakingNow = isPlayingFull && sequenceState.index === idx;
                      const linkedQs = evidenceLineMap.get(idx) || [];
                      const isFocused = focusedLineIdx === idx;

                      return (
                        <div
                          key={idx}
                          ref={(el) => {
                            lineRefs.current[idx] = el;
                          }}
                          data-sentence-index={idx}
                          className={`vq-transcript-row ${isSpeakingNow ? "is-speaking" : ""} ${
                            isFocused ? "is-evidence-focus" : ""
                          }`}
                        >
                          <div className="vq-transcript-row__body">
                            <div className="vq-transcript-row__meta">
                              <span className="vq-badge">
                                {formatTimeSec(line.timeSec)} · {line.speaker}
                              </span>
                              {linkedQs.length ? (
                                <span className="vq-badge vq-badge--ok">
                                  Dẫn chứng Câu {linkedQs.join(", ")}
                                </span>
                              ) : null}
                            </div>

                            <p className="vq-transcript-row__en" lang="en" data-sentence-content="1">
                              {line.text}
                            </p>
                            <p className="vq-transcript-row__vi">{line.vi}</p>
                          </div>

                          <button
                            type="button"
                            className="vq-btn vq-btn--sm vq-btn--icon"
                            aria-label={`Nghe lại lượt ${idx + 1}`}
                            onClick={() => handlePlayLine(line, idx)}
                          >
                            <IconSpeaker size={16} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )
          ) : (
            /* ===================== LEGACY 3-STEP CLOZE FLOW (u01-l1..u10-l6) ===================== */
            <>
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

              {step === 2 && !result ? (
                <section
                  className="vq-question-card"
                  aria-label="Bước 2: Nghe từng câu và điền từ còn thiếu"
                >
                  <div className="vq-question-card__head">
                    <div>
                      <span className="vq-kicker">
                        Bước 2 · Nghe lại từng câu để điền từ còn thiếu
                      </span>
                      <p className="vq-comp-hint" style={{ marginTop: 4 }}>
                        Bấm nút <strong>Nghe câu</strong> trên từng dòng rồi điền cụm từ còn thiếu (
                        {filledBlanksCount}/{blankLineIndices.length} câu đã điền). Lời thoại đầy
                        đủ chỉ mở sau khi bạn nộp bài.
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
                            <div
                              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}
                            >
                              <span className="vq-badge vq-badge--accent">
                                Câu {lineIdx + 1}/{activeExercise.lines.length}
                                {line.speaker && line.speaker !== "Narrator"
                                  ? ` · ${line.speaker}`
                                  : ""}
                              </span>
                              {isFocusedLine ? (
                                <span className="vq-badge vq-badge--ok">Đang chọn</span>
                              ) : null}
                              {wasWrongBefore ? (
                                <span className="vq-badge vq-badge--warn">Câu cần ôn</span>
                              ) : null}
                              <span className="vq-cloze-item__hint">
                                Gợi ý nghĩa: {line.blank.hint}
                              </span>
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
                                  setRevealedHints((prev) => ({
                                    ...prev,
                                    [lineIdx]: !prev[lineIdx],
                                  }))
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
                                    handleSubmitLegacy();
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
                      onClick={handleSubmitLegacy}
                    >
                      Kiểm tra &amp; mở lời thoại đối chiếu
                    </button>
                  </div>
                </section>
              ) : null}

              {step === 3 && result ? (
                <div className="vq-stack">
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
                      <button
                        type="button"
                        className="vq-btn vq-btn--primary"
                        onClick={handleNextExercise}
                      >
                        {activeIndexInUnit < unitCatalog.length - 1
                          ? "Bài nghe tiếp theo →"
                          : "Sang Unit tiếp theo →"}
                      </button>
                    </div>
                  </section>

                  <section className="vq-transcript-card" aria-label="Lời thoại đầy đủ để đối chiếu">
                    <div className="vq-transcript-card__head">
                      <div>
                        <span className="vq-kicker">Lời thoại đầy đủ &amp; bản dịch đối chiếu</span>
                        <h2 style={{ fontSize: 19, marginTop: 3 }}>
                          Nghe lại từng câu và kiểm tra từ khóa
                        </h2>
                      </div>
                      <button
                        type="button"
                        className="vq-btn vq-btn--sm"
                        onClick={() => handlePlayFull(0)}
                      >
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
                                  {line.speaker && line.speaker !== "Narrator"
                                    ? ` · ${line.speaker}`
                                    : ""}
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
                              onClick={() => handlePlayLine(line, idx)}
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
            </>
          )}
        </>
      )}
    </div>
  );
}
