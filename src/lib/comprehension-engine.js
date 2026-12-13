/**
 * Pure comprehension engine for Reading (/reading) and Listening (/listening).
 * - Zero DOM dependencies; fully unit-testable.
 * - Phrase segmentation for Reading contextual definitions (no innerHTML).
 * - Cloze blank splitting, hint masking, and grading for Listening.
 */

export function normalizeClozeInput(str) {
  return String(str || "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[.,!?;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Segment a Reading sentence into plain text runs and clickable difficult-phrase tokens.
 * Longest phrase wins when overlapping; case-insensitive matching while preserving exact casing.
 */
export function segmentSentenceWithPhrases(sentence, phrases = []) {
  const text = String(sentence || "");
  if (!text || !Array.isArray(phrases) || !phrases.length) {
    return [{ type: "text", text }];
  }

  const ordered = phrases
    .filter((p) => p && typeof p.phrase === "string" && p.phrase.trim().length > 0)
    .slice()
    .sort((a, b) => b.phrase.length - a.phrase.length);

  if (!ordered.length) return [{ type: "text", text }];

  const lower = text.toLowerCase();
  const matches = [];

  for (const item of ordered) {
    const needle = item.phrase.trim().toLowerCase();
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      const found = lower.indexOf(needle, searchFrom);
      if (found === -1) break;
      const end = found + needle.length;
      const beforeCh = found > 0 ? lower[found - 1] : " ";
      const afterCh = end < lower.length ? lower[end] : " ";
      const boundaryOk = !/[a-z0-9]/i.test(beforeCh) && !/[a-z0-9]/i.test(afterCh);
      const overlaps = matches.some((m) => found < m.end && end > m.start);
      if (boundaryOk && !overlaps) {
        matches.push({ start: found, end, phraseObj: item });
      }
      searchFrom = found + needle.length;
    }
  }

  if (!matches.length) return [{ type: "text", text }];
  matches.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ type: "text", text: text.slice(cursor, m.start) });
    }
    segments.push({
      type: "phrase",
      text: text.slice(m.start, m.end),
      phraseObj: m.phraseObj,
    });
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({ type: "text", text: text.slice(cursor) });
  }
  return segments;
}

/**
 * Grade a Reading exercise (main idea + evidence sentence).
 */
export function gradeReadingExercise(exercise, { mainIdeaIndex, evidenceIndex }) {
  const mainIdeaCorrect = Number(mainIdeaIndex) === exercise.mainIdea.correctIndex;
  const evidenceCorrect = Number(evidenceIndex) === exercise.evidenceSentenceIndex;
  const score = (mainIdeaCorrect ? 1 : 0) + (evidenceCorrect ? 1 : 0);
  return {
    mainIdeaCorrect,
    evidenceCorrect,
    score,
    maxScore: 2,
    allCorrect: mainIdeaCorrect && evidenceCorrect,
    correctMainIdeaIndex: exercise.mainIdea.correctIndex,
    correctEvidenceIndex: exercise.evidenceSentenceIndex,
  };
}

/**
 * Split a Listening sentence into { before, target, after } around the target blank phrase.
 */
export function splitLineByBlank(lineText, answer) {
  const text = String(lineText || "");
  const needle = String(answer || "").trim();
  if (!text || !needle) return null;
  const idx = text.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return null;
  return {
    before: text.slice(0, idx),
    target: text.slice(idx, idx + needle.length),
    after: text.slice(idx + needle.length),
  };
}

/**
 * Create a masked letter hint for a fill-in-the-blank target (first letter of each word shown).
 */
export function buildBlankHintMask(answer) {
  const words = String(answer || "").trim().split(/\s+/);
  return words
    .map((w) => {
      let seenLetter = false;
      let out = "";
      for (let i = 0; i < w.length; i++) {
        const ch = w[i];
        if (!/[a-zA-Z0-9]/.test(ch)) {
          out += ch;
        } else if (!seenLetter) {
          out += ch;
          seenLetter = true;
        } else {
          out += "_";
        }
      }
      return out;
    })
    .join(" ");
}

/**
 * Check a learner's fill-in answer against a Listening line's blank specification.
 */
export function gradeClozeBlank(userInput, blankObj) {
  const clean = normalizeClozeInput(userInput);
  if (!clean || !blankObj) return false;
  const accepted = [blankObj.answer, ...(Array.isArray(blankObj.accept) ? blankObj.accept : [])]
    .filter(Boolean)
    .map(normalizeClozeInput);
  return accepted.includes(clean);
}

/**
 * Grade a Listening exercise (Step 1 main idea + Step 2 per-sentence cloze blanks).
 */
export function gradeListeningExercise(exercise, { mainIdeaIndex, blankAnswers = {} }) {
  const mainIdeaCorrect = Number(mainIdeaIndex) === exercise.mainIdea.correctIndex;
  const blankResults = [];

  (exercise.lines || []).forEach((line, lineIdx) => {
    if (!line.blank) return;
    const rawUser = String(blankAnswers[lineIdx] || "").trim();
    const isCorrect = gradeClozeBlank(rawUser, line.blank);
    blankResults.push({
      lineIndex: lineIdx,
      userAnswer: rawUser,
      expected: line.blank.answer,
      isCorrect,
    });
  });

  const correctBlanks = blankResults.filter((r) => r.isCorrect).length;
  const totalBlanks = blankResults.length;
  const totalPoints = 1 + totalBlanks;
  const earnedPoints = (mainIdeaCorrect ? 1 : 0) + correctBlanks;

  return {
    mainIdeaCorrect,
    blankResults,
    correctBlanks,
    totalBlanks,
    earnedPoints,
    totalPoints,
    scorePct: totalPoints ? Math.round((earnedPoints / totalPoints) * 100) : 100,
    allCorrect: mainIdeaCorrect && correctBlanks === totalBlanks,
  };
}

