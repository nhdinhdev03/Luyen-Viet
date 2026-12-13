/**
 * Pure Progress Calculation & Resume Resolution Engine (/progress)
 *
 * Rules enforced:
 * 1. Vocab: unique items practiced (>= 1 turn via practiced/learned/wrong) / scope total.
 *    "Đã nhớ" (learned) and "Cần ôn" (wrong) tracked separately per Unit & Lesson.
 * 2. Reading & Listening: completed exercises / total exercises; tracks in-progress sentence
 *    position, accuracyPct, and wrong items strictly scoped by Unit/exercise ID.
 * 3. Writing: completed ONLY when explicitly finalized by the learner; drafts or partially
 *    typed essays show "Đang viết" + "Viết tiếp". Skills with 0 content show "Chưa có bài"
 *    and are excluded from the Unit denominator.
 * 4. Unit % = average progress ratio across all content-bearing activities (each Vocab Lesson,
 *    each Reading passage, each Listening track, each Unit-linked Writing essay/draft).
 *    - Shows 100% ONLY when every content-bearing activity is truly completed.
 *    - Empty Unit (0 content activities) ALWAYS yields 0%, never 100%.
 *    - Reviewing an already completed item never increments completed count or denominator.
 */

import { ENT503_DECK_ID } from "../data/summit-ent503.js";
import { getModeMeta } from "./modes.js";
import {
  computeVocabScopeMetrics,
  formatProgressPercent,
  getDeckMasteredCount,
  getDeckPracticedCount,
  getDeckWrongItemIds,
  getSessionProgressSummary,
  hydrateResumeSession,
} from "./study-engine.js";
import { splitIntoSentences } from "./essay-engine.js";

export { formatProgressPercent };

function getLatestItemTimestamp(vocabProgress, deckId, itemIds) {
  const learned = vocabProgress?.learned?.[deckId] || {};
  const wrong = vocabProgress?.wrong?.[deckId] || {};
  const practiced = vocabProgress?.practiced?.[deckId] || {};
  let latest = 0;
  for (const id of itemIds) {
    const t1 = Number(learned[id]?.masteredAt) || 0;
    const t2 = Number(wrong[id]?.updatedAt) || 0;
    const t3 = Number(practiced[id]?.updatedAt) || 0;
    if (t1 > latest) latest = t1;
    if (t2 > latest) latest = t2;
    if (t3 > latest) latest = t3;
  }
  return latest;
}

function hasRealWritingDraft(draft) {
  if (!draft || typeof draft !== "object") return false;
  return Boolean(
    String(draft.en || "").trim() ||
      String(draft.title || "").trim() ||
      String(draft.vn || "").trim()
  );
}

/**
 * Evaluate completion and progress ratio of a single saved essay from vocaquill_essay_progress.
 */
export function evaluateEssayActivity(essay, essayProgressMap = {}) {
  const saved = essayProgressMap?.[essay.id] || null;
  const sentences = splitIntoSentences(essay.en || "");
  const totalSentences = Math.max(1, sentences.length);

  if (!saved || !Array.isArray(saved.sentences)) {
    return {
      id: essay.id,
      title: essay.title,
      unitId: essay.unitId || "",
      totalSentences,
      completedSentences: 0,
      currentSentenceIndex: 0,
      status: "not_started", // "not_started" | "in_progress" | "completed"
      completed: false,
      ratio: 0,
      updatedAt: Number(essay.updatedAt) || 0,
    };
  }

  const completedSentences = saved.sentences.filter((s) => Boolean(s?.isCompleted)).length;
  const anyTyped = saved.sentences.some(
    (s) => Boolean(s?.isCompleted) || (Number(s?.typedCharIndex) || 0) > 0
  );
  const allSentencesTyped =
    saved.sentences.length === totalSentences && completedSentences === totalSentences;
  // Explicit completion: either user explicitly confirmed completion OR finished typing all sentences
  const completed = Boolean(saved.completedExplicitly) || (allSentencesTyped && saved.completedExplicitly !== false);

  let ratio = 0;
  if (completed) {
    ratio = 1;
  } else if (anyTyped) {
    let totalWeight = 0;
    saved.sentences.forEach((s) => {
      if (s?.isCompleted) totalWeight += 1;
      else if ((Number(s?.typedCharIndex) || 0) > 0) totalWeight += 0.35;
    });
    ratio = Math.min(0.95, Math.max(0.1, totalWeight / totalSentences));
  }

  return {
    id: essay.id,
    title: essay.title,
    unitId: essay.unitId || "",
    totalSentences,
    completedSentences,
    currentSentenceIndex: Math.min(
      totalSentences - 1,
      Math.max(0, Number(saved.currentSentenceIndex) || 0)
    ),
    status: completed ? "completed" : anyTyped ? "in_progress" : "not_started",
    completed,
    ratio,
    updatedAt: Number(saved.updatedAt) || 0,
  };
}

