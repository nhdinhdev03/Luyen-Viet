import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_UNITS } from "../../data/summit-ent503.js";
import {
  READING_CATALOG,
  getReadingCatalogByUnit,
  loadReadingUnit,
} from "../../data/reading-ent503.js";
import {
  getReadingFlatSentences,
  getReadingParagraphs,
  getUnitCompletionStats,
  gradeMultiQuestionExercise,
  gradeReadingExercise,
  isMultiQuestionExercise,
  segmentSentenceWithPhrases,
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
import {
  IconCheck,
  IconCross,
  IconHighlighter,
  IconSliders,
  IconSpeaker,
  IconStop,
} from "../../components/Icons.jsx";
import {
  useHighlightContext,
  useHighlightTranslate,
} from "../../context/HighlightTranslateContext.jsx";

const OPTION_LETTERS = ["A", "B", "C", "D"];

const LEVEL_META = {
  foundation: { label: "Cơ bản (B2)", short: "Cơ bản", badge: "vq-badge--ok" },
  intermediate: { label: "Trung cấp (B2+)", short: "Trung cấp", badge: "vq-badge--accent" },
  exam: { label: "Luyện thi (C1)", short: "Luyện thi", badge: "vq-badge--warn" },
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

function buildVocabLookup(units) {
  const map = new Map();
  for (const u of units || []) {
    for (const sec of u.sections || []) {
      for (const item of sec.items || []) {
        map.set(item.id, item);
      }
    }
  }
  return map;
}

export default function ReadingPage() {
  const { unitId: paramUnitId, exerciseId: paramExerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { storageRevision, personalDecks, savePersonalDecks, showToast } = useApp();
  const { speakText, speakSequence, sequenceState, stopSpeech } = useAudio();
  const { htPrefs, updateHtPrefs, selection, clearSelection, shouldSuppressClick } =
    useHighlightTranslate();

  const submittedRef = useRef(false);
  const evidenceClickTimerRef = useRef(null);
  const paragraphRefs = useRef({});

  const [htSettingsOpen, setHtSettingsOpen] = useState(false);
  const [lessonFilter, setLessonFilter] = useState("ALL");
  const [unitPassages, setUnitPassages] = useState([]);
  const [loadingUnit, setLoadingUnit] = useState(true);

  const isReviewMode = searchParams.get("mode") === "review";
  const focusWrong = searchParams.get("focus") === "wrong";

  const [progress, setProgress] = useState(() =>
    loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS)
  );

  const vocabById = useMemo(() => buildVocabLookup(ENT503_UNITS), []);

  const activeUnit = useMemo(() => {
    const found = ENT503_UNITS.find((u) => u.id === paramUnitId);
    return found || ENT503_UNITS[0];
  }, [paramUnitId]);

  const unitCatalog = useMemo(() => getReadingCatalogByUnit(activeUnit.id), [activeUnit.id]);

  // Lazy-load the active Unit's full Reading bank on demand
  useEffect(() => {
    let alive = true;
    setLoadingUnit(true);
    loadReadingUnit(activeUnit.id).then((items) => {
      if (!alive) return;
      setUnitPassages(items);
      setLoadingUnit(false);
    });
    return () => {
      alive = false;
    };
  }, [activeUnit.id]);

  const activeExercise = useMemo(() => {
    if (!unitPassages.length) return null;
    if (paramExerciseId) {
      const exact = unitPassages.find((p) => p.id === paramExerciseId);
      if (exact) return exact;
    }
    return unitPassages[0] || null;
  }, [unitPassages, paramExerciseId]);

  const activeCatalogMeta = useMemo(() => {
    if (!activeExercise) return null;
    return unitCatalog.find((c) => c.id === activeExercise.id) || null;
  }, [unitCatalog, activeExercise]);

  // Ensure filter tab displays the currently selected exercise when navigated directly via URL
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
    () => Math.max(0, unitCatalog.findIndex((p) => p.id === activeExercise?.id)),
    [unitCatalog, activeExercise]
  );

  const isExamMode = useMemo(() => isMultiQuestionExercise(activeExercise), [activeExercise]);

  // Legacy 2-step state
  const [selectedMainIdea, setSelectedMainIdea] = useState(null);
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  // Multi-question state
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [focusedParagraphIdx, setFocusedParagraphIdx] = useState(null);
  const [focusedQuote, setFocusedQuote] = useState("");
  // Shared state
  const [result, setResult] = useState(null);
  const [activePhrase, setActivePhrase] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);

  const paragraphs = useMemo(() => getReadingParagraphs(activeExercise), [activeExercise]);
  const flatSentences = useMemo(() => getReadingFlatSentences(activeExercise), [activeExercise]);

  // Register Reading passage context for the global Highlight-to-Translate popup
  useHighlightContext({
    unitId: activeUnit.id,
    unitTitle: activeUnit.displayTitle || activeUnit.title,
    lessonTag: activeExercise?.lessonTag || "",
    exerciseId: activeExercise?.id || "",
    readingTitle: activeExercise?.title || "",
    passagePhrases: activeExercise?.phrases || [],
    sentences: flatSentences.length ? flatSentences : null,
    resetKey: `${activeUnit.id}:${activeExercise?.id || ""}`,
  });

  useEffect(() => {
    if (selection) {
      clearTimeout(evidenceClickTimerRef.current);
      setActivePhrase(null);
    }
  }, [selection]);

  useEffect(() => {
    return () => clearTimeout(evidenceClickTimerRef.current);
  }, []);

  // Hydrate saved draft for main mode (without mutating main drafts during ?mode=review)
  useEffect(() => {
    stopSpeech();
    submittedRef.current = false;
    setResult(null);
    setActivePhrase(null);
    setShowTranslation(false);
    setFocusedParagraphIdx(null);
    setFocusedQuote("");

    if (!isReviewMode && activeExercise?.id) {
      const latest = loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS);
      setProgress(latest);
      const draft = latest?.[activeExercise.id]?.draft;
      if (draft) {
        if (isMultiQuestionExercise(activeExercise)) {
          setMcqAnswers(draft.answers && typeof draft.answers === "object" ? draft.answers : {});
          setSelectedMainIdea(null);
          setSelectedEvidence(null);
          return;
        }
        setSelectedMainIdea(draft.selectedMainIdea ?? null);
        setSelectedEvidence(draft.selectedEvidence ?? null);
        setMcqAnswers({});
        return;
      }
    } else if (storageRevision > 0) {
      setProgress(loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS));
    }
    setSelectedMainIdea(null);
    setSelectedEvidence(null);
    setMcqAnswers({});
  }, [activeExercise?.id, isReviewMode, storageRevision, stopSpeech]);

  const persistLegacyDraft = useCallback(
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

  const persistMcqDraft = useCallback(
    (nextAnswers) => {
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
              answers: nextAnswers,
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
      persistLegacyDraft(optionIdx, selectedEvidence, 2);
    },
    [result, selectedEvidence, persistLegacyDraft]
  );

  const handleSelectEvidence = useCallback(
    (sentenceIdx) => {
      if (result) return;
      setSelectedEvidence(sentenceIdx);
      persistLegacyDraft(selectedMainIdea, sentenceIdx, selectedMainIdea === null ? 1 : 2);
    },
    [result, selectedMainIdea, persistLegacyDraft]
  );

  const handleSelectMcq = useCallback(
    (qIdx, optIdx) => {
      if (result) return;
      setMcqAnswers((prev) => {
        const next = { ...prev, [qIdx]: optIdx };
        persistMcqDraft(next);
        return next;
      });
    },
    [result, persistMcqDraft]
  );

  const unitStats = useMemo(
    () => getUnitCompletionStats(READING_CATALOG, progress, activeUnit.id),
    [progress, activeUnit.id]
  );
  const overallStats = useMemo(
    () => getUnitCompletionStats(READING_CATALOG, progress, "ALL"),
    [progress]
  );

  const segmentedParagraphs = useMemo(() => {
    if (!activeExercise) return [];
    let globalIdx = 0;
    return paragraphs.map((par) => ({
      label: par.label,
      items: par.sentences.map((s) => {
        const idx = globalIdx++;
        return {
          globalIdx: idx,
          raw: s,
          segments: segmentSentenceWithPhrases(s, activeExercise.phrases || []),
        };
      }),
    }));
  }, [activeExercise, paragraphs]);

  const linkedVocabItems = useMemo(() => {
    if (!Array.isArray(activeExercise?.vocabIds)) return [];
    const out = [];
    const seen = new Set();
    for (const vid of activeExercise.vocabIds) {
      if (seen.has(vid)) continue;
      seen.add(vid);
      const item = vocabById.get(vid);
      if (item) out.push(item);
    }
    return out;
  }, [activeExercise, vocabById]);

  const goToExercise = useCallback(
    (unitId, exerciseId) => {
      navigate(`/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(exerciseId)}`);
    },
    [navigate]
  );

  const handleUnitChange = (nextUnitId) => {
    const list = getReadingCatalogByUnit(nextUnitId);
    setLessonFilter("ALL");
    if (list.length) {
      goToExercise(nextUnitId, list[0].id);
    }
  };

  const handleToggleSavePhrase = useCallback(
    (phraseObj) => {
      if (!phraseObj) return;
      const term = phraseObj.phrase || phraseObj.term;
      const meaning = phraseObj.meaning;
      const res = toggleSaveReadingVocab(personalDecks, {
        term,
        meaning,
        pos: phraseObj.pos || "",
        example: phraseObj.contextNote || phraseObj.example || "",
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

  const handleCheckLegacy = useCallback(() => {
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
  }, [activeExercise, selectedMainIdea, selectedEvidence, result, isReviewMode]);

  const handleCheckMcq = useCallback(() => {
    if (!activeExercise || !isExamMode || result || submittedRef.current) return;
    submittedRef.current = true;
    const graded = gradeMultiQuestionExercise(activeExercise, mcqAnswers);
    setResult(graded);
    const now = Date.now();
    const wrongItems = graded.wrongQuestionIndices.map((idx) => `q${idx + 1}`);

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
  }, [activeExercise, isExamMode, mcqAnswers, result, isReviewMode]);

  const handleReset = () => {
    submittedRef.current = false;
    setSelectedMainIdea(null);
    setSelectedEvidence(null);
    setMcqAnswers({});
    setFocusedParagraphIdx(null);
    setFocusedQuote("");
    setResult(null);
    setShowTranslation(false);
  };

  const handleNextExercise = () => {
    if (activeIndexInUnit < unitCatalog.length - 1) {
      goToExercise(activeUnit.id, unitCatalog[activeIndexInUnit + 1].id);
      return;
    }
    const curUnitIdx = ENT503_UNITS.findIndex((u) => u.id === activeUnit.id);
    const nextUnit = ENT503_UNITS[(curUnitIdx + 1) % ENT503_UNITS.length];
    const nextList = getReadingCatalogByUnit(nextUnit.id);
    if (nextList.length) goToExercise(nextUnit.id, nextList[0].id);
  };

  const handleFocusParagraphEvidence = (pIdx, quote) => {
    setFocusedParagraphIdx(pIdx);
    setFocusedQuote(quote || "");
    const el = paragraphRefs.current[pIdx];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  // Keyboard shortcuts 1-4 for legacy Main Idea mode
  useEffect(() => {
    if (isExamMode) return undefined;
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
  }, [isExamMode, result, activeExercise, handleSelectMainIdea]);

  const isPlayingPassage = sequenceState.playing;
  const totalQuestions = isExamMode ? activeExercise.questions.length : 2;
  const answeredMcqCount = isExamMode
    ? Object.values(mcqAnswers).filter((v) => v !== null && v !== undefined && v !== "").length
    : 0;
  const canCheckLegacy = selectedMainIdea !== null && selectedEvidence !== null;
  const canCheckMcq = isExamMode && answeredMcqCount === totalQuestions;

  const prevRecord = activeExercise ? progress[activeExercise.id] || null : null;
  const prevWrongLabels = (prevRecord?.wrongItems || []).map((k) => {
    if (k === "mainIdea") return "Ý chính";
    if (k === "evidence") return "Câu bằng chứng";
    if (/^q(\d+)$/i.test(k)) return `Câu ${k.slice(1)}`;
    return k;
  });

  const levelInfo = LEVEL_META[activeCatalogMeta?.level || activeExercise?.level || "quick"];
  const activePhraseSaved = activePhrase
    ? Boolean(findSavedVocabEntry(personalDecks, activePhrase.phrase || activePhrase.term))
    : false;

  // Quick-drill sequential numbering inside pills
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

      {/* Unit Selector & Lesson/Exercise Controls */}
      <section className="vq-comp-header" aria-label="Chọn Unit và bài đọc">
        <div className="vq-comp-header__top">
          <div>
            <span className="vq-kicker">Đọc hiểu Summit 2 – ENT503</span>
            <h1 className="vq-comp-header__title">
              {activeExercise?.title || "Đang tải bài đọc…"}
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
                const st = getUnitCompletionStats(READING_CATALOG, progress, u.id);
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

        <div className="vq-comp-pills" role="tablist" aria-label="Danh sách bài đọc trong Unit">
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
                title={`${item.title} (${item.questionCount} câu · ~${item.wordCount} từ)`}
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
          <span>Đang tải ngân hàng bài đọc {activeUnit.displayTitle}…</span>
        </div>
      ) : (
        /* Main Split Grid: Passage Paper + Interactive Questions */
        <div className="vq-comp-grid">
          {/* Left Column: Reading Passage + Contextual Phrases + Linked Summit 2 Vocab */}
          <article className="vq-passage-card">
            <div className="vq-passage-card__head">
              <div className="vq-passage-card__meta">
                <IconHighlighter size={16} />
                <span>
                  {isExamMode
                    ? "Bôi đen từ/cụm từ để dịch nhanh hoặc bấm vào cụm từ gạch chân để xem giải thích & lưu từ."
                    : "Bôi đen từ hoặc cụm từ để xem nghĩa. Bấm vào câu để chọn bằng chứng."}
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
                      speakSequence(flatSentences);
                    }
                  }}
                >
                  {isPlayingPassage ? <IconStop size={15} /> : <IconSpeaker size={16} />}
                  <span>{isPlayingPassage ? "Dừng đọc" : "Nghe đoạn"}</span>
                </button>
              </div>
            </div>

            {/* Metadata strip for upgraded exam passages */}
            {isExamMode ? (
              <div className="vq-meta-strip">
                {levelInfo ? (
                  <span className={`vq-badge ${levelInfo.badge}`}>{levelInfo.label}</span>
                ) : null}
                {activeExercise.genre ? (
                  <span className="vq-badge">{activeExercise.genre}</span>
                ) : null}
                {activeCatalogMeta?.wordCount ? (
                  <span className="vq-badge">~{activeCatalogMeta.wordCount} từ</span>
                ) : null}
                <span className="vq-badge">{totalQuestions} câu hỏi A–D</span>
                {Array.isArray(activeExercise.grammarFocus) && activeExercise.grammarFocus.length ? (
                  <span className="vq-badge vq-badge--accent">
                    Ngữ pháp: {activeExercise.grammarFocus[0]}
                  </span>
                ) : null}
              </div>
            ) : null}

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

            {/* Passage Body: Multi-paragraph (Exam Mode) vs Legacy Numbered Sentences */}
            {isExamMode ? (
              <div className="vq-passage-body vq-passage-body--multi" lang="en">
                {segmentedParagraphs.map((par, pIdx) => {
                  const isFocusedPar = focusedParagraphIdx === pIdx;
                  return (
                    <div
                      key={pIdx}
                      ref={(el) => {
                        paragraphRefs.current[pIdx] = el;
                      }}
                      className={`vq-paragraph-block ${isFocusedPar ? "is-evidence-focus" : ""}`}
                    >
                      <div className="vq-paragraph-block__head">
                        <span className="vq-paragraph-tag">
                          {par.label || `Đoạn ${pIdx + 1}`}
                        </span>
                        {isFocusedPar ? (
                          <span className="vq-badge vq-badge--ok">Đoạn chứa dẫn chứng</span>
                        ) : null}
                      </div>
                      <p className="vq-paragraph-text">
                        {par.items.map((item) => {
                          const isSpeakingNow =
                            isPlayingPassage && sequenceState.index === item.globalIdx;
                          const matchesQuote =
                            isFocusedPar &&
                            focusedQuote &&
                            item.raw.toLowerCase().includes(focusedQuote.toLowerCase().slice(0, 28));
                          return (
                            <span
                              key={item.globalIdx}
                              data-sentence-index={item.globalIdx}
                              data-sentence-content="1"
                              className={`vq-par-sentence ${isSpeakingNow ? "is-speaking" : ""} ${
                                matchesQuote ? "is-quote-match" : ""
                              }`}
                            >
                              {item.segments.map((seg, segIdx) => {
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
                              })}{" "}
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="vq-passage-body" lang="en">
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

                  const segs = segmentedParagraphs[0]?.items?.[sIdx]?.segments || [
                    { type: "text", text: sentence },
                  ];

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
                        {segs.map((seg, segIdx) => {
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
            )}

            {/* Quick Phrase Explorer Strip */}
            <div className="vq-phrase-strip">
              <span className="vq-phrase-strip__label">Cụm từ &amp; collocations trọng tâm:</span>
              <div className="vq-phrase-strip__chips">
                {(activeExercise.phrases || []).map((ph) => {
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

            {/* Linked Summit 2 Vocabulary Chips (by ID) */}
            {linkedVocabItems.length ? (
              <div className="vq-phrase-strip">
                <span className="vq-phrase-strip__label">
                  Từ vựng Summit 2 tích hợp ({linkedVocabItems.length} mục):
                </span>
                <div className="vq-phrase-strip__chips">
                  {linkedVocabItems.map((item) => {
                    const isOpen = activePhrase?.phrase === item.term;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`vq-phrase-chip vq-phrase-chip--vocab ${isOpen ? "is-active" : ""}`}
                        onClick={() =>
                          setActivePhrase((cur) =>
                            cur?.phrase === item.term
                              ? null
                              : {
                                  phrase: item.term,
                                  pos: item.pos,
                                  meaning: item.meaning,
                                  contextNote: item.example,
                                }
                          )
                        }
                      >
                        {item.term}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Contextual Phrase Definition Note Card with Audio & Save Vocab */}
            {activePhrase ? (
              <div className="vq-context-note" role="region" aria-label="Nghĩa cụm từ trong ngữ cảnh">
                <div className="vq-context-note__head">
                  <div className="vq-context-note__term-row">
                    <strong lang="en">{activePhrase.phrase}</strong>
                    {activePhrase.pos ? (
                      <span className="vq-term-row__pos">{activePhrase.pos}</span>
                    ) : null}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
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
                      className={`vq-btn vq-btn--sm ${activePhraseSaved ? "is-active" : ""}`}
                      onClick={() => handleToggleSavePhrase(activePhrase)}
                    >
                      <span>{activePhraseSaved ? "Đã lưu từ" : "Lưu từ"}</span>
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
                {activePhrase.contextNote ? (
                  <p className="vq-context-note__detail">
                    <strong>Trong ngữ cảnh:</strong> {activePhrase.contextNote}
                  </p>
                ) : null}
              </div>
            ) : null}

            {activeExercise.sourceNote ? (
              <p className="vq-source-note">{activeExercise.sourceNote}</p>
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
                  Array.isArray(activeExercise.translationVi) ? (
                    <div className="vq-translation-paragraphs">
                      {activeExercise.translationVi.map((t, idx) => (
                        <p key={idx} className="vq-translation-box__text">
                          <strong>Đoạn {idx + 1}:</strong> {t}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="vq-translation-box__text">{activeExercise.translationVi}</p>
                  )
                ) : null}
              </div>
            ) : null}
          </article>

          {/* Right Column: Exam Multi-Question Panel OR Legacy 2-Step Panel */}
          <section className="vq-comp-tasks" aria-label="Câu hỏi đọc hiểu">
            {isExamMode ? (
              <>
                {/* Score Banner (after grading) OR Answer Progress Header */}
                <div className="vq-question-card">
                  <div className="vq-question-card__head">
                    <span className="vq-kicker">
                      Bộ câu hỏi đọc hiểu · {totalQuestions} câu trắc nghiệm A–D
                    </span>
                    <span className={`vq-badge ${result ? (result.allCorrect ? "vq-badge--ok" : "vq-badge--accent") : ""}`}>
                      {result
                        ? `${result.score}/${result.maxScore} câu đúng (${result.scorePct}%)`
                        : `Đã chọn ${answeredMcqCount}/${totalQuestions}`}
                    </span>
                  </div>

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
                              ? `Xuất sắc! Bạn đúng trọn vẹn ${result.score}/${result.maxScore} câu (100%).`
                              : `Bạn đạt ${result.score}/${result.maxScore} câu (${result.scorePct}%) — xem phân tích đáp án & dẫn chứng bên dưới.`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="vq-comp-hint">
                      Đọc kỹ ngữ cảnh và chú ý paraphrase. Tiến độ chọn đáp án được tự động lưu để
                      bạn tiếp tục bất cứ lúc nào.
                    </p>
                  )}
                </div>

                {/* All Questions (A/B/C/D) */}
                {activeExercise.questions.map((q, qIdx) => {
                  const picked = mcqAnswers[qIdx];
                  const qRes = result?.results?.[qIdx] || null;
                  const wasWrongBefore = focusWrong && prevRecord?.wrongItems?.includes(`q${qIdx + 1}`);

                  return (
                    <div key={q.id || qIdx} className="vq-question-card vq-mcq-card">
                      <div className="vq-question-card__head">
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <span className="vq-kicker">Câu {qIdx + 1}/{totalQuestions}</span>
                          {q.type ? <span className="vq-badge">{q.type}</span> : null}
                          {wasWrongBefore && !result ? (
                            <span className="vq-badge vq-badge--warn">Câu cần ôn</span>
                          ) : null}
                        </div>
                        {qRes ? (
                          <span className={`vq-badge ${qRes.isCorrect ? "vq-badge--ok" : "vq-badge--err"}`}>
                            {qRes.isCorrect ? "Đúng" : `Đáp án ${OPTION_LETTERS[q.correctIndex]}`}
                          </span>
                        ) : null}
                      </div>

                      <h2 className="vq-comp-question-title" lang="en">{q.prompt}</h2>

                      <div className="vq-options-list">
                        {q.options.map((opt, optIdx) => {
                          let cls = "vq-option-btn";
                          if (result) {
                            if (optIdx === q.correctIndex) cls += " is-correct";
                            else if (picked === optIdx) cls += " is-wrong";
                          } else if (picked === optIdx) {
                            cls += " is-selected";
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              className={cls}
                              disabled={Boolean(result)}
                              aria-pressed={picked === optIdx}
                              onClick={() => handleSelectMcq(qIdx, optIdx)}
                            >
                              <span className="vq-option-btn__num">{OPTION_LETTERS[optIdx]}</span>
                              <span lang="en">{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Rich Post-check Explanation, Distractor Analysis, Evidence Quote & Keywords */}
                      {result ? (
                        <div className="vq-exam-explain">
                          <p className="vq-exam-explain__main">
                            <strong>Giải thích:</strong> {q.explanationVi}
                          </p>

                          {q.evidenceQuote ? (
                            <div className="vq-exam-evidence">
                              <div className="vq-exam-evidence__head">
                                <strong>Dẫn chứng (Đoạn {(q.paragraphIndex ?? 0) + 1}):</strong>
                                <button
                                  type="button"
                                  className="vq-btn vq-btn--sm vq-btn--ghost"
                                  onClick={() =>
                                    handleFocusParagraphEvidence(q.paragraphIndex ?? 0, q.evidenceQuote)
                                  }
                                >
                                  Đánh dấu Đoạn {(q.paragraphIndex ?? 0) + 1}
                                </button>
                              </div>
                              <blockquote lang="en">“{q.evidenceQuote}”</blockquote>
                            </div>
                          ) : null}

                          {Array.isArray(q.distractorAnalysis) && q.distractorAnalysis.length ? (
                            <ul className="vq-distractor-list">
                              {q.distractorAnalysis.map((note, dIdx) => (
                                <li
                                  key={dIdx}
                                  className={dIdx === q.correctIndex ? "is-key" : ""}
                                >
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
                      ) : null}
                    </div>
                  );
                })}

                {/* Submit / Retry / Next Footer */}
                <div className="vq-question-card">
                  <div className="vq-comp-actions">
                    {!result ? (
                      <button
                        type="button"
                        className="vq-btn vq-btn--primary"
                        disabled={!canCheckMcq}
                        onClick={handleCheckMcq}
                      >
                        {canCheckMcq
                          ? `Kiểm tra đáp án (${answeredMcqCount}/${totalQuestions})`
                          : `Hoàn thành đủ câu hỏi (${answeredMcqCount}/${totalQuestions})`}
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
                          {activeIndexInUnit < unitCatalog.length - 1
                            ? "Bài đọc tiếp theo →"
                            : "Sang Unit tiếp theo →"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            ) : (
              /* Legacy 2-Step Reading Mode (preserved 100% for u01-r1..u10-r6) */
              <>
                <div className="vq-question-card">
                  <div className="vq-question-card__head">
                    <span className="vq-kicker">Bước 1 · Ý chính của đoạn văn</span>
                    {result ? (
                      <span
                        className={`vq-badge ${result.mainIdeaCorrect ? "vq-badge--ok" : "vq-badge--err"}`}
                      >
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

                <div className="vq-question-card">
                  <div className="vq-question-card__head">
                    <span className="vq-kicker">Bước 2 · Chọn câu làm bằng chứng</span>
                    {result ? (
                      <span
                        className={`vq-badge ${result.evidenceCorrect ? "vq-badge--ok" : "vq-badge--err"}`}
                      >
                        {result.evidenceCorrect
                          ? `Đúng (Câu ${activeExercise.evidenceSentenceIndex + 1})`
                          : `Đáp án: Câu ${activeExercise.evidenceSentenceIndex + 1}`}
                      </span>
                    ) : null}
                  </div>
                  <p className="vq-comp-hint">
                    Câu nào trong đoạn văn chứng minh trực tiếp cho ý chính bạn vừa chọn? Bấm chọn
                    bên dưới hoặc chạm trực tiếp vào câu trong đoạn đọc.
                  </p>

                  <div
                    className="vq-evidence-picker"
                    role="group"
                    aria-label="Chọn số thứ tự câu bằng chứng"
                  >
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
                      <strong>Câu {selectedEvidence + 1}:</strong> “
                      {activeExercise.sentences[selectedEvidence]}”
                    </div>
                  ) : null}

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

                  <div className="vq-comp-actions">
                    {!result ? (
                      <button
                        type="button"
                        className="vq-btn vq-btn--primary"
                        disabled={!canCheckLegacy}
                        onClick={handleCheckLegacy}
                      >
                        {canCheckLegacy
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
                          {activeIndexInUnit < unitCatalog.length - 1
                            ? "Bài đọc tiếp theo →"
                            : "Sang Unit tiếp theo →"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