/**
 * Shared UI constants & pure helpers for Reading (/reading) and Listening (/listening).
 */
export const OPTION_LETTERS = ["A", "B", "C", "D"];

export const COMP_FILTER_TABS = [
  { id: "ALL", label: "Tất cả" },
  { id: "lesson-1", label: "Lesson 1" },
  { id: "lesson-2", label: "Lesson 2" },
  { id: "lesson-3", label: "Lesson 3" },
  { id: "lesson-4", label: "Lesson 4" },
  { id: "review-exam", label: "Ôn tập & Đề Unit" },
  { id: "quick", label: "Khởi động nhanh" },
];

export function getExerciseFilterBucket(item) {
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

export function formatExercisePillLabel(item, quickIndex, levelMetaMap = {}) {
  if (!item) return "";
  if (item.category === "unit-exam") return "Đề tổng hợp";
  if (item.category === "review") return "Ôn tập Unit";
  if (item.isLegacy || item.category === "quick") return `Nhanh ${quickIndex}`;
  const secMatch = String(item.sectionId || "").match(/lesson-(\d)/);
  const lPrefix = secMatch ? `L${secMatch[1]}` : "Bài";
  const lvl = levelMetaMap[item.level]?.short || "";
  return lvl ? `${lPrefix} · ${lvl}` : lPrefix;
}

/**
 * Normalize punctuation & whitespace for quote/sentence matching.
 */
function normalizeMatchText(str) {
  return String(str || "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Check whether a paragraph sentence overlaps a question's verbatim evidenceQuote
 * (handles smart quotes, whitespace, partial quotes, and multi-sentence quotes).
 */
export function doesSentenceMatchQuote(sentence, quote) {
  const s = normalizeMatchText(sentence);
  const q = normalizeMatchText(quote);
  if (!s || !q) return false;
  if (s.includes(q)) return true;
  if (q.length >= 20 && s.includes(q.slice(0, 28))) return true;
  if (s.length >= 18 && q.includes(s)) return true;
  // Handle a multi-sentence quote starting near the end of sentence 1 and ending in sentence 2
  const tail = q.slice(-28);
  if (q.length >= 36 && s.includes(tail)) return true;
  return false;
}

/**
 * Detect whether an exercise uses the upgraded multi-question exam format.
 */
export function isMultiQuestionExercise(exercise) {
  return Boolean(exercise && Array.isArray(exercise.questions) && exercise.questions.length > 0);
}

/**
 * Normalize a Reading exercise's body into paragraph objects:
 * [{ label, sentences: string[] }]
 * Supports both multi-paragraph upgraded passages and legacy 4-sentence passages.
 */
export function getReadingParagraphs(exercise) {
  if (!exercise) return [];
  if (Array.isArray(exercise.paragraphs) && exercise.paragraphs.length > 0) {
    return exercise.paragraphs.map((p, idx) => ({
      label: p?.label || `Đoạn ${idx + 1}`,
      sentences: Array.isArray(p?.sentences) ? p.sentences : [],
    }));
  }
  return [
    {
      label: "Đoạn văn",
      sentences: Array.isArray(exercise.sentences) ? exercise.sentences : [],
    },
  ];
}

/**
 * Flatten a Reading exercise into a plain array of sentences (for TTS and Highlight-to-Translate).
 */
export function getReadingFlatSentences(exercise) {
  return getReadingParagraphs(exercise).flatMap((p) => p.sentences);
}

/**
 * Grade an upgraded multi-question Reading or Listening exercise (A/B/C/D MCQs).
 * answersMap: { [questionIndex]: selectedOptionIndex }
 */
export function gradeMultiQuestionExercise(exercise, answersMap = {}) {
  const questions = Array.isArray(exercise?.questions) ? exercise.questions : [];
  const results = questions.map((q, idx) => {
    const raw = answersMap[idx];
    const selectedIndex =
      raw !== null && raw !== undefined && raw !== "" ? Number(raw) : null;
    const isCorrect = selectedIndex !== null && selectedIndex === q.correctIndex;
    return {
      index: idx,
      id: q.id || `q-${idx + 1}`,
      type: q.type || "Comprehension",
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
    };
  });

  const score = results.filter((r) => r.isCorrect).length;
  const maxScore = questions.length;
  const wrongQuestionIndices = results.filter((r) => !r.isCorrect).map((r) => r.index);

  return {
    results,
    score,
    maxScore,
    earnedPoints: score,
    totalPoints: maxScore,
    scorePct: maxScore ? Math.round((score / maxScore) * 100) : 100,
    allCorrect: maxScore > 0 && score === maxScore,
    wrongQuestionIndices,
  };
}

/**
 * Compute Unit-level or global completion statistics for Reading or Listening.
 */
export function getUnitCompletionStats(exercises, progressMap = {}, unitId = "ALL") {
  const scoped =
    unitId === "ALL" ? exercises : exercises.filter((ex) => ex.unitId === unitId);
  let completedCount = 0;
  let perfectCount = 0;
  for (const ex of scoped) {
    const rec = progressMap?.[ex.id];
    if (rec?.completed) {
      completedCount++;
      if (rec.allCorrect) perfectCount++;
    }
  }
  return {
    total: scoped.length,
    completedCount,
    perfectCount,
    pct: scoped.length ? Math.round((completedCount / scoped.length) * 100) : 0,
  };
}