/**
 * Compute detailed progress for a single Summit 2 Unit across Vocab, Reading, Listening, Writing.
 */
export function computeUnitProgress(
  unit,
  {
    readingPassages = [],
    listeningExercises = [],
    vocabProgress = {},
    readingProgress = {},
    listeningProgress = {},
    essays = [],
    essayProgress = {},
    writingDrafts = {},
  } = {}
) {
  const unitId = unit.id;
  const deckId = ENT503_DECK_ID;
  const activeVocabSess = vocabProgress?.activeSession;

  let lastActivityAt = 0;
  const touchTime = (ts) => {
    const n = Number(ts) || 0;
    if (n > lastActivityAt) lastActivityAt = n;
  };

  /* ---------------- 1. Vocab (each non-empty Lesson section = 1 activity) ---------------- */
  const allUnitVocabIds = [];
  const vocabLessons = (unit.sections || [])
    .filter((sec) => Array.isArray(sec.items) && sec.items.length > 0)
    .map((sec) => {
      const ids = sec.items.map((it) => it.id);
      allUnitVocabIds.push(...ids);
      const { total, practiced, mastered, wrong, wrongIds, completed, ratio, percent } =
        computeVocabScopeMetrics(vocabProgress, deckId, sec.items);

      const hasActiveSession =
        Boolean(activeVocabSess) &&
        !activeVocabSess.completed &&
        !activeVocabSess.isReviewWrong &&
        activeVocabSess.deckId === deckId &&
        activeVocabSess.unitId === unitId &&
        activeVocabSess.sectionId === sec.id;

      let activePositionLabel = "";
      let resumeUrl = "";
      if (hasActiveSession) {
        const hydrated = hydrateResumeSession(activeVocabSess, sec.items);
        if (hydrated) {
          const sum = getSessionProgressSummary(hydrated);
          const modeMeta = getModeMeta(hydrated.mode);
          const nextNum = Math.min(sum?.total || total, (sum?.done || 0) + 1);
          activePositionLabel = `${modeMeta?.name || hydrated.mode} · Câu ${nextNum}/${sum?.total || total}`;
          resumeUrl = `/vocab/${encodeURIComponent(deckId)}/study/${hydrated.mode}?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}&resume=1`;
          touchTime(hydrated.updatedAt);
        }
      }

      const secUpdated = getLatestItemTimestamp(vocabProgress, deckId, ids);
      touchTime(secUpdated);

      const status = completed
        ? "completed"
        : hasActiveSession || practiced > 0
          ? "in_progress"
          : "not_started";

      return {
        id: sec.id,
        label: sec.label,
        total,
        practiced,
        mastered,
        wrong,
        wrongIds,
        completed,
        ratio,
        percent,
        status,
        hasActiveSession: Boolean(resumeUrl),
        activePositionLabel,
        startUrl: `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}`,
        resumeUrl:
          resumeUrl ||
          `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}`,
        reviewUrl: `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}&mode=review`,
        reviewWrongUrl:
          wrong > 0
            ? `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}&review=wrong&mode=review`
            : "",
        browseUrl: `/vocab?unit=${encodeURIComponent(unitId)}&section=${encodeURIComponent(sec.id)}`,
        updatedAt: Math.max(secUpdated, hasActiveSession ? Number(activeVocabSess?.updatedAt) || 0 : 0),
      };
    });

  const vocabTotalItems = allUnitVocabIds.length;
  const vocabPracticedItems = getDeckPracticedCount(vocabProgress, deckId, allUnitVocabIds);
  const vocabMasteredItems = getDeckMasteredCount(vocabProgress, deckId, allUnitVocabIds);
  const vocabWrongIds = getDeckWrongItemIds(vocabProgress, deckId, allUnitVocabIds);
  const vocabCompletedActivities = vocabLessons.filter((l) => l.completed).length;
  const vocabHasContent = vocabLessons.length > 0;
  const vocabAvgRatio = vocabHasContent
    ? vocabLessons.reduce((acc, l) => acc + l.ratio, 0) / vocabLessons.length
    : 0;
  const vocabAllCompleted = vocabHasContent && vocabCompletedActivities === vocabLessons.length;

  // Check if there's an active whole-Unit vocab session (sectionId === "ALL")
  let unitWholeVocabResume = null;
  if (
    activeVocabSess &&
    !activeVocabSess.completed &&
    !activeVocabSess.isReviewWrong &&
    activeVocabSess.deckId === deckId &&
    activeVocabSess.unitId === unitId &&
    (activeVocabSess.sectionId || "ALL") === "ALL"
  ) {
    const unitItems = (unit.sections || []).flatMap((s) => s.items || []);
    const hydrated = hydrateResumeSession(activeVocabSess, unitItems);
    if (hydrated) {
      const sum = getSessionProgressSummary(hydrated);
      const modeMeta = getModeMeta(hydrated.mode);
      unitWholeVocabResume = {
        positionLabel: `${modeMeta?.name || hydrated.mode} · Câu ${Math.min(sum?.total || 1, (sum?.done || 0) + 1)}/${sum?.total || 1}`,
        url: `/vocab/${encodeURIComponent(deckId)}/study/${hydrated.mode}?unit=${encodeURIComponent(unitId)}&section=ALL&resume=1`,
        updatedAt: Number(hydrated.updatedAt) || 0,
      };
      touchTime(hydrated.updatedAt);
    }
  }

  /* ---------------- 2. Reading (each passage = 1 activity) ---------------- */
  const unitReadingPassages = readingPassages.filter((p) => p.unitId === unitId);
  const readingItems = unitReadingPassages.map((p, idx) => {
    const rec = readingProgress?.[p.id] || null;
    const completed = Boolean(rec?.completed);
    const draft = rec?.draft || null;
    const totalQuestions = Number(p.questionCount) || (Array.isArray(p.questions) ? p.questions.length : 2);
    const draftAnswers = draft?.answers && typeof draft.answers === "object" ? draft.answers : null;
    const draftAnsweredCount = draftAnswers
      ? Object.values(draftAnswers).filter((v) => v !== null && v !== undefined && v !== "").length
      : 0;
    const hasLegacyDraft =
      Boolean(draft) &&
      ((draft.selectedMainIdea !== null && draft.selectedMainIdea !== undefined) ||
        (draft.selectedEvidence !== null && draft.selectedEvidence !== undefined));
    const hasDraft = Boolean(draft) && (draftAnsweredCount > 0 || hasLegacyDraft);

    let ratio = 0;
    let positionLabel = "";
    if (completed) {
      ratio = 1;
    } else if (hasDraft) {
      if (draftAnsweredCount > 0) {
        ratio = Math.min(0.95, Math.max(0.15, draftAnsweredCount / Math.max(1, totalQuestions)));
        positionLabel = `Đã trả lời ${draftAnsweredCount}/${totalQuestions} câu`;
      } else {
        const answeredParts =
          (draft.selectedMainIdea !== null && draft.selectedMainIdea !== undefined ? 1 : 0) +
          (draft.selectedEvidence !== null && draft.selectedEvidence !== undefined ? 1 : 0);
        ratio = Math.min(0.9, Math.max(0.25, answeredParts / 2));
        const curStep = Math.min(2, Math.max(1, Number(draft.currentStep) || (answeredParts >= 1 ? 2 : 1)));
        positionLabel = `Câu ${curStep}/2`;
      }
    }

    const wrongItems = Array.isArray(rec?.wrongItems)
      ? rec.wrongItems
      : completed && rec?.allCorrect === false
        ? ["review"]
        : [];
    const wrongCount = wrongItems.length;
    const accuracyPct = Number.isFinite(rec?.accuracyPct)
      ? rec.accuracyPct
      : completed
        ? rec?.allCorrect
          ? 100
          : Math.round(((Number(rec?.lastScore) || 0) / Math.max(1, totalQuestions)) * 100)
        : null;

    const updatedAt = Math.max(Number(rec?.updatedAt) || 0, Number(draft?.updatedAt) || 0);
    touchTime(updatedAt);

    return {
      id: p.id,
      number: idx + 1,
      title: p.title,
      lessonTag: p.lessonTag,
      completed,
      inProgress: !completed && hasDraft,
      hasDraft,
      status: hasDraft ? "in_progress" : completed ? "completed" : "not_started",
      ratio,
      percent: formatProgressPercent(ratio, completed),
      positionLabel,
      accuracyPct,
      wrongItems,
      wrongCount,
      startUrl: `/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(p.id)}`,
      resumeUrl: `/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(p.id)}?resume=1`,
      reviewUrl: `/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(p.id)}?mode=review`,
      reviewWrongUrl:
        wrongCount > 0
          ? `/reading/${encodeURIComponent(unitId)}/${encodeURIComponent(p.id)}?mode=review&focus=wrong`
          : "",
      updatedAt,
    };
  });

  const readingHasContent = readingItems.length > 0;
  const readingCompletedCount = readingItems.filter((x) => x.completed).length;
  const readingWrongItems = readingItems.filter((x) => x.wrongCount > 0);
  const readingWrongCount = readingWrongItems.reduce((sum, x) => sum + x.wrongCount, 0);
  const readingAvgRatio = readingHasContent
    ? readingItems.reduce((acc, x) => acc + x.ratio, 0) / readingItems.length
    : 0;
  const readingAllCompleted = readingHasContent && readingCompletedCount === readingItems.length;
  const readingInProgress = readingItems
    .filter((x) => x.hasDraft)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;

  /* ---------------- 3. Listening (each track = 1 activity) ---------------- */
  const unitListeningTracks = listeningExercises.filter((ex) => ex.unitId === unitId);
  const listeningItems = unitListeningTracks.map((ex, idx) => {
    const rec = listeningProgress?.[ex.id] || null;
    const completed = Boolean(rec?.completed);
    const draft = rec?.draft || null;
    const totalLines = Number(ex.totalLines) || (ex.lines || []).length || 1;
    const totalBlanks = (ex.lines || []).filter((ln) => Boolean(ln.blank)).length;
    const totalQuestions = Number(ex.questionCount) || (Array.isArray(ex.questions) ? ex.questions.length : 1 + totalBlanks);
    const draftAnswers = draft?.answers && typeof draft.answers === "object" ? draft.answers : null;
    const draftAnsweredCount = draftAnswers
      ? Object.values(draftAnswers).filter((v) => v !== null && v !== undefined && v !== "").length
      : 0;

    const hasDraft = Boolean(draft) && (
      draftAnsweredCount > 0 ||
      (draft.selectedMainIdea !== null && draft.selectedMainIdea !== undefined) ||
      Number(draft.step) >= 2 ||
      Number(draft.playCount) > 0 ||
      Object.values(draft.blankAnswers || {}).some((v) => String(v || "").trim().length > 0)
    );

    let ratio = 0;
    let positionLabel = "";
    if (completed) {
      ratio = 1;
    } else if (hasDraft) {
      if (draftAnsweredCount > 0 || (ex.isLegacy === false && Number(draft.playCount) > 0)) {
        const denom = Math.max(1, totalQuestions);
        ratio = Math.min(0.95, Math.max(0.15, draftAnsweredCount / denom));
        positionLabel =
          draftAnsweredCount > 0
            ? `Đã trả lời ${draftAnsweredCount}/${totalQuestions} câu`
            : `Đang nghe (${draft.playCount || 1} lần)`;
      } else {
        const mainPicked =
          draft.selectedMainIdea !== null && draft.selectedMainIdea !== undefined ? 1 : 0;
        const filledBlanks = Object.values(draft.blankAnswers || {}).filter(
          (v) => String(v || "").trim().length > 0
        ).length;
        const denom = Math.max(1, 1 + totalBlanks);
        ratio = Math.min(0.95, Math.max(0.15, (mainPicked + filledBlanks) / denom));
        const curLine = Math.min(totalLines - 1, Math.max(0, Number(draft.currentLineIndex) || 0));
        positionLabel = `Câu ${curLine + 1}/${totalLines}`;
      }
    }

    const wrongLines = Array.isArray(rec?.wrongLines) ? rec.wrongLines : [];
    const wrongQuestions = Array.isArray(rec?.wrongQuestions) ? rec.wrongQuestions : [];
    const wrongMainIdea = Boolean(rec?.wrongMainIdea);
    const wrongCount =
      wrongQuestions.length +
      wrongLines.length +
      (wrongMainIdea ? 1 : 0) +
      (!wrongQuestions.length && !wrongLines.length && !wrongMainIdea && completed && rec?.allCorrect === false ? 1 : 0);

    const accuracyPct = Number.isFinite(rec?.accuracyPct)
      ? rec.accuracyPct
      : Number.isFinite(rec?.lastScorePct)
        ? rec.lastScorePct
        : completed && rec?.allCorrect
          ? 100
          : null;

    const updatedAt = Math.max(Number(rec?.updatedAt) || 0, Number(draft?.updatedAt) || 0);
    touchTime(updatedAt);

    return {
      id: ex.id,
      number: idx + 1,
      title: ex.title,
      lessonTag: ex.lessonTag,
      totalLines,
      completed,
      inProgress: !completed && hasDraft,
      hasDraft,
      status: hasDraft ? "in_progress" : completed ? "completed" : "not_started",
      ratio,
      percent: formatProgressPercent(ratio, completed),
      positionLabel,
      accuracyPct,
      wrongLines,
      wrongMainIdea,
      wrongCount,
      startUrl: `/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(ex.id)}`,
      resumeUrl: `/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(ex.id)}?resume=1`,
      reviewUrl: `/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(ex.id)}?mode=review`,
      reviewWrongUrl:
        wrongCount > 0
          ? `/listening/${encodeURIComponent(unitId)}/${encodeURIComponent(ex.id)}?mode=review&focus=wrong`
          : "",
      updatedAt,
    };
  });

  const listeningHasContent = listeningItems.length > 0;
  const listeningCompletedCount = listeningItems.filter((x) => x.completed).length;
  const listeningWrongItems = listeningItems.filter((x) => x.wrongCount > 0);
  const listeningWrongCount = listeningWrongItems.reduce((sum, x) => sum + x.wrongCount, 0);
  const listeningAvgRatio = listeningHasContent
    ? listeningItems.reduce((acc, x) => acc + x.ratio, 0) / listeningItems.length
    : 0;
  const listeningAllCompleted =
    listeningHasContent && listeningCompletedCount === listeningItems.length;
  const listeningInProgress =
    listeningItems
      .filter((x) => x.hasDraft)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;

  /* ---------------- 4. Writing (explicitly Unit-linked essays & drafts ONLY) ---------------- */
  const unitEssays = (essays || []).filter((e) => e && e.unitId === unitId);
  const writingItems = unitEssays.map((essay) => {
    const ev = evaluateEssayActivity(essay, essayProgress);
    touchTime(ev.updatedAt);
    return {
      ...ev,
      isDraftOnly: false,
      positionLabel:
        ev.status === "in_progress"
          ? `Câu ${ev.currentSentenceIndex + 1}/${ev.totalSentences}`
          : "",
      percent: formatProgressPercent(ev.ratio, ev.completed),
      startUrl: `/essay?essayId=${encodeURIComponent(essay.id)}&unit=${encodeURIComponent(unitId)}`,
      resumeUrl: `/essay?essayId=${encodeURIComponent(essay.id)}&unit=${encodeURIComponent(unitId)}`,
      reviewUrl: `/essay?essayId=${encodeURIComponent(essay.id)}&unit=${encodeURIComponent(unitId)}&mode=review`,
    };
  });

  const unitUnsavedDraft = writingDrafts?.[unitId];
  if (hasRealWritingDraft(unitUnsavedDraft)) {
    const draftUpdated = Number(unitUnsavedDraft.updatedAt) || 0;
    touchTime(draftUpdated);
    writingItems.unshift({
      id: `draft-${unitId}`,
      title: String(unitUnsavedDraft.title || "").trim() || "Bản nháp bài viết chưa lưu",
      unitId,
      isDraftOnly: true,
      totalSentences: Math.max(1, splitIntoSentences(unitUnsavedDraft.en || "").length),
      completedSentences: 0,
      currentSentenceIndex: 0,
      status: "in_progress",
      completed: false,
      ratio: 0.25,
      percent: 25,
      positionLabel: "Bản nháp",
      startUrl: `/essay?unit=${encodeURIComponent(unitId)}&draft=1`,
      resumeUrl: `/essay?unit=${encodeURIComponent(unitId)}&draft=1`,
      reviewUrl: `/essay?unit=${encodeURIComponent(unitId)}&draft=1`,
      updatedAt: draftUpdated,
    });
  }

  const writingHasContent = writingItems.length > 0;
  const writingCompletedCount = writingItems.filter((w) => w.completed).length;
  const writingInProgress =
    writingItems
      .filter((w) => w.status === "in_progress")
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
  const writingAvgRatio = writingHasContent
    ? writingItems.reduce((acc, w) => acc + w.ratio, 0) / writingItems.length
    : 0;
  const writingAllCompleted =
    writingHasContent && writingCompletedCount === writingItems.length;

  /* ---------------- 5. Unit Aggregate (average across all content-bearing activities) ---------------- */
  const allActivities = [
    ...vocabLessons,
    ...readingItems,
    ...listeningItems,
    ...writingItems,
  ];
  const totalActivities = allActivities.length;
  const completedActivities = allActivities.filter((a) => a.completed).length;
  const unitAllCompleted = totalActivities > 0 && completedActivities === totalActivities;
  const unitAvgRatio =
    totalActivities > 0
      ? allActivities.reduce((sum, a) => sum + (Number(a.ratio) || 0), 0) / totalActivities
      : 0;
  const unitPercent =
    totalActivities === 0 ? 0 : formatProgressPercent(unitAvgRatio, unitAllCompleted);

  const totalWrongCount = vocabWrongIds.length + readingWrongCount + listeningWrongCount;

  return {
    id: unitId,
    number: unit.number,
    displayTitle: unit.displayTitle,
    title: unit.title,
    titleVi: unit.titleVi || "",
    totalActivities,
    completedActivities,
    allCompleted: unitAllCompleted,
    percent: unitPercent,
    totalWrongCount,
    lastActivityAt,
    skills: {
      vocab: {
        key: "vocab",
        label: "Từ vựng",
        hasContent: vocabHasContent,
        totalItems: vocabTotalItems,
        practicedItems: vocabPracticedItems,
        masteredItems: vocabMasteredItems,
        wrongCount: vocabWrongIds.length,
        wrongIds: vocabWrongIds,
        completedActivities: vocabCompletedActivities,
        totalActivities: vocabLessons.length,
        allCompleted: vocabAllCompleted,
        percent: vocabHasContent ? formatProgressPercent(vocabAvgRatio, vocabAllCompleted) : 0,
        lessons: vocabLessons,
        activeResume:
          vocabLessons.find((l) => l.hasActiveSession) || unitWholeVocabResume || null,
        startUrl: `/vocab?unit=${encodeURIComponent(unitId)}&section=ALL`,
        reviewUrl: `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=ALL&mode=review`,
        reviewWrongUrl:
          vocabWrongIds.length > 0
            ? `/vocab/${encodeURIComponent(deckId)}/study/learn?unit=${encodeURIComponent(unitId)}&section=ALL&review=wrong&mode=review`
            : "",
      },
      reading: {
        key: "reading",
        label: "Đọc",
        hasContent: readingHasContent,
        completedCount: readingCompletedCount,
        totalCount: readingItems.length,
        allCompleted: readingAllCompleted,
        percent: readingHasContent ? formatProgressPercent(readingAvgRatio, readingAllCompleted) : 0,
        wrongCount: readingWrongCount,
        items: readingItems,
        inProgressItem: readingInProgress,
        startUrl: readingItems[0]?.startUrl || `/reading/${encodeURIComponent(unitId)}`,
        reviewUrl:
          readingItems.find((x) => x.completed)?.reviewUrl ||
          readingItems[0]?.reviewUrl ||
          `/reading/${encodeURIComponent(unitId)}?mode=review`,
        reviewWrongUrl: readingWrongItems[0]?.reviewWrongUrl || "",
      },
      listening: {
        key: "listening",
        label: "Nghe",
        hasContent: listeningHasContent,
        completedCount: listeningCompletedCount,
        totalCount: listeningItems.length,
        allCompleted: listeningAllCompleted,
        percent: listeningHasContent
          ? formatProgressPercent(listeningAvgRatio, listeningAllCompleted)
          : 0,
        wrongCount: listeningWrongCount,
        items: listeningItems,
        inProgressItem: listeningInProgress,
        startUrl: listeningItems[0]?.startUrl || `/listening/${encodeURIComponent(unitId)}`,
        reviewUrl:
          listeningItems.find((x) => x.completed)?.reviewUrl ||
          listeningItems[0]?.reviewUrl ||
          `/listening/${encodeURIComponent(unitId)}?mode=review`,
        reviewWrongUrl: listeningWrongItems[0]?.reviewWrongUrl || "",
      },
      writing: {
        key: "writing",
        label: "Viết",
        hasContent: writingHasContent,
        completedCount: writingCompletedCount,
        totalCount: writingItems.length,
        allCompleted: writingAllCompleted,
        percent: writingHasContent ? formatProgressPercent(writingAvgRatio, writingAllCompleted) : 0,
        items: writingItems,
        inProgressItem: writingInProgress,
        addUrl: `/essay?unit=${encodeURIComponent(unitId)}&draft=1`,
      },
    },
  };
}

