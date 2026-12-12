import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { ENT503_UNITS } from "../src/data/summit-ent503.js";
import { READING_PASSAGES } from "../src/data/reading-ent503.js";
import {
  DEFAULT_HIGHLIGHT_PREFS,
  loadHighlightPrefs,
  saveHighlightPrefs,
} from "../src/lib/highlight-prefs.js";
import {
  buildTranslateCacheKey,
  clearMemoryTranslateCache,
  getCachedTranslation,
  setCachedTranslation,
} from "../src/lib/translate-cache.js";
import {
  findPartialPhraseSuggestion,
  generateLemmas,
  isEnglishSelectionCandidate,
  normalizeSelectedText,
  translateHighlightSelection,
} from "../src/lib/translate-engine.js";
import {
  READING_SAVED_DECK_ID,
  findSavedVocabEntry,
  toggleSaveReadingVocab,
} from "../src/lib/vocab-saver.js";
import { computePopupPosition } from "../src/lib/popup-position.js";
import { applySyncPayload, collectSyncPayload, decodeSyncPayload, encodeSyncCode } from "../src/lib/backup.js";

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
  };
}

describe("Highlight-to-Translate: text normalization & morphology", () => {
  it("normalizes single words with punctuation, phrases, multi-line text, and full sentences", () => {
    const w = normalizeSelectedText("  hesitate, ");
    assert.equal(w.clean, "hesitate");
    assert.equal(w.kind, "word");
    assert.equal(w.wordCount, 1);

    const p = normalizeSelectedText("little formal employment history.", READING_PASSAGES[0].sentences[0]);
    assert.equal(p.clean, "little formal employment history");
    assert.equal(p.kind, "phrase");
    assert.equal(p.wordCount, 4);

    const s = normalizeSelectedText(READING_PASSAGES[0].sentences[0], READING_PASSAGES[0].sentences[0]);
    assert.equal(s.kind, "sentence");

    const ml = normalizeSelectedText("line one here\nline two here");
    assert.equal(ml.kind, "sentence");
    assert.equal(ml.isMultiLine, true);

    const punctOnly = normalizeSelectedText("... , ! ");
    assert.equal(punctOnly.clean, "");
  });

  it("lemmatizes plurals, past tense, V-ing, irregular verbs, and adverbs", () => {
    assert.ok(generateLemmas("students").candidates.includes("student"));
    assert.ok(generateLemmas("companies").candidates.includes("company"));
    assert.ok(generateLemmas("hesitated").candidates.includes("hesitate"));
    assert.ok(generateLemmas("submitted").candidates.includes("submit"));
    assert.ok(generateLemmas("hiring").candidates.includes("hire"));
    assert.ok(generateLemmas("went").candidates.includes("go"));
    assert.ok(generateLemmas("rarely").candidates.includes("rare"));
  });

  it("filters global selections to accept English everywhere and reject Vietnamese UI or symbols", () => {
    // English words, phrases, sentences outside and inside lang="en"
    assert.equal(isEnglishSelectionCandidate("hesitate"), true);
    assert.equal(isEnglishSelectionCandidate("job application"), true);
    assert.equal(isEnglishSelectionCandidate("Dreams and Goals"), true);
    assert.equal(isEnglishSelectionCandidate("I filled out a job application at a local bank."), true);
    assert.equal(isEnglishSelectionCandidate("entry-level"), true);

    // Loanword or single-letter English inside lang="en"
    assert.equal(isEnglishSelectionCandidate("résumé", { insideEnglishLang: true }), true);
    assert.equal(isEnglishSelectionCandidate("I", { insideEnglishLang: true }), true);

    // Vietnamese UI copy & translations rejected
    assert.equal(isEnglishSelectionCandidate("Đọc hiểu Summit 2"), false);
    assert.equal(isEnglishSelectionCandidate("đơn xin việc"), false);
    assert.equal(isEnglishSelectionCandidate("Tùy chọn dịch"), false);
    assert.equal(isEnglishSelectionCandidate("Bài 1"), false);
    assert.equal(isEnglishSelectionCandidate("Câu 2"), false);
    assert.equal(isEnglishSelectionCandidate("Học tiếng Anh theo 10 chủ đề"), false);
    assert.equal(isEnglishSelectionCandidate("trong"), false);
    assert.equal(isEnglishSelectionCandidate("xem"), false);

    // Pure numbers & punctuation rejected
    assert.equal(isEnglishSelectionCandidate("100%"), false);
    assert.equal(isEnglishSelectionCandidate("3/5"), false);
    assert.equal(isEnglishSelectionCandidate("..."), false);

    // Vietnamese-exclusive diacritics rejected even if nested inside lang="en"
    assert.equal(isEnglishSelectionCandidate("đơn xin việc", { insideEnglishLang: true }), false);
  });
});

