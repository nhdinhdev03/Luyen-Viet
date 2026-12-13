import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ENT503_DECK_ID,
  ENT503_UNITS,
  ENT503_EXPECTED_TOTAL,
} from "../src/data/summit-ent503.js";
import {
  normalizeSearchText,
  getSummitItemsByScope,
  filterVocabItems,
  countSummitTotal,
  formatSummitScopeTitle,
} from "../src/lib/search.js";
import { parseImportText } from "../src/lib/import-parser.js";
import {
  createFlashcardsSession,
  markFlashcardResult,
  createLearnSession,
  answerLearnStep,
  createTestSession,
  updateTestAnswer,
  submitTestSession,
  recordStudyOutcome,
  getDeckWrongItemIds,
  getDeckPracticedCount,
  computeVocabScopeMetrics,
  getSessionWrongIds,
  hydrateResumeSession,
} from "../src/lib/study-engine.js";
import {
  buildParsedEssay,
  applyTypedChar,
  applySingleCharHint,
  applyBackspace,
  serializeEssayProgress,
  lookupLocalMeaning,
} from "../src/lib/essay-engine.js";
import {
  encodeSyncCode,
  decodeSyncPayload,
  collectSyncPayload,
  applySyncPayload,
} from "../src/lib/backup.js";
import { STORAGE_KEYS, normalizeVocabProgress } from "../src/lib/storage.js";
import {
  READING_PASSAGES,
  READING_CATALOG,
  loadReadingUnit,
} from "../src/data/reading-ent503.js";
import {
  LISTENING_EXERCISES,
  LISTENING_CATALOG,
  loadListeningUnit,
} from "../src/data/listening-ent503.js";
import {
  segmentSentenceWithPhrases,
  gradeReadingExercise,
  splitLineByBlank,
  buildBlankHintMask,
  gradeListeningExercise,
  getUnitCompletionStats,
  isMultiQuestionExercise,
  getReadingParagraphs,
  getReadingFlatSentences,
  gradeMultiQuestionExercise,
  getExerciseFilterBucket,
  formatExercisePillLabel,
  doesSentenceMatchQuote,
} from "../src/lib/comprehension-engine.js";
import {
  formatProgressPercent,
  computeUnitProgress,
  computeAllUnitsProgress,
  resolveTopResumeCard,
} from "../src/lib/progress-engine.js";
import { isValidFrontendRoute } from "../server.mjs";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function makeSeededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe("Summit 2 ENT503 dataset & combined search", () => {
  it("contains exactly 952 items across 10 units and keeps Review items", () => {
    assert.equal(ENT503_UNITS.length, 10);
    assert.equal(countSummitTotal(ENT503_UNITS), ENT503_EXPECTED_TOTAL);
    const u01Review = getSummitItemsByScope(ENT503_UNITS, "u01", "u01-review");
    assert.ok(u01Review.length > 0, "Review section should preserve its own items");
  });

  it("matches Vietnamese without diacritics and handles đ/d equivalence", () => {
    assert.equal(normalizeSearchText("Đơn xin việc"), "don xin viec");
    assert.equal(normalizeSearchText("đào tạo"), "dao tao");

    const previewItems = getSummitItemsByScope(ENT503_UNITS, "u01", "u01-preview");
    const foundViNoAccent = filterVocabItems(previewItems, "don xin viec");
    assert.ok(
      foundViNoAccent.some((it) => it.term === "job application"),
      "Unaccented Vietnamese with d instead of đ should match 'đơn xin việc'"
    );

    const foundEn = filterVocabItems(previewItems, "employment");
    assert.ok(foundEn.length >= 2);
  });
});

describe("Import parser with line-by-line error reporting", () => {
  it("parses CSV with quoted commas and reports exact error line numbers without losing valid items", () => {
    const raw = [
      'job application,đơn xin việc',
      '"keep up, fast","theo kịp, nhanh"',
      'broken csv line without comma',
      'empty meaning,',
      'training,đào tạo',
    ].join("\n");

    const res = parseImportText(raw, { termMode: "comma", cardMode: "newline" });
    assert.equal(res.items.length, 3);
    assert.equal(res.items[1].term, "keep up, fast");
    assert.equal(res.items[1].meaning, "theo kịp, nhanh");
    assert.equal(res.errors.length, 2);
    assert.equal(res.errors[0].lineNumber, 3);
    assert.equal(res.errors[1].lineNumber, 4);
  });

  it("supports swap columns and auto smart-split", () => {
    const raw = "đơn xin việc\tjob application\nđào tạo - training";
    const res = parseImportText(raw, { termMode: "auto", swapCols: true });
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].term, "job application");
    assert.equal(res.items[0].meaning, "đơn xin việc");
    assert.equal(res.items[1].term, "training");
  });
});