/**
 * Compute full 10-Unit progress model + overall stats + most recently studied Unit.
 */
export function computeAllUnitsProgress(units = [], data = {}) {
  const unitModels = units.map((u) => computeUnitProgress(u, data));
  const totalActivities = unitModels.reduce((s, u) => s + u.totalActivities, 0);
  const completedActivities = unitModels.reduce((s, u) => s + u.completedActivities, 0);
  const allCompleted = totalActivities > 0 && completedActivities === totalActivities;

  // Overall average ratio across all content-bearing activities across all Units
  let weightedSum = 0;
  for (const u of unitModels) {
    weightedSum += (u.percent / 100) * u.totalActivities;
  }
  const avgRatio = totalActivities > 0 ? weightedSum / totalActivities : 0;

  let mostRecentUnitId = units[0]?.id || "u01";
  let highestTs = 0;
  for (const u of unitModels) {
    if (u.lastActivityAt > highestTs) {
      highestTs = u.lastActivityAt;
      mostRecentUnitId = u.id;
    }
  }
  if (highestTs === 0 && data.fallbackUnitId && units.some((u) => u.id === data.fallbackUnitId)) {
    mostRecentUnitId = data.fallbackUnitId;
  }

  return {
    units: unitModels,
    overall: {
      totalActivities,
      completedActivities,
      percent: totalActivities === 0 ? 0 : formatProgressPercent(avgRatio, allCompleted),
      totalWrongCount: unitModels.reduce((s, u) => s + u.totalWrongCount, 0),
    },
    mostRecentUnitId,
  };
}

