/**
 * Smart Context-Aware Highlight Translation Engine
 *
 * Priority chain:
 *  1. Built-in passage phrases (activeExercise.phrases) & user personal decks
 *  2. Summit 2 – ENT503 vocabulary (current Unit/Lesson first, then all 10 Units)
 *  3. Persistent two-tier translation cache (Map + localStorage LRU)
 *  4. Backend POST /api/translate (Google GTX + Free Dictionary API + MyMemory fallback),
 *     with direct browser GTX/MyMemory fallback if backend API is unavailable
 *  5. Offline local fallback (wordDictCache + CORE_DICTIONARY) or clear retryable error
 */

import { CORE_DICTIONARY } from "../data/core-dictionary.js";
import { cleanLookupKey, lookupLocalMeaning, sanitizeWordMeaning } from "./essay-engine.js";
import {
  buildTranslateCacheKey,
  getCachedTranslation,
  setCachedTranslation,
} from "./translate-cache.js";

const IRREGULAR_LEMMAS = Object.freeze({
  am: "be",
  is: "be",
  are: "be",
  was: "be",
  were: "be",
  been: "be",
  being: "be",
  has: "have",
  had: "have",
  having: "have",
  does: "do",
  did: "do",
  done: "do",
  went: "go",
  gone: "go",
  goes: "go",
  took: "take",
  taken: "take",
  made: "make",
  gave: "give",
  given: "give",
  found: "find",
  thought: "think",
  felt: "feel",
  kept: "keep",
  held: "hold",
  led: "lead",
  spent: "spend",
  built: "build",
  sent: "send",
  left: "leave",
  met: "meet",
  paid: "pay",
  said: "say",
  told: "tell",
  saw: "see",
  seen: "see",
  wrote: "write",
  written: "write",
  spoke: "speak",
  spoken: "speak",
  chose: "choose",
  chosen: "choose",
  forgot: "forget",
  forgotten: "forget",
  broke: "break",
  broken: "break",
  drove: "drive",
  driven: "drive",
  grew: "grow",
  grown: "grow",
  knew: "know",
  known: "know",
  shown: "show",
  showed: "show",
  began: "begin",
  begun: "begin",
  ran: "run",
  came: "come",
  became: "become",
  understood: "understand",
  stood: "stand",
  heard: "hear",
  bought: "buy",
  brought: "bring",
  caught: "catch",
  taught: "teach",
  sought: "seek",
  lost: "lose",
  won: "win",
  fell: "fall",
  fallen: "fall",
  rose: "rise",
  risen: "rise",
  wore: "wear",
  worn: "wear",
  drew: "draw",
  drawn: "draw",
  flew: "fly",
  flown: "fly",
  threw: "throw",
  thrown: "throw",
  children: "child",
  people: "person",
  men: "man",
  women: "woman",
  feet: "foot",
  teeth: "tooth",
  mice: "mouse",
  lives: "life",
  leaves: "leaf",
  better: "good",
  best: "good",
  worse: "bad",
  worst: "bad",
});

const PHRASAL_PARTICLES_2 = [
  "up with",
  "forward to",
  "out of",
  "away from",
  "down on",
  "back on",
  "along with",
  "up to",
  "in on",
];

const PHRASAL_PARTICLES_1 = new Set([
  "up",
  "out",
  "down",
  "off",
  "on",
  "in",
  "into",
  "for",
  "with",
  "over",
  "away",
  "back",
  "through",
  "across",
  "about",
  "after",
  "along",
  "around",
  "apart",
  "together",
]);

const PHRASAL_BASE_VERBS = new Set([
  "apply",
  "back",
  "break",
  "bring",
  "call",
  "carry",
  "catch",
  "check",
  "come",
  "cut",
  "deal",
  "drop",
  "end",
  "fall",
  "figure",
  "fill",
  "find",
  "focus",
  "get",
  "give",
  "go",
  "grow",
  "hand",
  "hang",
  "hold",
  "keep",
  "lay",
  "lead",
  "let",
  "live",
  "look",
  "make",
  "move",
  "pass",
  "pay",
  "pick",
  "point",
  "pull",
  "put",
  "rely",
  "run",
  "set",
  "settle",
  "show",
  "sign",
  "sort",
  "stand",
  "start",
  "stay",
  "stick",
  "take",
  "talk",
  "think",
  "throw",
  "try",
  "turn",
  "wake",
  "watch",
  "work",
  "write",
]);