describe("Study engine: exact resume, no double-score, deduplicated wrong words", () => {
  const sampleItems = [
    { id: "a", term: "apply", pos: "động từ", meaning: "nộp đơn", example: "Apply now." },
    { id: "b", term: "career", pos: "danh từ", meaning: "sự nghiệp", example: "A good career." },
    { id: "c", term: "goal", pos: "danh từ", meaning: "mục tiêu", example: "Set a goal." },
    { id: "d", term: "skill", pos: "danh từ", meaning: "kỹ năng", example: "Learn a skill." },
  ];

  it("preserves exact shuffled order on Learn resume and never double-scores answered step", () => {
    const rng = makeSeededRng(101);
    const meta = {
      deckId: ENT503_DECK_ID,
      deckTitle: "Summit 2",
      unitId: "u01",
      sectionId: "u01-preview",
      scopeTitle: "Unit 1 · Preview",
    };
    let sess = createLearnSession(meta, sampleItems, sampleItems, { style: "mcq", rng });
    const originalOrder = sess.orderIds.slice();
    const firstStep = sess.queue[0];

    // Wrong answer on first step -> re-queued & recorded in missedIds
    const r1 = answerLearnStep(sess, { isCorrect: false, userAnswerLabel: "wrong" }, sampleItems, rng);
    assert.equal(r1.alreadyScored, false);
    sess = r1.session;
    assert.deepEqual(sess.missedIds, [firstStep.itemId]);
    assert.equal(sess.attempts, 1);

    // Hydrate after simulated F5 reload
    const restored = hydrateResumeSession(JSON.parse(JSON.stringify(sess)), sampleItems);
    assert.deepEqual(restored.orderIds, originalOrder);
    assert.equal(restored.attempts, 1);
    assert.equal(restored.queue.length, sess.queue.length);

    // If same item is missed AGAIN later, missedIds must still deduplicate it to 1 entry!
    const retryPos = restored.queue.findIndex((s) => s.itemId === firstStep.itemId);
    assert.ok(retryPos >= 0);
    let cur = restored;
    for (let i = 0; i < retryPos; i++) {
      cur = answerLearnStep(cur, { isCorrect: true }, sampleItems, rng).session;
    }
    cur = answerLearnStep(cur, { isCorrect: false }, sampleItems, rng).session;
    assert.deepEqual(getSessionWrongIds(cur), [firstStep.itemId]);
  });

  it("forces written fallback in Test when < 4 distinct meanings and prevents double grading", () => {
    const small = sampleItems.slice(0, 3);
    let test = createTestSession(
      { deckId: "d1", deckTitle: "Small", scopeTitle: "Small" },
      small,
      small,
      { questionCount: 3, format: "mcq", rng: makeSeededRng(7) }
    );
    assert.equal(test.forcedWritten, true);
    assert.ok(test.questions.every((q) => q.qType === "written"));

    test = updateTestAnswer(test, 0, small.find((x) => x.id === test.questions[0].itemId).term);
    test = updateTestAnswer(test, 1, "wrong");
    const itemMap = new Map(small.map((x) => [x.id, x]));
    const graded = submitTestSession(test, itemMap);
    assert.equal(graded.submitted, true);
    assert.equal(graded.questions[0].isCorrect, true);
    assert.equal(graded.questions[1].isCorrect, false);
    // Calling submit again is a strict no-op
    assert.equal(submitTestSession(graded, itemMap), graded);
  });

  it("tracks Flashcards 'Cần ôn' and 'Đã nhớ' into persistent wrongWords store", () => {
    let fc = createFlashcardsSession(
      { deckId: "d1", deckTitle: "Deck", scopeTitle: "Deck" },
      sampleItems,
      { shuffled: true, rng: makeSeededRng(5) }
    );
    const firstId = fc.orderIds[0];
    fc = markFlashcardResult(fc, firstId, "review");
    let prog = normalizeVocabProgress({});
    prog = recordStudyOutcome(prog, { deckId: "d1", itemId: firstId, isCorrect: false, mode: "flashcards" });
    assert.deepEqual(getDeckWrongItemIds(prog, "d1"), [firstId]);

    // Later marked known -> cleared from wrongWords
    prog = recordStudyOutcome(prog, { deckId: "d1", itemId: firstId, isCorrect: true, mode: "flashcards" });
    assert.deepEqual(getDeckWrongItemIds(prog, "d1"), []);
  });
});