describe("Highlight-to-Translate: partial-phrase detection & contextual expansion", () => {
  const passage = READING_PASSAGES[0];
  const sent0 = passage.sentences[0];
  // "Many third-year students hesitate to submit a job application because they have little formal employment history."

  it("suggests full passage phrase when user highlights part of 'job application'", () => {
    const sug = findPartialPhraseSuggestion("job", sent0, {
      passagePhrases: passage.phrases,
      summitUnitItems: ENT503_UNITS[0].sections.flatMap((s) => s.items),
    });
    assert.ok(sug);
    assert.equal(sug.text.toLowerCase(), "job application");
    assert.equal(sug.meaning, "đơn xin việc");
  });

  it("expands adjacent modifiers like 'little formal' into 'little formal employment history'", () => {
    const sug = findPartialPhraseSuggestion("little formal", sent0, {
      passagePhrases: passage.phrases,
      summitUnitItems: ENT503_UNITS[0].sections.flatMap((s) => s.items),
    });
    assert.ok(sug);
    assert.equal(sug.text.toLowerCase(), "little formal employment history");
    assert.equal(sug.needsTranslation, true);
  });

  it("suggests phrasal verb completion right inside a sentence (e.g., 'filled' -> 'filled out')", () => {
    const sug = findPartialPhraseSuggestion("filled", "I filled out a job application at a local bank.", {});
    assert.ok(sug);
    assert.equal(sug.text.toLowerCase(), "filled out");
    assert.equal(sug.pos, "Phrasal verb");
  });
});

