import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ENT503_DECK_ID, ENT503_DECK_TITLE } from "../../data/summit-ent503.js";
import { useApp } from "../../context/AppContext.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { useHighlightContext } from "../../context/HighlightTranslateContext.jsx";
import { getModeMeta, isSoloMode } from "../../lib/modes.js";
import { formatSummitScopeTitle, getSummitItemsByScope } from "../../lib/search.js";
import {
  answerLearnStep,
  createFlashcardsSession,
  createLearnSession,
  createTestSession,
  getDeckWrongItemIds,
  getSessionWrongIds,
  hydrateResumeSession,
  markFlashcardResult,
  submitTestSession,
  updateTestAnswer,
} from "../../lib/study-engine.js";
import {
  loadResumeActivity,
  saveResumeActivity,
} from "../../lib/storage.js";
import { FlashcardsView } from "./FlashcardsView.jsx";
import { LearnView } from "./LearnView.jsx";
import { TestView } from "./TestView.jsx";
import { SessionSummaryView } from "./SessionSummaryView.jsx";

export function StudySessionPage() {
  const { deckId: rawDeckId, mode } = useParams();
  const deckId = decodeURIComponent(rawDeckId || ENT503_DECK_ID);
  const [searchParams] = useSearchParams();
  const lastFlashcardMarkRef = useRef("");

  const {
    ent503Units,
    personalDecks,
    vocabProgress,
    setActiveStudySession,
    recordItemResult,
    showToast,
  } = useApp();
  const { prefs: audioPrefs, speakText } = useAudio();

  const unitId = searchParams.get("unit") || "ALL";
  const sectionId = searchParams.get("section") || "ALL";
  const isReviewWrong = searchParams.get("review") === "wrong";
  const isReviewRun = searchParams.get("mode") === "review" || isReviewWrong;
  const modeMeta = getModeMeta(mode);

  const isSummit = deckId === ENT503_DECK_ID;
  const personalDeck = useMemo(
    () => (isSummit ? null : personalDecks.find((d) => d.id === deckId) || null),
    [isSummit, personalDecks, deckId]
  );

  // Full scope items (used for distractors & itemMap lookup)
  const scopeItems = useMemo(() => {
    if (isSummit) return getSummitItemsByScope(ent503Units, unitId, sectionId);
    return personalDeck ? personalDeck.items : [];
  }, [isSummit, ent503Units, unitId, sectionId, personalDeck]);

  const itemMap = useMemo(() => new Map(scopeItems.map((it) => [it.id, it])), [scopeItems]);

  const scopeTitle = useMemo(() => {
    if (!isSummit) return personalDeck?.title || "Bộ từ cá nhân";
    return formatSummitScopeTitle(ent503Units, unitId, sectionId, ENT503_DECK_TITLE);
  }, [isSummit, personalDeck, ent503Units, unitId, sectionId]);

  const backToDeckUrl = useMemo(() => {
    if (isSummit) {
      const params = new URLSearchParams();
      if (unitId !== "ALL") params.set("unit", unitId);
      if (sectionId !== "ALL") params.set("section", sectionId);
      const qs = params.toString();
      return `/vocab${qs ? `?${qs}` : ""}`;
    }
    return `/vocab/${encodeURIComponent(deckId)}`;
  }, [deckId, isSummit, unitId, sectionId]);

  const buildFreshSession = useCallback(
    (overridePool = null, opts = {}) => {
      let pool = overridePool || scopeItems;
      const reviewFlag = opts.isReviewWrong ?? isReviewWrong;

      if (!overridePool && reviewFlag) {
        const wrongIds = getDeckWrongItemIds(
          vocabProgress,
          deckId,
          scopeItems.map((it) => it.id)
        );
        const wrongSet = new Set(wrongIds);
        const matched = scopeItems.filter((it) => wrongSet.has(it.id));
        if (matched.length) pool = matched;
      }

      if (!pool.length) return null;

      const meta = {
        deckId,
        deckTitle: isSummit ? ENT503_DECK_TITLE : personalDeck?.title || "Bộ từ cá nhân",
        unitId,
        sectionId,
        scopeTitle: reviewFlag ? `${scopeTitle} · Ôn từ sai` : scopeTitle,
        isReviewWrong: reviewFlag,
      };

      if (mode === "flashcards") {
        return createFlashcardsSession(meta, pool, { shuffled: Boolean(opts.shuffled) });
      }
      if (mode === "learn") {
        return createLearnSession(meta, pool, scopeItems, { style: opts.style || "mixed" });
      }
      if (mode === "test") {
        return createTestSession(meta, pool, scopeItems, {
          questionCount: opts.questionCount || Math.min(10, pool.length),
          format: opts.format || "auto",
        });
      }
      return null;
    },
    [
      scopeItems,
      isReviewWrong,
      vocabProgress,
      deckId,
      isSummit,
      personalDeck,
      unitId,
      sectionId,
      scopeTitle,
      mode,
    ]
  );

  // Initialize session: automatically hydrate matching unfinished MAIN session (never clobber when in review run!)
  const [session, setSession] = useState(() => {
    if (!isSoloMode(mode) || !scopeItems.length) return null;
    if (!isReviewRun) {
      const saved = vocabProgress.activeSession;
      const matchesCurrentRoute =
        saved &&
        !saved.completed &&
        saved.deckId === deckId &&
        saved.mode === mode &&
        (saved.unitId || "ALL") === unitId &&
        (saved.sectionId || "ALL") === sectionId &&
        Boolean(saved.isReviewWrong) === isReviewWrong;

      if (matchesCurrentRoute) {
        const hydrated = hydrateResumeSession(saved, scopeItems);
        if (hydrated) return hydrated;
      }
    }
    return buildFreshSession();
  });

  // Holds feedback for Learn mode between submitting an answer and clicking "Tiếp tục"
  const [learnFeedback, setLearnFeedback] = useState(null);

  // Sync activeSession & main resume pointer ONLY for primary (non-review) sessions
  useEffect(() => {
    if (!session || isReviewRun) return;
    if (session.completed && !learnFeedback) {
      setActiveStudySession(null);
      const curResume = loadResumeActivity();
      if (curResume?.skill === "vocab") {
        saveResumeActivity(null);
      }
    } else {
      setActiveStudySession(session);
      const hasProgress =
        (session.mode === "flashcards" && Object.keys(session.results || {}).length > 0) ||
        (session.mode === "learn" && (session.attempts || 0) > 0) ||
        (session.mode === "test" && (session.questions || []).some((q) => q.answered));
      if (hasProgress && deckId === ENT503_DECK_ID) {
        saveResumeActivity({
          skill: "vocab",
          deckId,
          unitId,
          sectionId,
          mode: session.mode,
          updatedAt: session.updatedAt || Date.now(),
        });
      }
    }
  }, [session, learnFeedback, isReviewRun, deckId, unitId, sectionId, setActiveStudySession]);

  // Re-initialize cleanly if route params change (e.g. clicking "Ôn lại N từ" or switching modes)
  const routeKey = `${deckId}|${mode}|${unitId}|${sectionId}|${isReviewWrong}|${isReviewRun}`;
  const [lastRouteKey, setLastRouteKey] = useState(routeKey);
  if (routeKey !== lastRouteKey) {
    setLastRouteKey(routeKey);
    setLearnFeedback(null);
    let hydrated = null;
    if (!isReviewRun) {
      const saved = vocabProgress.activeSession;
      const matches =
        saved &&
        !saved.completed &&
        saved.deckId === deckId &&
        saved.mode === mode &&
        (saved.unitId || "ALL") === unitId &&
        (saved.sectionId || "ALL") === sectionId &&
        Boolean(saved.isReviewWrong) === isReviewWrong;
      hydrated = matches ? hydrateResumeSession(saved, scopeItems) : null;
    }
    setSession(hydrated || buildFreshSession());
  }

  useHighlightContext({
    unitId: isSummit && unitId !== "ALL" ? unitId : "",
    readingTitle: scopeTitle,
    resetKey: `${deckId}:${mode}:${session?.currentIndex ?? 0}`,
  });

  if (!isSoloMode(mode) || !modeMeta) {
    return (
      <div className="vq-study-shell vq-view-enter">
        <div className="vq-question-card">
          <h1>Chế độ học không hợp lệ</h1>
          <Link to={backToDeckUrl} className="vq-btn vq-btn--primary">
            ← Về chi tiết bộ từ
          </Link>
        </div>
      </div>
    );
  }

  if (!scopeItems.length || !session) {
    return (
      <div className="vq-study-shell vq-view-enter">
        <div className="vq-question-card">
          <h1>Chưa có mục từ nào trong phạm vi này</h1>
          <Link to={backToDeckUrl} className="vq-btn vq-btn--primary">
            ← Về chi tiết bộ từ
          </Link>
        </div>
      </div>
    );
  }

  /* ---------------- Handlers ---------------- */
  const handleStartWrongReview = () => {
    const wrongIds = getSessionWrongIds(session);
    const uniqueWrongItems = wrongIds.map((id) => itemMap.get(id)).filter(Boolean);
    if (!uniqueWrongItems.length) return;
    setLearnFeedback(null);
    const fresh = buildFreshSession(uniqueWrongItems, {
      isReviewWrong: true,
      style: session.style || "mixed",
      shuffled: true,
      questionCount: uniqueWrongItems.length,
      format: session.format || "auto",
    });
    setSession(fresh);
    showToast(`Bắt đầu ôn lại ${uniqueWrongItems.length} từ cần nhớ.`);
  };

  const handleRestartAll = () => {
    setLearnFeedback(null);
    const fresh = buildFreshSession(scopeItems, {
      isReviewWrong: false,
      style: session.style || "mixed",
      shuffled: session.shuffled,
      questionCount: Math.min(10, scopeItems.length),
      format: session.format || "auto",
    });
    setSession(fresh);
  };

  // Flashcards callbacks (guarded against rapid double-click double-recording on the same card index)
  const handleMarkFlashcard = (itemId, verdict) => {
    const key = `${session.updatedAt || 0}:${session.currentIndex}:${itemId}`;
    if (lastFlashcardMarkRef.current === key) return;
    lastFlashcardMarkRef.current = key;
    recordItemResult({
      deckId,
      itemId,
      isCorrect: verdict === "known",
      mode: "flashcards",
      unitId,
      sectionId,
    });
    setSession((prev) => markFlashcardResult(prev, itemId, verdict));
  };

  const handleFlashcardShuffle = () => {
    const nextShuffled = !session.shuffled;
    const pool = session.orderIds.map((id) => itemMap.get(id)).filter(Boolean);
    const fresh = buildFreshSession(pool.length ? pool : scopeItems, {
      shuffled: nextShuffled,
      isReviewWrong: session.isReviewWrong,
    });
    setSession(fresh);
    showToast(nextShuffled ? "Đã xáo trộn thứ tự thẻ." : "Đã về thứ tự gốc.");
  };

  // Learn callbacks
  const handleLearnSubmit = ({ isCorrect, userAnswerId, userAnswerLabel }) => {
    if (learnFeedback) return;
    const { session: nextSession, alreadyScored, step } = answerLearnStep(
      session,
      { isCorrect, userAnswerLabel },
      scopeItems
    );
    if (alreadyScored || !step) return;

    recordItemResult({
      deckId,
      itemId: step.itemId,
      isCorrect,
      mode: "learn",
      unitId,
      sectionId,
    });

    const targetItem = itemMap.get(step.itemId);
    if (audioPrefs.vocabAutoRead && targetItem) {
      speakText(targetItem.term);
    }

    setSession(nextSession);
    setLearnFeedback({ step, isCorrect, userAnswerId, userAnswerLabel });
  };

  const handleLearnContinue = useCallback(() => {
    setLearnFeedback(null);
  }, []);

  // Test callbacks
  const handleTestSubmit = () => {
    const graded = submitTestSession(session, itemMap);
    graded.questions.forEach((q) => {
      recordItemResult({
        deckId,
        itemId: q.itemId,
        isCorrect: q.isCorrect,
        mode: "test",
        unitId,
        sectionId,
      });
    });
    setSession(graded);
  };

  const handleTestReconfigure = ({ questionCount, format, regen } = {}) => {
    const pool = session.isReviewWrong
      ? session.orderIds.map((id) => itemMap.get(id)).filter(Boolean)
      : scopeItems;
    const fresh = buildFreshSession(pool.length ? pool : scopeItems, {
      isReviewWrong: session.isReviewWrong,
      questionCount: questionCount ?? session.questionCount,
      format: format ?? session.format,
    });
    if (regen || questionCount || format) setSession(fresh);
  };

  // Summary resolution (deduplicated wrong items!)
  const showSummary = session.completed && !learnFeedback;
  const wrongIds = showSummary ? getSessionWrongIds(session) : [];
  const wrongItems = showSummary
    ? wrongIds.map((id) => itemMap.get(id)).filter(Boolean)
    : [];

  let totalStudied = session.orderIds.length;
  let masteredCount = 0;
  let accuracyPct;
  let score10;

  if (showSummary) {
    if (session.mode === "flashcards") {
      masteredCount = Object.values(session.results || {}).filter((v) => v === "known").length;
    } else if (session.mode === "learn") {
      masteredCount = Math.max(0, totalStudied - wrongItems.length);
      accuracyPct = session.attempts
        ? Math.round((session.correctAttempts / session.attempts) * 100)
        : 100;
    } else if (session.mode === "test") {
      totalStudied = session.questions.length;
      masteredCount = session.questions.filter((q) => q.isCorrect).length;
      accuracyPct = totalStudied ? Math.round((masteredCount / totalStudied) * 100) : 0;
      score10 = totalStudied ? ((masteredCount / totalStudied) * 10).toFixed(1) : "0.0";
    }
  }

  return (
    <div className="vq-study-shell vq-view-enter">
      {/* Compact Session Topbar */}
      <div className="vq-study-topbar">
        <div className="vq-study-topbar__left">
          <Link to={backToDeckUrl} className="vq-btn vq-btn--sm">
            ← Bộ từ
          </Link>
          <strong>{modeMeta.name}</strong>
          <span className="vq-study-topbar__scope">{session.scopeTitle}</span>
        </div>
        {session.isReviewWrong ? (
          <span className="vq-badge vq-badge--warn">Lượt ôn từ sai · tách khỏi bài đang dở</span>
        ) : isReviewRun ? (
          <span className="vq-badge vq-badge--warn">Lượt ôn lại · tách khỏi bài đang dở</span>
        ) : null}
      </div>

      {showSummary ? (
        <SessionSummaryView
          modeName={modeMeta.name}
          scopeTitle={session.scopeTitle}
          totalStudied={totalStudied}
          masteredCount={masteredCount}
          wrongItems={wrongItems}
          accuracyPct={accuracyPct}
          score10={score10}
          onReviewWrong={handleStartWrongReview}
          onRestartAll={handleRestartAll}
          backToDeckUrl={backToDeckUrl}
          switchToTestUrl={
            mode !== "test"
              ? `/vocab/${encodeURIComponent(deckId)}/study/test${
                  isSummit
                    ? `?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sectionId)}`
                    : ""
                }`
              : null
          }
        />
      ) : mode === "flashcards" ? (
        <FlashcardsView
          session={session}
          itemMap={itemMap}
          onMarkCard={handleMarkFlashcard}
          onNavigateIndex={(nextIdx) =>
            setSession((prev) => ({ ...prev, currentIndex: nextIdx, updatedAt: Date.now() }))
          }
          onToggleShuffle={handleFlashcardShuffle}
          onReset={handleRestartAll}
        />
      ) : mode === "learn" ? (
        <LearnView
          session={session}
          itemMap={itemMap}
          pendingFeedback={learnFeedback}
          onSubmitAnswer={handleLearnSubmit}
          onContinueAfterFeedback={handleLearnContinue}
          onChangeStyle={(nextStyle) => {
            setLearnFeedback(null);
            const pool = session.isReviewWrong
              ? session.orderIds.map((id) => itemMap.get(id)).filter(Boolean)
              : scopeItems;
            setSession(
              buildFreshSession(pool.length ? pool : scopeItems, {
                style: nextStyle,
                isReviewWrong: session.isReviewWrong,
              })
            );
          }}
          onRestart={handleRestartAll}
        />
      ) : (
        <TestView
          session={session}
          itemMap={itemMap}
          maxCount={
            session.isReviewWrong
              ? Math.max(1, session.orderIds.length)
              : scopeItems.length
          }
          onUpdateAnswer={(qIdx, val) =>
            setSession((prev) => updateTestAnswer(prev, qIdx, val))
          }
          onSelectIndex={(qIdx) =>
            setSession((prev) => ({ ...prev, currentIndex: qIdx, updatedAt: Date.now() }))
          }
          onSubmitTest={handleTestSubmit}
          onReconfigure={handleTestReconfigure}
        />
      )}
    </div>
  );
}