const POS_DISPLAY_MAP = Object.freeze({
  verb: "Verb (v)",
  noun: "Noun (n)",
  adjective: "Adjective (adj)",
  adverb: "Adverb (adv)",
  preposition: "Preposition (prep)",
  conjunction: "Conjunction (conj)",
  pronoun: "Pronoun (pron)",
  interjection: "Interjection (interj)",
  determiner: "Determiner (det)",
});

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function formatPosLabel(rawPos) {
  const clean = String(rawPos || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  if (POS_DISPLAY_MAP[lower]) return POS_DISPLAY_MAP[lower];
  return clean;
}

/**
 * Normalize raw selected English text from a Selection/Range:
 * - Preserves internal hyphens & apostrophes ("entry-level", "don't")
 * - Strips edge punctuation ("history." -> "history")
 * - Classifies as "word" | "phrase" | "sentence"
 */
export function normalizeSelectedText(rawText, contextSentence = "") {
  const raw = String(rawText || "");
  const isMultiLine = /\r|\n/.test(raw);
  const collapsed = raw
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  if (!collapsed) {
    return { raw: "", clean: "", words: [], wordCount: 0, isMultiLine: false, kind: "word" };
  }

  // Strip surrounding punctuation while preserving internal contractions/hyphens
  const stripped = collapsed
    .replace(/^[\s.,!?;:"'()[\]{}“”‘’—–-]+/, "")
    .replace(/[\s.,!?;:"'()[\]{}“”‘’—–-]+$/, "")
    .trim();

  if (!stripped || !/[a-zA-Z0-9]/.test(stripped)) {
    return { raw: collapsed, clean: "", words: [], wordCount: 0, isMultiLine, kind: "word" };
  }

  const words = stripped.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const hasMidSentenceBreak = /[.!?]\s+\S/.test(stripped);
  const cleanSentence = String(contextSentence || "").replace(/\s+/g, " ").trim();
  const coversWholeSentence =
    cleanSentence.length > 0 &&
    wordCount >= 5 &&
    stripped.length / Math.max(1, cleanSentence.length) >= 0.82;

  let kind = "word";
  if (wordCount === 1 && !hasMidSentenceBreak) {
    kind = "word";
  } else if (wordCount >= 6 || hasMidSentenceBreak || isMultiLine || coversWholeSentence) {
    kind = "sentence";
  } else {
    kind = "phrase";
  }

  // Keep sentence-ending punctuation for full sentences so translation stays natural
  const displayClean = kind === "sentence" ? collapsed : stripped;

  return {
    raw: collapsed,
    clean: displayClean,
    stripped,
    words,
    wordCount,
    isMultiLine,
    kind,
  };
}

const VIETNAMESE_EXCLUSIVE_RE =
  /[ăđơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏõốồổỗộớờởỡợụủũứừửữựỳỷỹỵ]/i;
const ACCENTED_VOWEL_RE = /[àáâèéêìíòóôùúỳ]/i;
const UNACCENTED_VI_UI_STOPWORDS = new Set([
  "trong",
  "theo",
  "cho",
  "khi",
  "sau",
  "xem",
  "xong",
  "sai",
  "hay",
  "sao",
  "bao",
  "nhau",
  "nghe",
  "go",
  "cau",
  "bai",
  "trang",
  "phan",
  "khac",
  "chua",
  "dang",
  "bam",
  "gõ",
  "câu",
  "bài",
  "phần",
  "khác",
  "chưa",
  "đang",
  "bấm",
]);

/**
 * Determine whether globally selected text across any Vocaquill page is a valid
 * English candidate to translate (rejecting Vietnamese UI text, numbers, and punctuation).
 */
export function isEnglishSelectionCandidate(rawText, { insideEnglishLang = false } = {}) {
  const norm = normalizeSelectedText(rawText);
  if (!norm.clean || !/[A-Za-z]/.test(norm.clean)) return false;

  if (VIETNAMESE_EXCLUSIVE_RE.test(norm.clean)) return false;

  if (insideEnglishLang) return true;

  if (ACCENTED_VOWEL_RE.test(norm.clean)) return false;
  if (!/[A-Za-z]{2,}/.test(norm.clean)) return false;

  if (norm.wordCount === 1 && UNACCENTED_VI_UI_STOPWORDS.has(norm.stripped.toLowerCase())) {
    return false;
  }

  return true;
}

/**
 * Generate plausible English base lemmas for an inflected single word.
 */
export function generateLemmas(rawWord) {
  const clean = cleanLookupKey(rawWord);
  if (!clean) return { clean: "", candidates: [], inflectionNote: "" };

  const candidates = [];
  let inflectionNote = "";
  const push = (val, note) => {
    const v = String(val || "").trim();
    if (v && v !== clean && !candidates.includes(v)) {
      candidates.push(v);
      if (!inflectionNote && note) inflectionNote = note;
    }
  };

  if (IRREGULAR_LEMMAS[clean]) {
    push(IRREGULAR_LEMMAS[clean], `Dạng chia của "${IRREGULAR_LEMMAS[clean]}"`);
  }

  if (clean.endsWith("ies") && clean.length > 4) {
    push(`${clean.slice(0, -3)}y`, "Dạng số nhiều / chia ngôi");
  }
  if (clean.endsWith("ves") && clean.length > 4) {
    push(`${clean.slice(0, -3)}fe`, "Dạng số nhiều");
    push(`${clean.slice(0, -3)}f`, "Dạng số nhiều");
  }
  if (clean.endsWith("es") && clean.length > 3) {
    if (/(shes|ches|xes|zes|sses|oes)$/.test(clean)) {
      push(clean.slice(0, -2), "Dạng số nhiều / chia ngôi");
    } else {
      push(clean.slice(0, -1), "Dạng số nhiều / chia ngôi");
      push(clean.slice(0, -2), "Dạng số nhiều / chia ngôi");
    }
  } else if (clean.endsWith("s") && clean.length > 3 && !clean.endsWith("ss")) {
    push(clean.slice(0, -1), "Dạng số nhiều / chia ngôi");
  }

  if (clean.endsWith("ied") && clean.length > 4) {
    push(`${clean.slice(0, -3)}y`, "Dạng quá khứ / phân từ");
  } else if (clean.endsWith("ed") && clean.length > 4) {
    const base2 = clean.slice(0, -2);
    if (base2.length >= 3 && base2[base2.length - 1] === base2[base2.length - 2]) {
      push(base2.slice(0, -1), "Dạng quá khứ / phân từ");
    }
    push(base2, "Dạng quá khứ / phân từ");
    push(clean.slice(0, -1), "Dạng quá khứ / phân từ");
  }

  if (clean.endsWith("ing") && clean.length > 5) {
    const base3 = clean.slice(0, -3);
    if (base3.length >= 3 && base3[base3.length - 1] === base3[base3.length - 2]) {
      push(base3.slice(0, -1), "Dạng V-ing");
    }
    push(`${base3}e`, "Dạng V-ing");
    push(base3, "Dạng V-ing");
  }

  if (clean.endsWith("ier") && clean.length > 4) {
    push(`${clean.slice(0, -3)}y`, "Dạng so sánh hơn");
  } else if (clean.endsWith("er") && clean.length > 4) {
    push(clean.slice(0, -2), "Dạng so sánh hơn");
    push(clean.slice(0, -1), "Dạng so sánh hơn");
  }

  if (clean.endsWith("iest") && clean.length > 5) {
    push(`${clean.slice(0, -4)}y`, "Dạng so sánh nhất");
  } else if (clean.endsWith("est") && clean.length > 5) {
    push(clean.slice(0, -3), "Dạng so sánh nhất");
  }

  if (clean.endsWith("ily") && clean.length > 5) {
    push(`${clean.slice(0, -3)}y`, "Trạng từ");
  } else if (clean.endsWith("ly") && clean.length > 4) {
    push(clean.slice(0, -2), "Trạng từ");
  }

  return { clean, candidates, inflectionNote };
}

function normalizeMatchKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function findWordBoundarySpan(haystack, needle) {
  if (!haystack || !needle) return null;
  const re = new RegExp(`(?<![A-Za-z0-9'-])${escapeRegex(needle)}(?![A-Za-z0-9'-])`, "i");
  const m = re.exec(haystack);
  if (!m) return null;
  return { start: m.index, end: m.index + m[0].length, matched: m[0] };
}

/**
 * Detect when the user only highlighted part of a larger known phrase, collocation,
 * or phrasal verb inside the current sentence and propose the full phrase.
 */
export function findPartialPhraseSuggestion(
  cleanText,
  contextSentence = "",
  { passagePhrases = [], summitUnitItems = [], summitAllItems = [], personalItems = [] } = {}
) {
  const normSel = normalizeMatchKey(cleanText);
  const sentence = String(contextSentence || "").replace(/\s+/g, " ").trim();
  if (!normSel || !sentence) return null;

  const selWordCount = normSel.split(/\s+/).length;
  if (selWordCount >= 5) return null;

  // Gather candidate multi-word expressions that ACTUALLY occur in contextSentence
  const seenPhrases = new Set();
  const knownInSentence = [];

  const registerPhrase = (term, meaning, contextNote, pos, priority) => {
    const t = String(term || "").replace(/\s+/g, " ").trim();
    const key = normalizeMatchKey(t);
    if (!key || key.split(/\s+/).length < 2 || seenPhrases.has(key)) return;
    const span = findWordBoundarySpan(sentence, t);
    if (!span) return;
    seenPhrases.add(key);
    knownInSentence.push({
      text: span.matched,
      key,
      start: span.start,
      end: span.end,
      meaning: meaning || "",
      contextNote: contextNote || "",
      pos: pos || "",
      priority,
    });
  };

  for (const ph of passagePhrases) {
    registerPhrase(ph.phrase, ph.meaning, ph.contextNote, ph.pos, 1);
  }
  for (const it of summitUnitItems) {
    registerPhrase(it.term, it.meaning, "", it.pos, 2);
  }
  for (const it of personalItems) {
    registerPhrase(it.term, it.meaning, "", it.pos, 3);
  }
  for (const it of summitAllItems) {
    registerPhrase(it.term, it.meaning, "", it.pos, 4);
  }

  knownInSentence.sort((a, b) => a.priority - b.priority || b.text.length - a.text.length);

  // 1. Direct containment: selected span is a strict word-boundary part of a known phrase in sentence
  for (const cand of knownInSentence) {
    if (cand.key === normSel) continue;
    if (findWordBoundarySpan(cand.text, normSel)) {
      return {
        text: cand.text,
        meaning: cand.meaning,
        contextNote: cand.contextNote,
        pos: cand.pos,
        needsTranslation: !cand.meaning,
      };
    }
  }

  // 2. Adjacent-modifier noun-phrase expansion: e.g. selecting "little formal" directly before "employment history"
  const selSpan = findWordBoundarySpan(sentence, normSel);
  if (selSpan) {
    for (const cand of knownInSentence) {
      if (cand.key === normSel) continue;
      // Known phrase immediately follows selection (or 1 space/modifier between them)
      if (cand.start >= selSpan.end) {
        const between = sentence.slice(selSpan.end, cand.start).trim();
        const betweenWords = between ? between.split(/\s+/).filter(Boolean) : [];
        const hasPunct = /[,.;:!?()]/.test(between);
        if (!hasPunct && betweenWords.length <= 1) {
          const expanded = sentence.slice(selSpan.start, cand.end).trim();
          const expCount = expanded.split(/\s+/).length;
          if (expCount > selWordCount && expCount <= 6) {
            return {
              text: expanded,
              meaning: "",
              contextNote: cand.contextNote || "",
              pos: "",
              needsTranslation: true,
            };
          }
        }
      }
      // Selection overlaps partially with a known phrase (e.g., "formal employment" + "employment history")
      if (selSpan.start < cand.start && selSpan.end > cand.start && selSpan.end < cand.end) {
        const expanded = sentence.slice(selSpan.start, cand.end).trim();
        if (expanded.split(/\s+/).length <= 6) {
          return {
            text: expanded,
            meaning: "",
            contextNote: cand.contextNote || "",
            pos: "",
            needsTranslation: true,
          };
        }
      }
    }

    // 3. Phrasal verb completion right inside sentence (e.g., selecting "filled" in "filled out")
    if (selWordCount === 1) {
      const lemmaInfo = generateLemmas(normSel);
      const baseForms = [lemmaInfo.clean, ...lemmaInfo.candidates];
      if (baseForms.some((b) => PHRASAL_BASE_VERBS.has(b))) {
        const afterRaw = sentence.slice(selSpan.end);
        const afterMatch = afterRaw.match(/^\s+([a-zA-Z]+)(?:\s+([a-zA-Z]+))?/);
        if (afterMatch) {
          const w1 = afterMatch[1].toLowerCase();
          const w2 = afterMatch[2] ? afterMatch[2].toLowerCase() : "";
          const twoParticle = w2 ? `${w1} ${w2}` : "";
          if (twoParticle && PHRASAL_PARTICLES_2.includes(twoParticle)) {
            const expanded = `${selSpan.matched} ${afterMatch[1]} ${afterMatch[2]}`;
            return {
              text: expanded,
              meaning: "",
              contextNote: "",
              pos: "Phrasal verb",
              needsTranslation: true,
            };
          }
          if (PHRASAL_PARTICLES_1.has(w1)) {
            const expanded = `${selSpan.matched} ${afterMatch[1]}`;
            return {
              text: expanded,
              meaning: "",
              contextNote: "",
              pos: "Phrasal verb",
              needsTranslation: true,
            };
          }
        }
      }
    }
  }

  return null;
}

function matchItemByTextOrLemma(items, normText, lemmaCandidates) {
  if (!Array.isArray(items) || !items.length) return null;
  for (const it of items) {
    const key = normalizeMatchKey(it.term || it.phrase);
    if (key === normText) return { item: it, matchedLemma: "" };
  }
  if (lemmaCandidates.length) {
    for (const lemma of lemmaCandidates) {
      for (const it of items) {
        const key = normalizeMatchKey(it.term || it.phrase);
        if (key === lemma) return { item: it, matchedLemma: lemma };
      }
    }
  }
  return null;
}

function collectSummitPools(ent503Units = [], unitId = "", lessonTag = "") {
  const unitLessonItems = [];
  const unitOtherItems = [];
  const otherUnitsItems = [];
  const normLesson = normalizeMatchKey(lessonTag);

  for (const u of ent503Units) {
    for (const sec of u.sections || []) {
      const secItems = (sec.items || []).map((it) => ({
        ...it,
        _unitTitle: u.displayTitle || u.title,
        _sectionName: sec.name || sec.label,
      }));
      if (u.id === unitId) {
        const secKey = normalizeMatchKey(sec.name || sec.label);
        if (normLesson && secKey && normLesson.includes(secKey)) {
          unitLessonItems.push(...secItems);
        } else {
          unitOtherItems.push(...secItems);
        }
      } else {
        otherUnitsItems.push(...secItems);
      }
    }
  }

  return {
    unitLessonItems,
    unitItems: [...unitLessonItems, ...unitOtherItems],
    allItems: [...unitLessonItems, ...unitOtherItems, ...otherUnitsItems],
  };
}

async function fetchDirectBrowserGtx(text, signal, fetchImpl = fetch) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
  const res = await fetchImpl(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  const meaning = data[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (!meaning) return null;
  let pos = "";
  const altMeanings = [];
  if (Array.isArray(data[1])) {
    for (const group of data[1]) {
      if (!Array.isArray(group)) continue;
      if (!pos && typeof group[0] === "string") pos = formatPosLabel(group[0]);
      for (const t of Array.isArray(group[1]) ? group[1] : []) {
        const v = String(t || "").trim();
        if (v && v.toLowerCase() !== meaning.toLowerCase() && altMeanings.length < 4) {
          altMeanings.push(v);
        }
      }
    }
  }
  return { meaning, altMeanings, pos, source: "gtx-direct" };
}

async function fetchDirectBrowserMyMemory(text, signal, fetchImpl = fetch) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|vi`;
  const res = await fetchImpl(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  const meaning = String(data?.responseData?.translatedText || "").replace(/\s+/g, " ").trim();
  if (!meaning || /MYMEMORY WARNING/i.test(meaning)) return null;
  return { meaning, altMeanings: [], pos: "", source: "mymemory-direct" };
}

function buildOfflineLocalFallback(norm, wordDictCache = {}) {
  if (norm.kind === "word") {
    const local = lookupLocalMeaning(norm.stripped, wordDictCache);
    if (local) {
      return {
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        meaning: local,
        altMeanings: [],
        contextMeaning: "",
        ipa: "",
        pos: "",
        lemma: "",
        inflectionNote: "",
        suggestedPhrase: null,
        source: "local-offline",
        sourceLabel: "Từ điển cục bộ (ngoại tuyến)",
        offlineFallback: true,
        needsIpaEnrichment: false,
      };
    }
  } else if (norm.words.length >= 2 && norm.words.length <= 5) {
    const pieces = norm.words.map((w) => lookupLocalMeaning(w, wordDictCache)).filter(Boolean);
    if (pieces.length === norm.words.length) {
      return {
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        meaning: sanitizeWordMeaning(pieces.join(" "), norm.clean) || pieces.join(" "),
        altMeanings: [],
        contextMeaning: "Tra ghép cục bộ khi không có kết nối mạng.",
        ipa: "",
        pos: "",
        lemma: "",
        inflectionNote: "",
        suggestedPhrase: null,
        source: "local-offline",
        sourceLabel: "Từ điển cục bộ (ngoại tuyến)",
        offlineFallback: true,
        needsIpaEnrichment: false,
      };
    }
  }
  return null;
}

/**
 * Lightweight background IPA + POS enrichment for local/Summit 2 single-word hits.
 */
export async function enrichWordPhonetics(
  term,
  lemmaCandidates = [],
  { signal, fetchImpl = fetch } = {}
) {
  const clean = String(term || "").trim();
  if (!clean || clean.split(/\s+/).length > 2) return null;
  try {
    const res = await fetchImpl("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: clean,
        mode: "word",
        lemmaCandidates,
        phoneticsOnly: true,
      }),
      signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    return {
      ipa: data.ipa || "",
      pos: data.pos || "",
      lemma: data.lemma || "",
    };
  } catch {
    return null;
  }
}

/**
 * Main context-aware translation orchestrator respecting the 5-tier source priority.
 */
export async function translateHighlightSelection(
  {
    rawText,
    contextSentence = "",
    unitId = "",
    lessonTag = "",
    exerciseId = "",
    passagePhrases = [],
    ent503Units = [],
    personalDecks = [],
    wordDictCache = {},
  },
  { signal, fetchImpl = fetch, storage, skipCache = false } = {}
) {
  const norm = normalizeSelectedText(rawText, contextSentence);
  if (!norm.clean) {
    return { ok: false, errorType: "empty", message: "Chưa chọn nội dung tiếng Anh hợp lệ." };
  }

  const normKey = normalizeMatchKey(norm.stripped || norm.clean);
  const lemmaInfo = norm.kind === "word" ? generateLemmas(norm.stripped) : { clean: normKey, candidates: [], inflectionNote: "" };
  const summitPools = collectSummitPools(ent503Units, unitId, lessonTag);
  const personalItems = personalDecks.flatMap((d) => d.items || []);

  const suggestion =
    norm.kind !== "sentence"
      ? findPartialPhraseSuggestion(norm.stripped, contextSentence, {
          passagePhrases,
          summitUnitItems: summitPools.unitItems,
          summitAllItems: summitPools.allItems,
          personalItems,
        })
      : null;

  const cacheKey = buildTranslateCacheKey({
    text: norm.clean,
    kind: norm.kind,
    unitId,
    exerciseId,
  });

  // ---- TIER 1: Active Passage Phrases & User Personal Decks ----
  if (norm.kind !== "sentence") {
    const phraseHit = matchItemByTextOrLemma(passagePhrases, normKey, lemmaInfo.candidates);
    if (phraseHit) {
      const ph = phraseHit.item;
      return {
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        meaning: ph.meaning,
        altMeanings: [],
        contextMeaning: ph.contextNote || "",
        ipa: ph.ipa || "",
        pos: formatPosLabel(ph.pos || ""),
        lemma: phraseHit.matchedLemma || "",
        inflectionNote: phraseHit.matchedLemma ? lemmaInfo.inflectionNote : "",
        suggestedPhrase: suggestion,
        source: "passage",
        sourceLabel: "Ngữ cảnh bài đọc",
        needsIpaEnrichment: norm.kind === "word" && !ph.ipa,
        lemmaCandidates: lemmaInfo.candidates,
      };
    }

    const personalHit = matchItemByTextOrLemma(personalItems, normKey, lemmaInfo.candidates);
    if (personalHit) {
      const it = personalHit.item;
      return {
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        meaning: it.meaning,
        altMeanings: [],
        contextMeaning: it.example ? `Ví dụ đã lưu: “${it.example}”` : "",
        ipa: it.ipa || "",
        pos: formatPosLabel(it.pos || ""),
        lemma: personalHit.matchedLemma || "",
        inflectionNote: personalHit.matchedLemma ? lemmaInfo.inflectionNote : "",
        suggestedPhrase: suggestion,
        source: "personal",
        sourceLabel: "Bộ từ riêng",
        needsIpaEnrichment: norm.kind === "word" && !it.ipa,
        lemmaCandidates: lemmaInfo.candidates,
      };
    }
  }

  // ---- TIER 2: Summit 2 – ENT503 Vocabulary (Current Unit/Lesson -> Unit -> All Units) ----
  if (norm.kind !== "sentence") {
    const summitHit =
      matchItemByTextOrLemma(summitPools.unitLessonItems, normKey, lemmaInfo.candidates) ||
      matchItemByTextOrLemma(summitPools.unitItems, normKey, lemmaInfo.candidates) ||
      matchItemByTextOrLemma(summitPools.allItems, normKey, lemmaInfo.candidates);

    if (summitHit) {
      const it = summitHit.item;
      return {
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        meaning: it.meaning,
        altMeanings: [],
        contextMeaning: it.example ? `Ví dụ giáo trình: “${it.example}”` : "",
        ipa: "",
        pos: formatPosLabel(it.pos || ""),
        lemma: summitHit.matchedLemma || "",
        inflectionNote: summitHit.matchedLemma ? lemmaInfo.inflectionNote : "",
        suggestedPhrase: suggestion,
        source: "summit2",
        sourceLabel: it._unitTitle ? `Summit 2 · ${it._unitTitle.split(".")[0]}` : "Summit 2 – ENT503",
        needsIpaEnrichment: norm.kind === "word",
        lemmaCandidates: lemmaInfo.candidates,
      };
    }
  }

  // ---- TIER 3: Persistent Two-Tier Translation Cache ----
  if (!skipCache) {
    const cached = getCachedTranslation(cacheKey, storage);
    if (cached && cached.meaning) {
      return {
        ...cached,
        ok: true,
        text: norm.clean,
        kind: norm.kind,
        suggestedPhrase: cached.suggestedPhrase || suggestion,
        source: "cache",
        sourceLabel: cached.sourceLabel || "Bộ nhớ đệm",
        needsIpaEnrichment: false,
      };
    }
  }

  // ---- TIER 4: Backend /api/translate (with direct browser fallback) ----
  let apiResult = null;
  let aborted = false;

  try {
    const res = await fetchImpl("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: norm.clean,
        contextSentence: norm.kind === "sentence" ? "" : contextSentence,
        mode: norm.kind,
        lemmaCandidates: lemmaInfo.candidates,
        suggestedPhrase: suggestion?.needsTranslation ? suggestion.text : "",
      }),
      signal,
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && data.meaning) {
        apiResult = data;
      }
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      aborted = true;
    }
  }

  if (aborted || signal?.aborted) {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    throw abortErr;
  }

  // Fallback directly to browser GTX / MyMemory if /api/translate was unreachable (e.g. static dev without backend)
  if (!apiResult) {
    try {
      const direct =
        (await fetchDirectBrowserGtx(norm.clean, signal, fetchImpl)) ||
        (await fetchDirectBrowserMyMemory(norm.clean, signal, fetchImpl));
      if (direct && direct.meaning) {
        let suggestedTx = "";
        if (suggestion?.needsTranslation) {
          const sugDirect = await fetchDirectBrowserGtx(suggestion.text, signal, fetchImpl).catch(
            () => null
          );
          suggestedTx = sugDirect?.meaning || "";
        }
        apiResult = {
          ok: true,
          meaning: direct.meaning,
          altMeanings: direct.altMeanings || [],
          ipa: "",
          pos: norm.kind === "sentence" ? "" : direct.pos || "",
          lemma: "",
          suggestedPhraseTranslation: suggestedTx,
          contextTranslation: "",
          source: direct.source,
        };
      }
    } catch (err) {
      if (err?.name === "AbortError") {
        throw err;
      }
    }
  }

  if (apiResult && apiResult.meaning) {
    const enrichedSuggestion = suggestion
      ? {
          ...suggestion,
          meaning: suggestion.meaning || apiResult.suggestedPhraseTranslation || "",
        }
      : null;

    const isLongSentence = norm.kind === "sentence";
    const resolvedLemma =
      !isLongSentence && apiResult.lemma && apiResult.lemma.toLowerCase() !== normKey
        ? apiResult.lemma
        : "";

    const finalEntry = {
      ok: true,
      text: norm.clean,
      kind: norm.kind,
      meaning: apiResult.meaning,
      altMeanings: isLongSentence ? [] : apiResult.altMeanings || [],
      contextMeaning:
        !isLongSentence && apiResult.contextTranslation
          ? `Trong câu: “${apiResult.contextTranslation}”`
          : "",
      ipa: isLongSentence ? "" : apiResult.ipa || "",
      pos: isLongSentence ? "" : formatPosLabel(apiResult.pos || ""),
      lemma: resolvedLemma,
      inflectionNote: resolvedLemma ? lemmaInfo.inflectionNote : "",
      suggestedPhrase: enrichedSuggestion,
      source: apiResult.source || "api",
      sourceLabel: isLongSentence
        ? "Dịch theo câu"
        : apiResult.ipa
          ? "Từ điển & Dịch Anh–Việt"
          : "Dịch Anh–Việt",
      needsIpaEnrichment: false,
      lemmaCandidates: lemmaInfo.candidates,
    };

    setCachedTranslation(cacheKey, finalEntry, storage);
    return finalEntry;
  }

  // ---- TIER 5: Offline Local Fallback or Clean Retryable Error ----
  const offlineHit = buildOfflineLocalFallback(norm, wordDictCache);
  if (offlineHit) {
    return {
      ...offlineHit,
      suggestedPhrase: suggestion,
    };
  }

  return {
    ok: false,
    errorType: typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "network",
    message:
      typeof navigator !== "undefined" && navigator.onLine === false
        ? "Bạn đang ngoại tuyến và từ này chưa có trong bộ từ cục bộ."
        : "Không thể kết nối dịch vụ dịch lúc này. Vui lòng thử lại.",
    text: norm.clean,
    kind: norm.kind,
    suggestedPhrase: suggestion,
  };
}