describe("Essay engine: strict 1-char hint, stop/free typing, progress persistence", () => {
  it("enforces single-char hint invariant and restores saved sentence progress", () => {
    const essay = {
      id: "essay-1",
      title: "Test Essay",
      en: "Clear goals help. Keep going!",
      vn: ["Mục tiêu rõ ràng có ích.", "Tiếp tục cố gắng!"],
    };
    let sess = buildParsedEssay(essay, {});
    assert.equal(sess.sentences.length, 2);
    assert.equal(lookupLocalMeaning("helps"), "giúp");
    assert.equal(lookupLocalMeaning("clear"), "rõ ràng");

    // Request 1-char hint in mask mode
    const h1 = applySingleCharHint(sess, "mask", false);
    assert.equal(h1.hinted, true);
    assert.equal(h1.session.hintsUsedCount, 1);
    assert.equal(h1.session.sentences[0].words[0].hintedCharIndex, 0);

    // Pressing Tab again before typing 'C' must NOT reveal index 1!
    const h2 = applySingleCharHint(h1.session, "mask", false);
    assert.equal(h2.hinted, false);
    assert.equal(h2.session.hintsUsedCount, 1);

    // Type 'c' (case-insensitive) -> advances to index 1
    let res = applyTypedChar(h1.session, "c", { mode: "mask", errMode: "stop", now: 1000 });
    assert.equal(res.event, "correct");
    assert.equal(res.session.sentences[0].typedCharIndex, 1);

    // Serialize & restore progress
    const saved = serializeEssayProgress(res.session);
    const restored = buildParsedEssay(essay, {}, saved);
    assert.equal(restored.sentences[0].typedCharIndex, 1);

    // Free mode wrong char + backspace
    let free = applyTypedChar(restored, "x", { mode: "mask", errMode: "free", now: 2000 });
    assert.equal(free.event, "wrong_free");
    assert.equal(free.session.sentences[0].typedCharIndex, 2);
    const backed = applyBackspace(free.session, "free");
    assert.equal(backed.sentences[0].typedCharIndex, 1);
  });
});

describe("Backup VQ1 / JSON backward compatibility & non-destructive migration", () => {
  it("decodes legacy VQ1 payload, merges without wiping local data, and preserves legacy progress keys", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.ESSAYS]: JSON.stringify([
        { id: "local-e1", title: "Local Essay", en: "Local sentence.", vn: ["Câu cục bộ."] },
      ]),
      [STORAGE_KEYS.VOCAB_PROGRESS]: JSON.stringify({ legacyCount: 12 }),
    });

    // Build an authentic legacy VQ1 v3 payload (exact format from original src/studio.js)
    const legacyPayload = {
      app: "vocaquill",
      v: 3,
      exportedAt: "2026-01-01T00:00:00.000Z",
      essays: [{ id: "old-e1", title: "Legacy Essay", en: "Hello world.", vn: ["Xin chào thế giới."] }],
      essayProgress: { "old-e1": { currentSentenceIndex: 0, sentences: [] } },
      vocabDecks: [
        {
          id: "vdeck-legacy",
          title: "Bộ cũ tiếng Việt",
          items: [{ id: "i1", term: "resilient", meaning: "kiên cường" }],
        },
      ],
      vocabProgress: { oldMetric: true },
      ent503Scope: { unitId: "u03", sectionId: "u03-lesson-1" },
      wordDictCache: { resilient: "kiên cường" },
      prefs: { theme: "dark", speechLocale: "en-GB", speechRate: 1.25, speechPitch: 1, autoSpeakDone: true },
    };

    const code = encodeSyncCode(legacyPayload);
    assert.ok(code.startsWith("VQ1:"));
    const decoded = decodeSyncPayload(code);
    assert.equal(decoded.vocabDecks[0].title, "Bộ cũ tiếng Việt");

    // Merge mode: must keep local-e1 AND add old-e1 + vdeck-legacy + preserve legacyCount
    applySyncPayload(decoded, false, storage);
    const collected = collectSyncPayload(storage);
    assert.equal(collected.essays.length, 2);
    assert.equal(collected.vocabDecks.length, 1);
    assert.equal(collected.vocabProgress.legacyCount, 12);
    assert.equal(collected.vocabProgress.oldMetric, true);
    assert.equal(collected.prefs.theme, "dark");
    assert.equal(collected.prefs.speechLocale, "en-GB");
    assert.equal(collected.prefs.speechRate, 1.25);
    assert.ok(storage.getItem(STORAGE_KEYS.VOCAB_PROGRESS_LEGACY_BACKUP), "Legacy v1 backup preserved");

    // Replace mode: replaces essays with incoming only
    applySyncPayload(decoded, true, storage);
    const replaced = collectSyncPayload(storage);
    assert.equal(replaced.essays.length, 1);
    assert.equal(replaced.essays[0].id, "old-e1");
  });
});

describe("Server frontend route fallback whitelist", () => {
  it("allows valid SPA routes and rejects unknown paths", () => {
    assert.equal(isValidFrontendRoute("/"), true);
    assert.equal(isValidFrontendRoute("/essay"), true);
    assert.equal(isValidFrontendRoute("/vocab"), true);
    assert.equal(isValidFrontendRoute("/vocab/builtin-summit-2-ent503"), true);
    assert.equal(isValidFrontendRoute("/vocab/vdeck-123/study/learn"), true);
    assert.equal(isValidFrontendRoute("/vocab/builtin-summit-2-ent503/room/live/482915"), true);
    assert.equal(isValidFrontendRoute("/room/join"), true);
    assert.equal(isValidFrontendRoute("/reading"), true);
    assert.equal(isValidFrontendRoute("/reading/u03/u03-r2"), true);
    assert.equal(isValidFrontendRoute("/listening"), true);
    assert.equal(isValidFrontendRoute("/listening/u09/u09-l5"), true);
    assert.equal(isValidFrontendRoute("/progress"), true);

    assert.equal(isValidFrontendRoute("/nonexistent"), false);
    assert.equal(isValidFrontendRoute("/reading/invalid-unit"), false);
    assert.equal(isValidFrontendRoute("/vocab/d1/study/unknownmode"), false);
    assert.equal(isValidFrontendRoute("/assets/missing.js"), false);
  });
});