describe("Highlight-to-Translate: 5-tier translation priority, cache & offline fallback", () => {
  beforeEach(() => {
    clearMemoryTranslateCache();
  });

  const passage = READING_PASSAGES[0];

  it("prioritizes Tier 1 passage phrases and Tier 2 Summit 2 Unit items before calling API", async () => {
    let apiCalled = 0;
    const mockFetch = async () => {
      apiCalled++;
      throw new Error("Should not call API for local passage/Summit 2 hits");
    };
    const storage = createMemoryStorage();

    // Tier 1: Passage phrase
    const r1 = await translateHighlightSelection(
      {
        rawText: "job application",
        contextSentence: passage.sentences[0],
        unitId: "u01",
        lessonTag: passage.lessonTag,
        exerciseId: passage.id,
        passagePhrases: passage.phrases,
        ent503Units: ENT503_UNITS,
      },
      { fetchImpl: mockFetch, storage }
    );
    assert.equal(r1.ok, true);
    assert.equal(r1.source, "passage");
    assert.equal(r1.meaning, "đơn xin việc");
    assert.ok(r1.contextMeaning.length > 0);
    assert.equal(apiCalled, 0);

    // Tier 2: Summit 2 Unit 1 word ("training" in sentence 2)
    const r2 = await translateHighlightSelection(
      {
        rawText: "training",
        contextSentence: passage.sentences[2],
        unitId: "u01",
        lessonTag: passage.lessonTag,
        exerciseId: passage.id,
        passagePhrases: passage.phrases,
        ent503Units: ENT503_UNITS,
      },
      { fetchImpl: mockFetch, storage }
    );
    assert.equal(r2.ok, true);
    assert.equal(r2.source, "summit2");
    assert.equal(r2.meaning, "đào tạo");
    assert.equal(r2.needsIpaEnrichment, true);
    assert.equal(apiCalled, 0);
  });

  it("uses Tier 4 /api/translate for unknown words, caches result (Tier 3), and hides IPA/POS for long sentences", async () => {
    let calls = 0;
    const mockFetch = async (url, init) => {
      calls++;
      const reqBody = JSON.parse(init.body);
      assert.equal(url, "/api/translate");
      return {
        ok: true,
        async json() {
          if (reqBody.mode === "sentence") {
            return {
              ok: true,
              text: reqBody.text,
              meaning: "Nhiều sinh viên năm ba ngần ngại nộp đơn xin việc.",
              ipa: "/should-be-hidden/",
              pos: "Verb (v)",
              source: "gtx",
            };
          }
          return {
            ok: true,
            text: reqBody.text,
            meaning: "ngần ngại, do dự",
            altMeanings: ["lưỡng lự"],
            ipa: "/ˈhez.ɪ.teɪt/",
            pos: "Verb (v)",
            contextTranslation: "Nhiều sinh viên năm ba ngần ngại nộp đơn xin việc.",
            source: "gtx+dictionaryapi",
          };
        },
      };
    };
    const storage = createMemoryStorage();

    // First call hits Tier 4 API
    const rWord = await translateHighlightSelection(
      {
        rawText: "hesitate",
        contextSentence: passage.sentences[0],
        unitId: "u01",
        exerciseId: passage.id,
        passagePhrases: passage.phrases,
        ent503Units: ENT503_UNITS,
      },
      { fetchImpl: mockFetch, storage }
    );
    assert.equal(rWord.ok, true);
    assert.equal(rWord.ipa, "/ˈhez.ɪ.teɪt/");
    assert.equal(rWord.pos, "Verb (v)");
    assert.equal(rWord.meaning, "ngần ngại, do dự");
    assert.equal(calls, 1);

    // Second call hits Tier 3 Cache (0 additional API calls)
    const rCached = await translateHighlightSelection(
      {
        rawText: "hesitate",
        contextSentence: passage.sentences[0],
        unitId: "u01",
        exerciseId: passage.id,
        passagePhrases: passage.phrases,
        ent503Units: ENT503_UNITS,
      },
      { fetchImpl: mockFetch, storage }
    );
    assert.equal(rCached.ok, true);
    assert.equal(rCached.source, "cache");
    assert.equal(rCached.ipa, "/ˈhez.ɪ.teɪt/");
    assert.equal(calls, 1);

    // Long sentence hides IPA and POS
    const rSent = await translateHighlightSelection(
      {
        rawText: passage.sentences[0],
        contextSentence: passage.sentences[0],
        unitId: "u01",
        exerciseId: passage.id,
        passagePhrases: passage.phrases,
        ent503Units: ENT503_UNITS,
      },
      { fetchImpl: mockFetch, storage }
    );
    assert.equal(rSent.ok, true);
    assert.equal(rSent.kind, "sentence");
    assert.equal(rSent.ipa, "");
    assert.equal(rSent.pos, "");
  });

  it("returns graceful offline local fallback or retryable error when network fails", async () => {
    const failingFetch = async () => {
      throw new Error("Network down");
    };
    const storage = createMemoryStorage();

    // Known word in CORE_DICTIONARY -> local offline fallback
    const localHit = await translateHighlightSelection(
      {
        rawText: "quickly",
        contextSentence: passage.sentences[2],
        unitId: "u01",
        exerciseId: passage.id,
        passagePhrases: [],
        ent503Units: [],
      },
      { fetchImpl: failingFetch, storage }
    );
    assert.equal(localHit.ok, true);
    assert.equal(localHit.offlineFallback, true);
    assert.ok(localHit.meaning.length > 0);

    // Unknown word -> clear retryable error (never fake meaning or fake IPA!)
    const miss = await translateHighlightSelection(
      {
        rawText: "quizzical",
        contextSentence: "A quizzical look.",
        unitId: "u01",
        exerciseId: passage.id,
        passagePhrases: [],
        ent503Units: [],
      },
      { fetchImpl: failingFetch, storage }
    );
    assert.equal(miss.ok, false);
    assert.equal(miss.errorType, "network");
    assert.ok(miss.message.length > 0);
  });
});