/**
 * Resolve the single top "Học tiếp" card on /progress.
 * Strictly validates that the pointed activity is genuinely still in progress!
 * Review runs (?mode=review) never overwrite the main resume pointer.
 */
export function resolveTopResumeCard({
  resumeActivity = null,
  units = [],
  readingPassages = [],
  listeningExercises = [],
  vocabProgress = {},
  readingProgress = {},
  listeningProgress = {},
  essays = [],
  essayProgress = {},
  writingDrafts = {},
} = {}) {
  const findUnitLabel = (uid) => {
    const u = units.find((x) => x.id === uid);
    return u ? `Unit ${u.number}` : "";
  };

  // Helper to validate a candidate resume pointer against actual live storage state
  const validatePointer = (ptr) => {
    if (!ptr || typeof ptr !== "object") return null;

    if (ptr.skill === "listening") {
      const ex = listeningExercises.find((e) => e.id === ptr.exerciseId);
      const rec = listeningProgress?.[ptr.exerciseId];
      if (!ex || !rec?.draft) return null;
      const unitList = listeningExercises.filter((e) => e.unitId === ex.unitId);
      const exNum = Math.max(1, unitList.findIndex((e) => e.id === ex.id) + 1);
      const totalLines = Number(ex.totalLines) || (ex.lines || []).length || 1;
      const unitLabel = findUnitLabel(ex.unitId);
      const draftAnsCount =
        rec.draft.answers && typeof rec.draft.answers === "object"
          ? Object.values(rec.draft.answers).filter((v) => v !== null && v !== undefined && v !== "").length
          : 0;
      const qTotal = Number(ex.questionCount) || (Array.isArray(ex.questions) ? ex.questions.length : 0);
      const headlinePos =
        draftAnsCount > 0 && qTotal > 0
          ? `Đã trả lời ${draftAnsCount}/${qTotal} câu`
          : `Câu ${Math.min(totalLines - 1, Math.max(0, Number(rec.draft.currentLineIndex) || 0)) + 1}/${totalLines}`;
      return {
        skill: "listening",
        skillLabel: "Nghe",
        unitId: ex.unitId,
        unitLabel,
        lessonTag: ex.lessonTag,
        headline: `${unitLabel} · Nghe · Bài ${exNum} · ${headlinePos}`,
        subtitle: `${ex.lessonTag} · ${ex.title}`,
        ctaLabel: "Học tiếp",
        url: `/listening/${encodeURIComponent(ex.unitId)}/${encodeURIComponent(ex.id)}?resume=1`,
        updatedAt: Number(rec.draft.updatedAt) || Number(ptr.updatedAt) || 0,
      };
    }

    if (ptr.skill === "reading") {
      const p = readingPassages.find((x) => x.id === ptr.exerciseId);
      const rec = readingProgress?.[ptr.exerciseId];
      if (!p || !rec?.draft) return null;
      const unitList = readingPassages.filter((x) => x.unitId === p.unitId);
      const exNum = Math.max(1, unitList.findIndex((x) => x.id === p.id) + 1);
      const unitLabel = findUnitLabel(p.unitId);
      const draftAnsCount =
        rec.draft.answers && typeof rec.draft.answers === "object"
          ? Object.values(rec.draft.answers).filter((v) => v !== null && v !== undefined && v !== "").length
          : 0;
      const qTotal = Number(p.questionCount) || (Array.isArray(p.questions) ? p.questions.length : 2);
      const headlinePos =
        draftAnsCount > 0
          ? `Đã trả lời ${draftAnsCount}/${qTotal} câu`
          : `Câu ${Math.min(2, Math.max(1, Number(rec.draft.currentStep) || 1))}/2`;
      return {
        skill: "reading",
        skillLabel: "Đọc",
        unitId: p.unitId,
        unitLabel,
        lessonTag: p.lessonTag,
        headline: `${unitLabel} · Đọc · Bài ${exNum} · ${headlinePos}`,
        subtitle: `${p.lessonTag} · ${p.title}`,
        ctaLabel: "Học tiếp",
        url: `/reading/${encodeURIComponent(p.unitId)}/${encodeURIComponent(p.id)}?resume=1`,
        updatedAt: Number(rec.draft.updatedAt) || Number(ptr.updatedAt) || 0,
      };
    }

    if (ptr.skill === "vocab") {
      const sess = vocabProgress?.activeSession;
      if (!sess || sess.completed || sess.isReviewWrong) return null;
      const u = units.find((x) => x.id === sess.unitId);
      const sec = u?.sections?.find((s) => s.id === sess.sectionId) || null;
      const pool = u
        ? sec
          ? sec.items
          : u.sections.flatMap((s) => s.items)
        : [];
      const hydrated = pool.length ? hydrateResumeSession(sess, pool) : null;
      if (!hydrated) return null;
      const sum = getSessionProgressSummary(hydrated);
      const modeMeta = getModeMeta(hydrated.mode);
      const total = sum?.total || pool.length || 1;
      const curPos = Math.min(total, (sum?.done || 0) + 1);
      const unitLabel = u ? `Unit ${u.number}` : "Summit 2";
      const lessonLabel = sec ? sec.label.split("–")[0].trim() : "Cả Unit";
      const params = new URLSearchParams();
      if (hydrated.unitId && hydrated.unitId !== "ALL") params.set("unit", hydrated.unitId);
      if (hydrated.sectionId && hydrated.sectionId !== "ALL") params.set("section", hydrated.sectionId);
      params.set("resume", "1");
      return {
        skill: "vocab",
        skillLabel: "Từ vựng",
        unitId: hydrated.unitId || "",
        unitLabel,
        lessonTag: sec?.label || "Ôn cả Unit",
        headline: `${unitLabel} · Từ vựng · ${lessonLabel} · Câu ${curPos}/${total}`,
        subtitle: `${modeMeta?.name || hydrated.mode} · ${hydrated.scopeTitle}`,
        ctaLabel: "Học tiếp",
        url: `/vocab/${encodeURIComponent(hydrated.deckId)}/study/${hydrated.mode}?${params.toString()}`,
        updatedAt: Number(hydrated.updatedAt) || Number(ptr.updatedAt) || 0,
      };
    }

    if (ptr.skill === "writing") {
      if (ptr.isDraftOnly) {
        const draftKey = ptr.unitId || "general";
        const draft = writingDrafts?.[draftKey];
        if (!hasRealWritingDraft(draft)) return null;
        const unitLabel = ptr.unitId ? findUnitLabel(ptr.unitId) : "Gõ essay";
        return {
          skill: "writing",
          skillLabel: "Viết",
          unitId: ptr.unitId || "",
          unitLabel,
          lessonTag: "Bản nháp bài viết",
          headline: `${unitLabel} · Viết · Bản nháp đang viết`,
          subtitle: String(draft.title || "").trim() || "Bản nháp chưa lưu",
          ctaLabel: "Viết tiếp",
          url: ptr.unitId
            ? `/essay?unit=${encodeURIComponent(ptr.unitId)}&draft=1`
            : `/essay?draft=1`,
          updatedAt: Number(draft.updatedAt) || Number(ptr.updatedAt) || 0,
        };
      }
      const essay = (essays || []).find((e) => e.id === ptr.essayId);
      if (!essay) return null;
      const ev = evaluateEssayActivity(essay, essayProgress);
      if (ev.completed || ev.status !== "in_progress") return null;
      const unitLabel = essay.unitId ? findUnitLabel(essay.unitId) : "Gõ essay";
      return {
        skill: "writing",
        skillLabel: "Viết",
        unitId: essay.unitId || "",
        unitLabel,
        lessonTag: essay.title,
        headline: `${unitLabel} · Viết · Câu ${ev.currentSentenceIndex + 1}/${ev.totalSentences}`,
        subtitle: essay.title,
        ctaLabel: "Viết tiếp",
        url: `/essay?essayId=${encodeURIComponent(essay.id)}${essay.unitId ? `&unit=${encodeURIComponent(essay.unitId)}` : ""}`,
        updatedAt: ev.updatedAt || Number(ptr.updatedAt) || 0,
      };
    }

    return null;
  };

  // 1. Prefer the explicitly tracked main resume pointer if still unfinished
  const primary = validatePointer(resumeActivity);
  if (primary) return primary;

  // 2. Otherwise inspect all real in-progress candidates and pick the most recently updated
  const candidates = [];

  for (const [exId, rec] of Object.entries(listeningProgress || {})) {
    if (rec?.draft) {
      const v = validatePointer({ skill: "listening", exerciseId: exId });
      if (v) candidates.push(v);
    }
  }
  for (const [pId, rec] of Object.entries(readingProgress || {})) {
    if (rec?.draft) {
      const v = validatePointer({ skill: "reading", exerciseId: pId });
      if (v) candidates.push(v);
    }
  }
  if (vocabProgress?.activeSession && !vocabProgress.activeSession.completed) {
    const v = validatePointer({ skill: "vocab" });
    if (v) candidates.push(v);
  }
  for (const [draftKey, draft] of Object.entries(writingDrafts || {})) {
    if (hasRealWritingDraft(draft)) {
      const v = validatePointer({
        skill: "writing",
        isDraftOnly: true,
        unitId: draftKey === "general" ? "" : draftKey,
      });
      if (v) candidates.push(v);
    }
  }
  for (const essay of essays || []) {
    const ev = evaluateEssayActivity(essay, essayProgress);
    if (ev.status === "in_progress") {
      const v = validatePointer({ skill: "writing", essayId: essay.id });
      if (v) candidates.push(v);
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return candidates[0];
}

/**
 * General (non-Unit) essays & drafts so users still see their personal essays on /progress
 * without inflating or skewing any Summit Unit denominator.
 */
export function computeGeneralWritingItems({ essays = [], essayProgress = {}, writingDrafts = {} } = {}) {
  const list = (essays || [])
    .filter((e) => e && !e.unitId)
    .map((essay) => {
      const ev = evaluateEssayActivity(essay, essayProgress);
      return {
        ...ev,
        isDraftOnly: false,
        positionLabel:
          ev.status === "in_progress"
            ? `Câu ${ev.currentSentenceIndex + 1}/${ev.totalSentences}`
            : "",
        percent: formatProgressPercent(ev.ratio, ev.completed),
        startUrl: `/essay?essayId=${encodeURIComponent(essay.id)}`,
        resumeUrl: `/essay?essayId=${encodeURIComponent(essay.id)}`,
        reviewUrl: `/essay?essayId=${encodeURIComponent(essay.id)}&mode=review`,
      };
    });

  const generalDraft = writingDrafts?.general;
  if (hasRealWritingDraft(generalDraft)) {
    list.unshift({
      id: "draft-general",
      title: String(generalDraft.title || "").trim() || "Bản nháp bài essay chưa lưu",
      unitId: "",
      isDraftOnly: true,
      status: "in_progress",
      completed: false,
      ratio: 0.25,
      percent: 25,
      positionLabel: "Bản nháp",
      resumeUrl: "/essay?draft=1",
      updatedAt: Number(generalDraft.updatedAt) || 0,
    });
  }
  return list;
}