describe("Reading & Listening datasets and comprehension engine", () => {
  it("provides 5-10 Reading and 5-10 Listening exercises for every Summit 2 Unit", () => {
    for (const unit of ENT503_UNITS) {
      const r = READING_PASSAGES.filter((p) => p.unitId === unit.id);
      const l = LISTENING_EXERCISES.filter((ex) => ex.unitId === unit.id);
      assert.ok(r.length >= 5 && r.length <= 10, `Reading count for ${unit.id} should be 5-10`);
      assert.ok(l.length >= 5 && l.length <= 10, `Listening count for ${unit.id} should be 5-10`);
    }
  });

  it("segments Reading difficult phrases cleanly and grades main idea + evidence", () => {
    const p = READING_PASSAGES[0];
    const segs = segmentSentenceWithPhrases(p.sentences[0], p.phrases);
    assert.ok(segs.some((s) => s.type === "phrase" && s.phraseObj.phrase === "job application"));

    const perfect = gradeReadingExercise(p, {
      mainIdeaIndex: p.mainIdea.correctIndex,
      evidenceIndex: p.evidenceSentenceIndex,
    });
    assert.equal(perfect.allCorrect, true);
    assert.equal(perfect.score, 2);

    const partial = gradeReadingExercise(p, {
      mainIdeaIndex: p.mainIdea.correctIndex,
      evidenceIndex: (p.evidenceSentenceIndex + 1) % p.sentences.length,
    });
    assert.equal(partial.allCorrect, false);
    assert.equal(partial.score, 1);
  });

  it("splits Listening blanks, masks letter hints, and grades cloze + main idea", () => {
    const ex = LISTENING_EXERCISES[0];
    const firstBlankIdx = ex.lines.findIndex((ln) => ln.blank);
    assert.ok(firstBlankIdx >= 0);

    const split = splitLineByBlank(ex.lines[firstBlankIdx].text, ex.lines[firstBlankIdx].blank.answer);
    assert.ok(split && split.target.toLowerCase() === ex.lines[firstBlankIdx].blank.answer.toLowerCase());
    assert.equal(buildBlankHintMask("job application"), "j__ a__________");

    const answers = {};
    ex.lines.forEach((ln, idx) => {
      if (ln.blank) answers[idx] = `  ${ln.blank.answer.toUpperCase()}  `;
    });
    const graded = gradeListeningExercise(ex, {
      mainIdeaIndex: ex.mainIdea.correctIndex,
      blankAnswers: answers,
    });
    assert.equal(graded.allCorrect, true);
    assert.equal(graded.scorePct, 100);

    const stats = getUnitCompletionStats(
      LISTENING_EXERCISES,
      { [ex.id]: { completed: true, allCorrect: true } },
      ex.unitId
    );
    assert.equal(stats.completedCount, 1);
    assert.equal(stats.total, 6);
  });
});