describe("Highlight-to-Translate: popup positioning, prefs, cache & personal deck saving", () => {
  it("positions popover above selection, flips below near header, clamps edges, and uses bottom sheet on mobile", () => {
    // Desktop with plenty of space above -> places on top
    const topPos = computePopupPosition({
      selectionRect: { top: 420, bottom: 444, left: 500, right: 620, width: 120, height: 24 },
      popupSize: { width: 360, height: 220 },
      viewport: { width: 1440, height: 900 },
      headerHeight: 84,
    });
    assert.equal(topPos.mode, "popover");
    assert.equal(topPos.placement, "top");
    assert.ok(topPos.top < 420);

    // Near top header -> auto flips below selection
    const flipPos = computePopupPosition({
      selectionRect: { top: 110, bottom: 134, left: 20, right: 90, width: 70, height: 24 },
      popupSize: { width: 360, height: 220 },
      viewport: { width: 1440, height: 900 },
      headerHeight: 84,
    });
    assert.equal(flipPos.mode, "popover");
    assert.equal(flipPos.placement, "bottom");
    assert.ok(flipPos.top >= 134);
    assert.ok(flipPos.left >= 12);

    // Mobile 375px / 390px -> bottom sheet
    const mob = computePopupPosition({
      selectionRect: { top: 300, bottom: 324, left: 40, right: 160, width: 120, height: 24 },
      popupSize: { width: 340, height: 220 },
      viewport: { width: 390, height: 844 },
    });
    assert.equal(mob.mode, "sheet");
  });

  it("saves vocab with rich metadata, deduplicates case-insensitively, unsaves cleanly, and keeps other decks intact", () => {
    const existingDecks = [
      {
        id: "vdeck-other",
        title: "Bộ riêng khác",
        items: [{ id: "o1", term: "resilient", meaning: "kiên cường" }],
      },
    ];

    // Save "hesitate"
    const s1 = toggleSaveReadingVocab(existingDecks, {
      term: "hesitate",
      meaning: "ngần ngại, do dự",
      ipa: "/ˈhez.ɪ.teɪt/",
      pos: "Verb (v)",
      example: "Many third-year students hesitate to submit a job application.",
      unitId: "u01",
      unitTitle: "01. Dreams and Goals",
      lessonTag: "Preview – Đơn xin việc & nguyện vọng",
      readingTitle: "Starting Out Without a Long Resume",
    });
    assert.equal(s1.saved, true);
    assert.equal(s1.nextDecks.length, 2);
    const savedDeck = s1.nextDecks.find((d) => d.id === READING_SAVED_DECK_ID);
    assert.ok(savedDeck);
    assert.equal(savedDeck.items.length, 1);
    assert.equal(savedDeck.items[0].ipa, "/ˈhez.ɪ.teɪt/");
    assert.equal(savedDeck.items[0].unitId, "u01");
    assert.equal(savedDeck.items[0].readingTitle, "Starting Out Without a Long Resume");
    assert.ok(savedDeck.items[0].savedAt > 0);

    // Finding is case-insensitive
    assert.ok(findSavedVocabEntry(s1.nextDecks, "  HESITATE "));

    // Toggling again unsaves (no duplicate created) and removes empty reading deck while keeping vdeck-other!
    const s2 = toggleSaveReadingVocab(s1.nextDecks, {
      term: "HESITATE",
      meaning: "ngần ngại, do dự",
    });
    assert.equal(s2.saved, false);
    assert.equal(s2.nextDecks.length, 1);
    assert.equal(s2.nextDecks[0].id, "vdeck-other");
  });

  it("persists highlight preferences, cache entries, and round-trips prefs via VQ1 backup", () => {
    const storage = createMemoryStorage();
    assert.deepEqual(loadHighlightPrefs(storage), DEFAULT_HIGHLIGHT_PREFS);

    saveHighlightPrefs({ enabled: true, showPhonetics: false, showContext: true }, storage);
    const loaded = loadHighlightPrefs(storage);
    assert.equal(loaded.enabled, true);
    assert.equal(loaded.showPhonetics, false);
    assert.equal(loaded.showContext, true);

    const k = buildTranslateCacheKey({ text: "hesitate", kind: "word" });
    setCachedTranslation(k, { meaning: "ngần ngại", ipa: "/ˈhez.ɪ.teɪt/" }, storage);
    clearMemoryTranslateCache();
    const fromStorage = getCachedTranslation(k, storage);
    assert.equal(fromStorage.meaning, "ngần ngại");

    // VQ1 backup round-trip
    const payload = collectSyncPayload(storage);
    const vq1 = encodeSyncCode(payload);
    const dst = createMemoryStorage();
    applySyncPayload(decodeSyncPayload(vq1), true, dst);
    assert.deepEqual(loadHighlightPrefs(dst), {
      enabled: true,
      showPhonetics: false,
      showContext: true,
    });
  });
});
