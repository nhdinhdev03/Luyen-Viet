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
import { READING_PASSAGES } from "../src/data/reading-ent503.js";
import { LISTENING_EXERCISES } from "../src/data/listening-ent503.js";
import {
  segmentSentenceWithPhrases,
  gradeReadingExercise,
  splitLineByBlank,
  buildBlankHintMask,
  gradeListeningExercise,
  getUnitCompletionStats,
} from "../src/lib/comprehension-engine.js";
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