describe("Progress engine (/progress): consistent math, scoping, drafts, and resume isolation", () => {
  it("computes average across content-bearing activities (50% vocab + 100% reading = 75%), excludes empty skills, and never shows 100% for empty units", () => {
    const miniUnit = {
      id: "u-mini",
      number: 1,
      displayTitle: "01. Mini Unit",
      title: "Mini Unit",
      sections: [
        {
          id: "u-mini-l1",
          label: "Lesson 1",
          items: [
            { id: "m1", term: "one", meaning: "một" },
            { id: "m2", term: "two", meaning: "hai" },
          ],
        },
      ],
    };
    const miniReading = [
      { id: "mini-r1", unitId: "u-mini", title: "R1", lessonTag: "Lesson 1", sentences: ["A."], phrases: [], mainIdea: { options: ["a", "b", "c", "d"], correctIndex: 0 }, evidenceSentenceIndex: 0 },
    ];

    // 1 of 2 vocab practiced (50%) + 1 reading completed (100%) -> avg = 75%, Writing has 0 items so excluded!
    let vp = normalizeVocabProgress({});
    vp = recordStudyOutcome(vp, { deckId: ENT503_DECK_ID, itemId: "m1", isCorrect: false, mode: "learn", unitId: "u-mini", sectionId: "u-mini-l1" });
    assert.equal(getDeckPracticedCount(vp, ENT503_DECK_ID, ["m1", "m2"]), 1);

    const res = computeUnitProgress(miniUnit, {
      readingPassages: miniReading,
      listeningExercises: [],
      vocabProgress: vp,
      readingProgress: { "mini-r1": { unitId: "u-mini", completed: true, allCorrect: true, accuracyPct: 100, wrongItems: [], attempts: 1 } },
      listeningProgress: {},
      essays: [],
      essayProgress: {},
      writingDrafts: {},
    });

    assert.equal(res.skills.writing.hasContent, false);
    assert.equal(res.skills.listening.hasContent, false);
    assert.equal(res.totalActivities, 2); // 1 vocab lesson + 1 reading passage (empty skills excluded)
    assert.equal(res.completedActivities, 1);
    assert.equal(res.percent, 75);
    assert.equal(res.skills.vocab.practicedItems, 1);
    assert.equal(res.skills.vocab.masteredItems, 0);
    assert.equal(res.skills.vocab.wrongCount, 1);

    // Reviewing mini-r1 a 2nd time must NOT increase completedActivities, totalActivities, or percent
    const resAfterReview = computeUnitProgress(miniUnit, {
      readingPassages: miniReading,
      listeningExercises: [],
      vocabProgress: vp,
      readingProgress: { "mini-r1": { unitId: "u-mini", completed: true, allCorrect: true, accuracyPct: 100, wrongItems: [], attempts: 2 } },
      listeningProgress: {},
      essays: [],
      essayProgress: {},
      writingDrafts: {},
    });
    assert.equal(resAfterReview.completedActivities, 1);
    assert.equal(resAfterReview.totalActivities, 2);
    assert.equal(resAfterReview.percent, 75);

    // Completely empty unit must NEVER show 100%
    const emptyUnit = { id: "u-empty", number: 99, displayTitle: "Empty", title: "Empty", sections: [] };
    const emptyRes = computeUnitProgress(emptyUnit, {
      readingPassages: [],
      listeningExercises: [],
      vocabProgress: normalizeVocabProgress({}),
    });
    assert.equal(emptyRes.totalActivities, 0);
    assert.equal(emptyRes.percent, 0);

    // Strict 100% guard: 99.7% ratio when not truly completed caps at 99%
    assert.equal(formatProgressPercent(0.997, false), 99);
    assert.equal(formatProgressPercent(1, true), 100);
  });

  it("strictly scopes wrong items by Unit (Unit 6 never leaks Unit 1 errors) and preserves Listening Câu 3 resume across isolated review", () => {
    const u01FirstItem = ENT503_UNITS[0].sections[0].items[0];
    let vp = normalizeVocabProgress({});
    vp = recordStudyOutcome(vp, {
      deckId: ENT503_DECK_ID,
      itemId: u01FirstItem.id,
      isCorrect: false,
      mode: "learn",
      unitId: "u01",
      sectionId: ENT503_UNITS[0].sections[0].id,
    });

    const readingProgress = {
      "u01-r1": { unitId: "u01", completed: true, allCorrect: false, accuracyPct: 50, wrongItems: ["evidence"], attempts: 1, updatedAt: 1000 },
    };
    const newerTs = Date.now() + 10_000;
    const listeningProgress = {
      "u01-l1": { unitId: "u01", completed: true, allCorrect: false, accuracyPct: 75, wrongLines: [1], wrongMainIdea: false, attempts: 2, updatedAt: 2000 },
      "u06-l2": {
        unitId: "u06",
        completed: false,
        draft: {
          step: 2,
          selectedMainIdea: 1,
          blankAnswers: { 0: "overbooked", 1: "delay" },
          currentLineIndex: 2, // Câu 3/4
          playCount: 1,
          updatedAt: newerTs,
        },
        updatedAt: newerTs,
      },
    };
    const resumeActivity = {
      skill: "listening",
      unitId: "u06",
      exerciseId: "u06-l2",
      currentLineIndex: 2,
      updatedAt: newerTs,
    };

    const all = computeAllUnitsProgress(ENT503_UNITS, {
      readingPassages: READING_PASSAGES,
      listeningExercises: LISTENING_EXERCISES,
      vocabProgress: vp,
      readingProgress,
      listeningProgress,
      essays: [],
      essayProgress: {},
      writingDrafts: {},
    });

    const u1 = all.units.find((u) => u.id === "u01");
    const u6 = all.units.find((u) => u.id === "u06");
    assert.equal(u1.skills.vocab.wrongCount, 1);
    assert.equal(u1.skills.reading.wrongCount, 1);
    assert.equal(u1.skills.listening.wrongCount, 1);
    // Unit 6 must have ZERO errors leaked from Unit 1!
    assert.equal(u6.totalWrongCount, 0);
    assert.equal(u6.skills.vocab.wrongCount, 0);
    assert.equal(u6.skills.reading.wrongCount, 0);
    assert.equal(u6.skills.listening.wrongCount, 0);
    // Most recently studied Unit should be u06 (ts=5000 > u01 ts=2000)
    assert.equal(all.mostRecentUnitId, "u06");

    // Top resume card must point straight to Unit 6 · Nghe · Bài 2 · Câu 3/4 even after reviewing u01-l1!
    const top = resolveTopResumeCard({
      resumeActivity,
      units: ENT503_UNITS,
      readingPassages: READING_PASSAGES,
      listeningExercises: LISTENING_EXERCISES,
      vocabProgress: vp,
      readingProgress,
      listeningProgress,
      essays: [],
      essayProgress: {},
      writingDrafts: {},
    });
    assert.ok(top);
    assert.equal(top.headline, "Unit 6 · Nghe · Bài 2 · Câu 3/4");
    assert.equal(top.url, "/listening/u06/u06-l2?resume=1");
  });

  it("treats writing drafts as in-progress (not completed) until explicitly completed", () => {
    const writingDrafts = {
      u06: { unitId: "u06", title: "My Travel Essay", en: "Traveling teaches patience.", vn: "", updatedAt: 6000 },
    };
    const u6 = computeUnitProgress(ENT503_UNITS[5], {
      readingPassages: READING_PASSAGES,
      listeningExercises: LISTENING_EXERCISES,
      vocabProgress: normalizeVocabProgress({}),
      writingDrafts,
    });
    assert.equal(u6.skills.writing.hasContent, true);
    assert.equal(u6.skills.writing.completedCount, 0);
    assert.equal(u6.skills.writing.items[0].status, "in_progress");
    assert.equal(u6.skills.writing.items[0].completed, false);
  });

  it("keeps 'completed 100%', 'answered correctly', and 'needs review' separate, and matches /vocab vs /progress metrics identically", () => {
    const unit1 = ENT503_UNITS[0];
    const sec0 = unit1.sections[0];
    let vp = normalizeVocabProgress({});
    // Practice ALL items in sec0: first item WRONG, rest CORRECT
    sec0.items.forEach((it, idx) => {
      vp = recordStudyOutcome(vp, {
        deckId: ENT503_DECK_ID,
        itemId: it.id,
        isCorrect: idx !== 0,
        mode: "learn",
        unitId: unit1.id,
        sectionId: sec0.id,
      });
    });

    const vocabViewMetrics = computeVocabScopeMetrics(vp, ENT503_DECK_ID, sec0.items);
    const progUnit = computeUnitProgress(unit1, {
      readingPassages: READING_PASSAGES,
      listeningExercises: LISTENING_EXERCISES,
      vocabProgress: vp,
      readingProgress: {
        "u01-r1": { unitId: "u01", completed: true, allCorrect: false, accuracyPct: 50, wrongItems: ["evidence"], attempts: 1 },
      },
      listeningProgress: {},
    });
    const progSec0 = progUnit.skills.vocab.lessons[0];

    // Exact parity between /vocab and /progress!
    assert.equal(vocabViewMetrics.percent, progSec0.percent);
    assert.equal(vocabViewMetrics.practiced, progSec0.practiced);
    assert.equal(vocabViewMetrics.mastered, progSec0.mastered);
    assert.equal(vocabViewMetrics.wrong, progSec0.wrong);

    // Completed 100% of items practiced while STILL keeping 1 item in "Cần ôn"!
    assert.equal(progSec0.completed, true);
    assert.equal(progSec0.percent, 100);
    assert.equal(progSec0.mastered, sec0.items.length - 1);
    assert.equal(progSec0.wrong, 1);

    // Reading passage is completed (100% activity progress) while STILL having 50% accuracy & 1 wrong item!
    const progR1 = progUnit.skills.reading.items[0];
    assert.equal(progR1.completed, true);
    assert.equal(progR1.percent, 100);
    assert.equal(progR1.accuracyPct, 50);
    assert.equal(progR1.wrongCount, 1);

    // Every single Unit & Lesson produces a clean scope title with no "undefined"
    for (const u of ENT503_UNITS) {
      assert.ok(!formatSummitScopeTitle(ENT503_UNITS, u.id, "ALL").includes("undefined"));
      for (const s of u.sections) {
        assert.ok(!formatSummitScopeTitle(ENT503_UNITS, u.id, s.id).includes("undefined"));
      }
    }
  });

  it("round-trips personal decks, essays, independent Unit 1 & Unit 6 drafts, and all skill progress through VQ1 and JSON backup", () => {
    const srcStore = createMemoryStorage({
      [STORAGE_KEYS.ESSAYS]: JSON.stringify([
        { id: "e-u1", unitId: "u01", title: "U1 Essay", en: "Goals guide daily work.", vn: ["Mục tiêu dẫn lối."] },
      ]),
      [STORAGE_KEYS.ESSAY_PROGRESS]: JSON.stringify({
        "e-u1": { currentSentenceIndex: 0, sentences: [{ isCompleted: false, typedCharIndex: 4, typedWordIndex: 0, wrongChars: [] }], completedExplicitly: false, updatedAt: 1000 },
      }),
      [STORAGE_KEYS.VOCAB_DECKS]: JSON.stringify([
        { id: "vdeck-p1", title: "Bộ từ riêng test", items: [{ id: "p1", term: "resilience", meaning: "khả năng phục hồi" }] },
      ]),
      [STORAGE_KEYS.VOCAB_PROGRESS]: JSON.stringify({
        schemaVersion: 2,
        learned: { [ENT503_DECK_ID]: { "ent503-u01-preview-1": { masteredAt: 2000, correctCount: 1 } } },
        wrong: { [ENT503_DECK_ID]: { "ent503-u01-preview-2": { count: 1, updatedAt: 2001 } } },
        practiced: {
          [ENT503_DECK_ID]: {
            "ent503-u01-preview-1": { updatedAt: 2000 },
            "ent503-u01-preview-2": { updatedAt: 2001 },
          },
        },
        activeSession: null,
      }),
      [STORAGE_KEYS.READING_PROGRESS]: JSON.stringify({
        "u01-r1": { unitId: "u01", completed: true, allCorrect: false, accuracyPct: 50, wrongItems: ["evidence"], attempts: 1, updatedAt: 3000 },
      }),
      [STORAGE_KEYS.LISTENING_PROGRESS]: JSON.stringify({
        "u06-l2": { unitId: "u06", completed: false, draft: { step: 2, selectedMainIdea: 1, blankAnswers: { 0: "overbooked" }, currentLineIndex: 2, playCount: 1, updatedAt: 4000 }, updatedAt: 4000 },
      }),
      [STORAGE_KEYS.WRITING_DRAFTS]: JSON.stringify({
        u01: { unitId: "u01", title: "Draft U1", en: "Dreams start small.", vn: "", updatedAt: 5000 },
        u06: { unitId: "u06", title: "Draft U6", en: "Pack essentials carefully.", vn: "", updatedAt: 5100 },
      }),
      [STORAGE_KEYS.RESUME_ACTIVITY]: JSON.stringify({
        skill: "listening",
        unitId: "u06",
        exerciseId: "u06-l2",
        currentLineIndex: 2,
        updatedAt: 4000,
      }),
    });

    const exportedPayload = collectSyncPayload(srcStore);
    const vq1Code = encodeSyncCode(exportedPayload);
    const jsonRaw = JSON.stringify(exportedPayload);

    // Import via VQ1 into a fresh device store
    const dstVq1 = createMemoryStorage();
    applySyncPayload(decodeSyncPayload(vq1Code), true, dstVq1);
    const afterVq1 = collectSyncPayload(dstVq1);
    assert.equal(afterVq1.essays.length, 1);
    assert.equal(afterVq1.vocabDecks.length, 1);
    assert.equal(afterVq1.writingDrafts.u01.title, "Draft U1");
    assert.equal(afterVq1.writingDrafts.u06.title, "Draft U6");
    assert.equal(afterVq1.readingProgress["u01-r1"].accuracyPct, 50);
    assert.equal(afterVq1.listeningProgress["u06-l2"].draft.currentLineIndex, 2);
    assert.equal(afterVq1.resumeActivity.exerciseId, "u06-l2");
    assert.equal(Object.keys(afterVq1.vocabProgress.practiced[ENT503_DECK_ID]).length, 2);

    // Import via raw JSON into another fresh device store
    const dstJson = createMemoryStorage();
    applySyncPayload(decodeSyncPayload(jsonRaw), false, dstJson);
    const afterJson = collectSyncPayload(dstJson);
    assert.deepEqual(afterJson.writingDrafts, exportedPayload.writingDrafts);
    assert.deepEqual(afterJson.listeningProgress, exportedPayload.listeningProgress);
  });
});

