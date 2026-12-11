/**
 * Pure Study Session Engine (Flashcards, Learn, Test)
 * - Deterministic & testable grading, question generation, exact resume snapshots,
 *   and deduplicated wrong-words tracking.
 */

export function shuffleArray(arr, rng = Math.random) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeAnswerText(str) {
  return String(str || "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function countDistinctMeanings(items) {
  return new Set(items.map((it) => String(it.meaning || "").trim().toLowerCase())).size;
}

export function buildMaskedHint(term, count) {
  let shown = 0;
  let out = "";
  for (let i = 0; i < term.length; i++) {
    const ch = term[i];
    if (/\s/.test(ch)) out += "   ";
    else if (!/[a-zA-Z0-9]/.test(ch)) out += ch;
    else if (shown < count) {
      out += ch;
      shown++;
    } else {
      out += "_";
    }
  }
  return out;
}

export function gradeTypedAnswer(userInput, expectedTerm) {
  const clean = String(userInput || "").trim();
  if (!clean) return false;
  return normalizeAnswerText(clean) === normalizeAnswerText(expectedTerm);
}

export function pickMcqOptions(target, allScopeItems, rng = Math.random) {
  const seen = new Set([String(target.meaning || "").trim().toLowerCase()]);
  const distractors = [];
  const candidates = shuffleArray(
    allScopeItems.filter((x) => x.id !== target.id),
    rng
  );
  for (const cand of candidates) {
    if (distractors.length >= 3) break;
    const key = String(cand.meaning || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    distractors.push(cand);
  }
  return shuffleArray([target, ...distractors], rng).map((o) => ({
    id: o.id,
    label: o.meaning,
  }));
}

/* ---------------- Flashcards Session ---------------- */
export function createFlashcardsSession(meta, items, { shuffled = false, rng = Math.random } = {}) {
  const ordered = shuffled ? shuffleArray(items, rng) : items.slice();
  return {
    version: 2,
    mode: "flashcards",
    deckId: meta.deckId,
    deckTitle: meta.deckTitle,
    unitId: meta.unitId || "ALL",
    sectionId: meta.sectionId || "ALL",
    scopeTitle: meta.scopeTitle,
    isReviewWrong: Boolean(meta.isReviewWrong),
    shuffled: Boolean(shuffled),
    orderIds: ordered.map((it) => it.id),
    currentIndex: 0,
    results: {}, // { [itemId]: "known" | "review" }
    completed: false,
    updatedAt: Date.now(),
  };
}

export function markFlashcardResult(session, itemId, verdict) {
  // verdict: "known" | "review"
  const nextResults = { ...(session.results || {}), [itemId]: verdict };
  const nextIndex = session.currentIndex + 1;
  const completed = nextIndex >= session.orderIds.length;
  return {
    ...session,
    results: nextResults,
    currentIndex: completed ? session.orderIds.length : nextIndex,
    completed,
    updatedAt: Date.now(),
  };
}

/* ---------------- Learn Session ---------------- */
export function createLearnSession(
  meta,
  poolItems,
  allScopeItems,
  { style = "mixed", rng = Math.random } = {}
) {
  const canMcq = countDistinctMeanings(allScopeItems) >= 2;
  const shuffled = shuffleArray(poolItems, rng);
  const queue = shuffled.map((item, idx) => {
    let task = "mcq";
    if (!canMcq || style === "type") task = "type";
    else if (style === "mcq") task = "mcq";
    else task = idx % 2 === 0 ? "mcq" : "type";
    const options = task === "mcq" ? pickMcqOptions(item, allScopeItems, rng) : [];
    return {
      stepId: `step-${idx}-${item.id}`,
      itemId: item.id,
      task,
      isRetry: false,
      options,
    };
  });

  return {
    version: 2,
    mode: "learn",
    style,
    deckId: meta.deckId,
    deckTitle: meta.deckTitle,
    unitId: meta.unitId || "ALL",
    sectionId: meta.sectionId || "ALL",
    scopeTitle: meta.scopeTitle,
    isReviewWrong: Boolean(meta.isReviewWrong),
    shuffled: true,
    orderIds: shuffled.map((it) => it.id),
    queue,
    currentIndex: 0, // number of unique mastered items or step cursor in queue
    answeredStepIds: {}, // prevents double-scoring on reload/double-click
    masteredIds: [],
    missedIds: [], // deduplicated unique wrong item IDs in this session
    attempts: 0,
    correctAttempts: 0,
    completed: queue.length === 0,
    updatedAt: Date.now(),
  };
}

export function answerLearnStep(session, { isCorrect, userAnswerLabel = "" }, allScopeItems, rng = Math.random) {
  if (!session.queue.length || session.completed) {
    return { session, alreadyScored: true };
  }
  const head = session.queue[0];
  if (session.answeredStepIds?.[head.stepId]) {
    return { session, alreadyScored: true };
  }

  const nextQueue = session.queue.slice(1);
  const masteredSet = new Set(session.masteredIds || []);
  const missedSet = new Set(session.missedIds || []);

  if (isCorrect) {
    masteredSet.add(head.itemId);
  } else {
    missedSet.add(head.itemId);
    const targetItem = allScopeItems.find((it) => it.id === head.itemId);
    const retryTask =
      session.style === "mcq"
        ? "mcq"
        : session.style === "type"
          ? "type"
          : head.task === "mcq"
            ? "mcq"
            : "type";
    const retryOptions =
      retryTask === "mcq" && targetItem ? pickMcqOptions(targetItem, allScopeItems, rng) : [];
    const insertAt = Math.min(nextQueue.length, 2);
    nextQueue.splice(insertAt, 0, {
      stepId: `retry-${session.attempts + 1}-${head.itemId}`,
      itemId: head.itemId,
      task: retryTask,
      isRetry: true,
      options: retryOptions,
    });
  }

  const completed = nextQueue.length === 0;
  const nextSession = {
    ...session,
    queue: nextQueue,
    currentIndex: masteredSet.size,
    answeredStepIds: {
      ...(session.answeredStepIds || {}),
      [head.stepId]: {
        itemId: head.itemId,
        isCorrect: Boolean(isCorrect),
        userAnswerLabel,
      },
    },
    masteredIds: Array.from(masteredSet),
    missedIds: Array.from(missedSet),
    attempts: (session.attempts || 0) + 1,
    correctAttempts: (session.correctAttempts || 0) + (isCorrect ? 1 : 0),
    completed,
    updatedAt: Date.now(),
  };

  return { session: nextSession, alreadyScored: false, step: head };
}

/* ---------------- Test Session ---------------- */
export function buildTestQuestions(poolItems, allScopeItems, requestedCount, formatPref = "auto", rng = Math.random) {
  const maxCount = poolItems.length;
  const count = Math.max(1, Math.min(maxCount, Number(requestedCount) || Math.min(10, maxCount)));
  const distinctMeanings = countDistinctMeanings(allScopeItems);
  const forcedWritten = distinctMeanings < 4;

  const chosen = shuffleArray(poolItems, rng).slice(0, count);
  const questions = chosen.map((item, idx) => {
    let qType = "mcq";
    if (forcedWritten || formatPref === "written") {
      qType = "written";
    } else if (formatPref === "mcq") {
      qType = "mcq";
    } else {
      qType = idx % 3 === 2 ? "written" : "mcq";
    }

    let options = [];
    if (qType === "mcq") {
      options = pickMcqOptions(item, allScopeItems, rng);
      if (options.length < 4) {
        qType = "written";
        options = [];
      }
    }

    return {
      index: idx,
      itemId: item.id,
      qType,
      options,
      userAnswer: "",
      userAnswerLabel: "",
      answered: false,
      isCorrect: false,
    };
  });

  return { count, forcedWritten, questions };
}

export function createTestSession(
  meta,
  poolItems,
  allScopeItems,
  { questionCount, format = "auto", rng = Math.random } = {}
) {
  const built = buildTestQuestions(poolItems, allScopeItems, questionCount, format, rng);
  return {
    version: 2,
    mode: "test",
    format,
    questionCount: built.count,
    forcedWritten: built.forcedWritten,
    deckId: meta.deckId,
    deckTitle: meta.deckTitle,
    unitId: meta.unitId || "ALL",
    sectionId: meta.sectionId || "ALL",
    scopeTitle: meta.scopeTitle,
    isReviewWrong: Boolean(meta.isReviewWrong),
    shuffled: true,
    orderIds: built.questions.map((q) => q.itemId),
    questions: built.questions,
    currentIndex: 0,
    submitted: false,
    completed: false,
    updatedAt: Date.now(),
  };
}

export function updateTestAnswer(session, qIndex, value) {
  if (session.submitted) return session;
  const questions = session.questions.map((q, idx) =>
    idx === qIndex ? { ...q, userAnswer: value, answered: String(value || "").trim().length > 0 } : q
  );
  return {
    ...session,
    questions,
    currentIndex: qIndex,
    updatedAt: Date.now(),
  };
}

export function submitTestSession(session, itemMap) {
  if (session.submitted) return session; // prevents double-grading
  const graded = session.questions.map((q) => {
    const item = itemMap.get(q.itemId);
    if (!item) return q;
    if (q.qType === "mcq") {
      const picked = q.options.find((o) => o.id === q.userAnswer);
      const isCorrect = q.userAnswer === item.id;
      return {
        ...q,
        answered: Boolean(picked),
        userAnswerLabel: picked ? picked.label : "",
        isCorrect,
      };
    }
    const clean = String(q.userAnswer || "").trim();
    return {
      ...q,
      answered: clean.length > 0,
      userAnswerLabel: clean,
      isCorrect: gradeTypedAnswer(clean, item.term),
    };
  });

  return {
    ...session,
    questions: graded,
    submitted: true,
    completed: true,
    updatedAt: Date.now(),
  };
}

/* ---------------- Wrong Words & Mastery Progress Helpers ---------------- */
export function recordStudyOutcome(vocabProgress, { deckId, itemId, isCorrect, mode, unitId, sectionId }) {
  const now = Date.now();
  const next = {
    ...vocabProgress,
    learned: { ...(vocabProgress.learned || {}) },
    wrong: { ...(vocabProgress.wrong || {}) },
    practiced: { ...(vocabProgress.practiced || {}) },
  };
  const deckLearned = { ...(next.learned[deckId] || {}) };
  const deckWrong = { ...(next.wrong[deckId] || {}) };
  const deckPracticed = { ...(next.practiced[deckId] || {}) };

  deckPracticed[itemId] = {
    updatedAt: now,
    mode,
    unitId: unitId || "ALL",
    sectionId: sectionId || "ALL",
  };

  if (isCorrect) {
    const prev = deckLearned[itemId] || { correctCount: 0 };
    deckLearned[itemId] = {
      masteredAt: now,
      correctCount: (prev.correctCount || 0) + 1,
    };
    if (deckWrong[itemId]) {
      delete deckWrong[itemId];
    }
  } else {
    const prevW = deckWrong[itemId] || { count: 0 };
    deckWrong[itemId] = {
      count: (prevW.count || 0) + 1,
      updatedAt: now,
      mode,
      unitId: unitId || "ALL",
      sectionId: sectionId || "ALL",
    };
  }

  next.learned[deckId] = deckLearned;
  next.wrong[deckId] = deckWrong;
  next.practiced[deckId] = deckPracticed;
  return next;
}

export function getDeckWrongItemIds(vocabProgress, deckId, validItemIds = null) {
  const wrongMap = vocabProgress?.wrong?.[deckId];
  if (!wrongMap || typeof wrongMap !== "object") return [];
  const ids = Object.keys(wrongMap);
  if (!validItemIds) return ids;
  const allowed = validItemIds instanceof Set ? validItemIds : new Set(validItemIds);
  return ids.filter((id) => allowed.has(id));
}

export function getDeckMasteredCount(vocabProgress, deckId, validItemIds = null) {
  const learnedMap = vocabProgress?.learned?.[deckId];
  if (!learnedMap || typeof learnedMap !== "object") return 0;
  const ids = Object.keys(learnedMap);
  if (!validItemIds) return ids.length;
  const allowed = validItemIds instanceof Set ? validItemIds : new Set(validItemIds);
  return ids.filter((id) => allowed.has(id)).length;
}

/**
 * Count unique items that have completed at least one practice turn
 * (inferred safely from learned, wrong, or practiced maps for backward compatibility).
 */
export function getDeckPracticedCount(vocabProgress, deckId, validItemIds = null) {
  const learnedMap = vocabProgress?.learned?.[deckId] || {};
  const wrongMap = vocabProgress?.wrong?.[deckId] || {};
  const practicedMap = vocabProgress?.practiced?.[deckId] || {};
  const seen = new Set([
    ...Object.keys(learnedMap),
    ...Object.keys(wrongMap),
    ...Object.keys(practicedMap),
  ]);
  if (!validItemIds) return seen.size;
  let count = 0;
  for (const id of validItemIds) {
    if (seen.has(id)) count++;
  }
  return count;
}

/**
 * Format progress ratio (0..1) into an integer percentage.
 * Strictly returns 100 ONLY when isCompleted === true (never rounds 99.6% up to 100%).
 */
export function formatProgressPercent(ratio, isCompleted) {
  if (isCompleted) return 100;
  const r = Number(ratio) || 0;
  if (r <= 0) return 0;
  return Math.min(99, Math.max(1, Math.round(r * 100)));
}

/**
 * Single source of truth for vocabulary scope progress across /vocab and /progress.
 * Keeps practiced (unique >= 1 turn), mastered ("Đã nhớ"), and wrong ("Cần ôn") separate.
 */
export function computeVocabScopeMetrics(vocabProgress, deckId, items = []) {
  const ids = items.map((it) => it.id);
  const total = ids.length;
  const practiced = getDeckPracticedCount(vocabProgress, deckId, ids);
  const mastered = getDeckMasteredCount(vocabProgress, deckId, ids);
  const wrongIds = getDeckWrongItemIds(vocabProgress, deckId, ids);
  const wrong = wrongIds.length;
  const completed = total > 0 && practiced >= total;
  const ratio = total > 0 ? Math.min(1, practiced / total) : 0;
  return {
    total,
    practiced,
    mastered,
    wrong,
    wrongIds,
    completed,
    ratio,
    percent: formatProgressPercent(ratio, completed),
  };
}

export function getSessionWrongIds(session) {
  if (!session) return [];
  if (session.mode === "flashcards") {
    return Object.entries(session.results || {})
      .filter(([, verdict]) => verdict === "review")
      .map(([id]) => id);
  }
  if (session.mode === "learn") {
    return Array.from(new Set(session.missedIds || []));
  }
  if (session.mode === "test") {
    return Array.from(
      new Set((session.questions || []).filter((q) => !q.isCorrect).map((q) => q.itemId))
    );
  }
  return [];
}

export function getSessionProgressSummary(session) {
  if (!session) return null;
  if (session.mode === "flashcards") {
    const total = session.orderIds?.length || 0;
    const done = Object.keys(session.results || {}).length;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  if (session.mode === "learn") {
    const total = session.orderIds?.length || 0;
    const done = session.masteredIds?.length || 0;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  if (session.mode === "test") {
    const total = session.questions?.length || 0;
    const done = (session.questions || []).filter((q) => q.answered).length;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  return null;
}

/**
 * Validate whether a saved resume session still resolves against current deck items.
 * Preserves exact shuffled orderIds while filtering out any deleted items cleanly.
 */
export function hydrateResumeSession(savedSession, currentItems) {
  if (!savedSession || savedSession.completed) return null;
  const itemMap = new Map(currentItems.map((it) => [it.id, it]));
  if (!itemMap.size) return null;

  if (savedSession.mode === "flashcards") {
    const validOrder = (savedSession.orderIds || []).filter((id) => itemMap.has(id));
    if (!validOrder.length) return null;
    const idx = Math.min(Math.max(0, savedSession.currentIndex || 0), validOrder.length - 1);
    return { ...savedSession, orderIds: validOrder, currentIndex: idx };
  }

  if (savedSession.mode === "learn") {
    const validQueue = (savedSession.queue || []).filter((step) => itemMap.has(step.itemId));
    if (!validQueue.length) return null;
    return { ...savedSession, queue: validQueue };
  }

  if (savedSession.mode === "test") {
    const validQs = (savedSession.questions || []).filter((q) => itemMap.has(q.itemId));
    if (!validQs.length) return null;
    const idx = Math.min(Math.max(0, savedSession.currentIndex || 0), validQs.length - 1);
    return { ...savedSession, questions: validQs, currentIndex: idx };
  }

  return null;
}