describe("Upgraded Summit 2 Deep Reading & Listening Bank (Units 1–10)", () => {
  it("exposes 200 Reading and 200 Listening entries in lightweight manifests (20/Unit) and lazy-loads per Unit", async () => {
    assert.equal(READING_CATALOG.length, 200);
    assert.equal(LISTENING_CATALOG.length, 200);

    for (const unit of ENT503_UNITS) {
      const rUnit = READING_CATALOG.filter((p) => p.unitId === unit.id);
      const lUnit = LISTENING_CATALOG.filter((ex) => ex.unitId === unit.id);
      assert.equal(rUnit.length, 20, `Reading catalog for ${unit.id} should have 20 items`);
      assert.equal(lUnit.length, 20, `Listening catalog for ${unit.id} should have 20 items`);
      assert.equal(rUnit.filter((p) => !p.isLegacy).length, 14);
      assert.equal(lUnit.filter((ex) => !ex.isLegacy).length, 14);
    }

    const u01Reading = await loadReadingUnit("u01");
    const u01Listening = await loadListeningUnit("u01");
    assert.equal(u01Reading.length, 20);
    assert.equal(u01Listening.length, 20);

    const deepR = u01Reading.find((p) => p.id === "u01-l1-r1");
    assert.ok(deepR && isMultiQuestionExercise(deepR));
    assert.ok(getReadingParagraphs(deepR).length >= 2);
    assert.ok(getReadingFlatSentences(deepR).length >= 6);

    const deepL = u01Listening.find((ex) => ex.id === "u01-l1-l1");
    assert.ok(deepL && isMultiQuestionExercise(deepL));
    assert.ok(Array.isArray(deepL.speakers) && deepL.speakers.length >= 2);
  });

  it("grades multi-question exam exercises accurately and tracks multi-question drafts in progress engine", async () => {
    const u01Reading = await loadReadingUnit("u01");
    const deepR = u01Reading.find((p) => p.id === "u01-l1-r1");
    const allCorrectAnswers = Object.fromEntries(
      deepR.questions.map((q, idx) => [idx, q.correctIndex])
    );
    const perfect = gradeMultiQuestionExercise(deepR, allCorrectAnswers);
    assert.equal(perfect.allCorrect, true);
    assert.equal(perfect.score, deepR.questions.length);
    assert.equal(perfect.scorePct, 100);
    assert.deepEqual(perfect.wrongQuestionIndices, []);

    const oneWrongAnswers = { ...allCorrectAnswers, 0: (deepR.questions[0].correctIndex + 1) % 4 };
    const partial = gradeMultiQuestionExercise(deepR, oneWrongAnswers);
    assert.equal(partial.allCorrect, false);
    assert.equal(partial.score, deepR.questions.length - 1);
    assert.deepEqual(partial.wrongQuestionIndices, [0]);

    const unit1 = ENT503_UNITS[0];
    const unitProgress = computeUnitProgress(unit1, {
      readingPassages: READING_CATALOG,
      listeningExercises: LISTENING_CATALOG,
      readingProgress: {
        "u01-l1-r1": {
          unitId: "u01",
          completed: false,
          draft: { answers: { 0: 1, 1: 2 }, updatedAt: 9000 },
          updatedAt: 9000,
        },
        "u01-exam-r1": {
          unitId: "u01",
          completed: true,
          allCorrect: false,
          accuracyPct: 80,
          lastScore: 8,
          wrongItems: ["q3", "q7"],
          attempts: 1,
          updatedAt: 9500,
        },
      },
      listeningProgress: {
        "u01-l1-l1": {
          unitId: "u01",
          completed: true,
          allCorrect: false,
          accuracyPct: 80,
          lastScorePct: 80,
          wrongQuestions: [2],
          attempts: 1,
          updatedAt: 9600,
        },
      },
    });

    const draftItem = unitProgress.skills.reading.items.find((x) => x.id === "u01-l1-r1");
    assert.equal(draftItem.status, "in_progress");
    assert.equal(draftItem.positionLabel, "Đã trả lời 2/5 câu");

    const doneItem = unitProgress.skills.reading.items.find((x) => x.id === "u01-exam-r1");
    assert.equal(doneItem.completed, true);
    assert.equal(doneItem.wrongCount, 2);

    const doneListen = unitProgress.skills.listening.items.find((x) => x.id === "u01-l1-l1");
    assert.equal(doneListen.completed, true);
    assert.equal(doneListen.wrongCount, 1);
  });

  it("matches evidence quotes robustly across smart quotes and multi-sentence spans, and categorizes pills cleanly", () => {
    assert.equal(
      doesSentenceMatchQuote(
        "She couldn't afford formal training, so she learned on the job.",
        "She couldn’t afford formal training"
      ),
      true
    );
    assert.equal(
      doesSentenceMatchQuote(
        "Blind repetition reinforces sloppy habits.",
        "Anyone can become Mozart in 10,000 hours. Blind repetition reinforces sloppy habits."
      ),
      true
    );
    assert.equal(
      doesSentenceMatchQuote("Unrelated opening sentence.", "completely different evidence quote"),
      false
    );

    assert.equal(getExerciseFilterBucket({ isLegacy: true, category: "quick" }), "quick");
    assert.equal(getExerciseFilterBucket({ isLegacy: false, category: "review", sectionId: "u01-review" }), "review-exam");
    assert.equal(getExerciseFilterBucket({ isLegacy: false, category: "lesson", sectionId: "u03-lesson-2" }), "lesson-2");

    const meta = { foundation: { short: "Cơ bản" }, exam: { short: "Luyện thi" } };
    assert.equal(formatExercisePillLabel({ category: "unit-exam" }, 0, meta), "Đề tổng hợp");
    assert.equal(formatExercisePillLabel({ category: "review" }, 0, meta), "Ôn tập Unit");
    assert.equal(formatExercisePillLabel({ isLegacy: true }, 3, meta), "Nhanh 3");
    assert.equal(
      formatExercisePillLabel({ category: "lesson", sectionId: "u02-lesson-4", level: "exam" }, 0, meta),
      "L4 · Luyện thi"
    );
  });
});
