/**
 * Pure Essay Typing & Memorization Engine
 * - Preserves original sentence splitting, tokenization, stop/free typing rules,
 *   strict single-character hint invariant, backspace, WPM/accuracy,
 *   and backward-compatible vocaquill_essay_progress serialization.
 */

import { CORE_DICTIONARY } from "../data/core-dictionary.js";

export function normalizeEnglishText(rawEn) {
  return String(rawEn || "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitIntoSentences(rawEn) {
  const normalized = normalizeEnglishText(rawEn);
  if (!normalized) return [];
  const matches = normalized.match(/[^.!?]+(?:[.!?]+|$)/g) || [normalized];
  return matches.map((s) => s.trim()).filter((s) => /[a-zA-Z0-9]/.test(s));
}

export function buildAutoTitle(rawEn) {
  const sentences = splitIntoSentences(rawEn);
  const words = normalizeEnglishText(rawEn).split(" ").filter(Boolean);
  const preview = words.slice(0, 5).join(" ");
  const ellipsis = words.length > 5 ? "…" : "";
  const suffix = sentences.length ? ` (${sentences.length} câu)` : "";
  return `${preview || "Bài essay cá nhân"}${ellipsis}${suffix}`;
}

export function cleanLookupKey(rawWord) {
  return String(rawWord || "")
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "")
    .replace(/[^a-z0-9'-]/g, "");
}

export function sanitizeWordMeaning(meaning, rawWord) {
  const trimmed = String(meaning || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  const cleanWord = cleanLookupKey(rawWord);
  const cleanMeaning = cleanLookupKey(trimmed);
  if (cleanWord.length >= 2 && cleanMeaning === cleanWord) return "";
  if (cleanWord.length >= 4 && trimmed.toLowerCase() === cleanWord) return "";
  return trimmed;
}

export function lookupLocalMeaning(rawWord, wordDictCache = {}) {
  const clean = cleanLookupKey(rawWord);
  if (!clean) return "";

  if (wordDictCache[clean]) return sanitizeWordMeaning(wordDictCache[clean], clean);
  if (CORE_DICTIONARY[clean]) return sanitizeWordMeaning(CORE_DICTIONARY[clean], clean);

  const noApos = clean.replace(/'/g, "");
  if (CORE_DICTIONARY[noApos]) return sanitizeWordMeaning(CORE_DICTIONARY[noApos], clean);

  if (clean.includes("-")) {
    const rawParts = clean.split("-").filter(Boolean);
    const translatedParts = rawParts
      .map((p) => wordDictCache[p] || CORE_DICTIONARY[p])
      .filter(Boolean);
    if (rawParts.length > 0 && translatedParts.length === rawParts.length) {
      return sanitizeWordMeaning(translatedParts.join(" "), clean);
    }
  }

  const stemCandidates = [];
  if (clean.endsWith("ies") && clean.length > 4) stemCandidates.push(clean.slice(0, -3) + "y");
  if (clean.endsWith("es") && clean.length > 3) stemCandidates.push(clean.slice(0, -2));
  if (clean.endsWith("s") && clean.length > 3) stemCandidates.push(clean.slice(0, -1));
  if (clean.endsWith("ied") && clean.length > 4) stemCandidates.push(clean.slice(0, -3) + "y");
  if (clean.endsWith("ed") && clean.length > 4) {
    stemCandidates.push(clean.slice(0, -2), clean.slice(0, -1));
  }
  if (clean.endsWith("ing") && clean.length > 5) {
    stemCandidates.push(clean.slice(0, -3), clean.slice(0, -3) + "e");
  }
  if (clean.endsWith("ly") && clean.length > 4) stemCandidates.push(clean.slice(0, -2));

  for (const stem of stemCandidates) {
    if (wordDictCache[stem]) return sanitizeWordMeaning(wordDictCache[stem], clean);
    if (CORE_DICTIONARY[stem]) return sanitizeWordMeaning(CORE_DICTIONARY[stem], clean);
  }

  return "";
}

export function buildParsedEssay(essayObj, wordDictCache = {}, savedProgress = null) {
  if (!essayObj || !essayObj.en) return null;
  const rawSentences = splitIntoSentences(essayObj.en);
  if (!rawSentences.length) return null;

  const vnArray = Array.isArray(essayObj.vn) ? essayObj.vn : [];
  let totalEssayChars = 0;

  const sentences = rawSentences.map((trimmedSent, sIdx) => {
    const wordsRaw = trimmedSent.match(/[a-zA-Z0-9'-]+|[^a-zA-Z0-9'\-\s]+/g) || [];
    let cursor = 0;
    let sourceCursor = 0;
    const flatChars = [];

    const words = wordsRaw.map((wStr, wIdx) => {
      const isWord = /[a-zA-Z0-9]/.test(wStr);
      const localMeaning = isWord ? lookupLocalMeaning(wStr, wordDictCache) : "";
      const locatedAt = trimmedSent.indexOf(wStr, sourceCursor);
      const sourceOffset = locatedAt >= 0 ? locatedAt : sourceCursor;
      sourceCursor = sourceOffset + wStr.length;

      const charStart = cursor;
      for (let cIdx = 0; cIdx < wStr.length; cIdx++) {
        flatChars.push({
          flatIndex: cursor,
          char: wStr[cIdx],
          wordIndex: wIdx,
          charIndex: cIdx,
          isWord,
          wordText: wStr,
          sourceOffset: sourceOffset + cIdx,
        });
        cursor++;
        totalEssayChars++;
      }

      return {
        index: wIdx,
        text: wStr,
        cleanText: wStr.replace(/[^a-zA-Z0-9'-]/g, ""),
        isWord,
        meaning: isWord ? localMeaning || "từ vựng ngữ cảnh" : "",
        hasMeaning: !isWord || Boolean(localMeaning),
        charStart,
        charEnd: cursor,
        wrongChars: {}, // { [cIdx]: wrongChar }
        hintedCharIndex: null, // strictly at most 1 hinted char
      };
    });

    return {
      index: sIdx,
      text: trimmedSent,
      translation: vnArray[sIdx] || `Chưa có bản dịch câu ${sIdx + 1}`,
      words,
      flatChars,
      charCount: cursor,
      isCompleted: false,
      typedCharIndex: 0,
      typedWordIndex: 0,
    };
  });

  let currentSentenceIndex = 0;
  let isCompleted = false;

  // Restore saved progress compatible with vocaquill_essay_progress
  if (
    savedProgress &&
    Array.isArray(savedProgress.sentences) &&
    savedProgress.sentences.length === sentences.length
  ) {
    savedProgress.sentences.forEach((entry, sIdx) => {
      const sent = sentences[sIdx];
      if (!sent || !entry) return;
      sent.isCompleted = Boolean(entry.isCompleted);
      sent.typedCharIndex = sent.isCompleted
        ? sent.charCount
        : Math.min(sent.charCount, Math.max(0, Number(entry.typedCharIndex) || 0));
      sent.typedWordIndex = Math.min(
        Math.max(0, sent.words.length - 1),
        Math.max(0, Number(entry.typedWordIndex) || 0)
      );
      if (Array.isArray(entry.wrongChars)) {
        entry.wrongChars.forEach(([wIdx, pairs]) => {
          const wObj = sent.words[wIdx];
          if (!wObj || !Array.isArray(pairs)) return;
          pairs.forEach(([cIdx, ch]) => {
            if (typeof cIdx === "number" && typeof ch === "string") {
              wObj.wrongChars[cIdx] = ch;
            }
          });
        });
      }
    });

    currentSentenceIndex = Math.min(
      sentences.length - 1,
      Math.max(0, Number(savedProgress.currentSentenceIndex) || 0)
    );
    isCompleted = sentences.every((s) => s.isCompleted);
  }

  return {
    essayId: essayObj.id,
    title: essayObj.title,
    sentences,
    totalEssayChars: Math.max(1, totalEssayChars),
    currentSentenceIndex,
    consecutiveErrors: 0,
    startTime: null,
    totalTyped: 0,
    correctTyped: 0,
    hintsUsedCount: 0,
    weakWords: [],
    isCompleted,
  };
}

export function serializeEssayProgress(session) {
  if (!session || !session.sentences?.length) return null;
  return {
    currentSentenceIndex: session.currentSentenceIndex,
    sentences: session.sentences.map((s) => ({
      isCompleted: Boolean(s.isCompleted),
      typedCharIndex: s.isCompleted ? s.charCount : Math.min(s.charCount, s.typedCharIndex || 0),
      typedWordIndex: s.typedWordIndex || 0,
      wrongChars: s.words
        .map((w, wIdx) => {
          const entries = Object.entries(w.wrongChars || {}).map(([k, v]) => [Number(k), v]);
          return entries.length ? [wIdx, entries] : null;
        })
        .filter(Boolean),
    })),
  };
}

export function isCharVisibleByMode(charItem, mode) {
  if (!charItem) return false;
  if (!charItem.isWord) return true;
  if (mode === "ghost") return true;
  if (mode === "first" && charItem.charIndex === 0) return true;
  return false;
}

export function isWordCompletedCorrectly(sentence, wordIndex) {
  const word = sentence?.words[wordIndex];
  if (!sentence || !word) return false;
  if (!sentence.isCompleted && sentence.typedCharIndex < word.charEnd) return false;
  return Object.keys(word.wrongChars || {}).length === 0;
}

export function getMaskedWordDisplay(sentence, wordIndex, mode) {
  const word = sentence?.words[wordIndex];
  if (!word) return "";
  if (mode === "ghost" || isWordCompletedCorrectly(sentence, wordIndex)) {
    return word.text;
  }
  let out = "";
  for (let cIdx = 0; cIdx < word.text.length; cIdx++) {
    const flatIdx = word.charStart + cIdx;
    const isTyped = flatIdx < sentence.typedCharIndex;
    const wrongCh = word.wrongChars?.[cIdx];
    const isCurrentHinted =
      flatIdx === sentence.typedCharIndex && word.hintedCharIndex === cIdx;
    if (isTyped && !wrongCh) {
      out += word.text[cIdx];
    } else if (isCurrentHinted) {
      out += word.text[cIdx];
    } else if (!word.isWord) {
      out += word.text[cIdx];
    } else if (mode === "first" && cIdx === 0) {
      out += word.text[0];
    } else {
      out += "•";
    }
  }
  return out;
}

function cloneSentencesForUpdate(sentences, targetIdx) {
  return sentences.map((s, idx) =>
    idx !== targetIdx
      ? s
      : {
          ...s,
          words: s.words.map((w) => ({
            ...w,
            wrongChars: { ...(w.wrongChars || {}) },
          })),
        }
  );
}

function findNextUncompletedSentenceIndex(sentences, fromIndex) {
  for (let i = fromIndex + 1; i < sentences.length; i++) {
    if (!sentences[i].isCompleted) return i;
  }
  for (let i = 0; i < fromIndex; i++) {
    if (!sentences[i].isCompleted) return i;
  }
  return -1;
}

/**
 * Reveal strictly ONE single character at current cursor position.
 * Never reveals whole words; calling again before typing it correctly returns { hinted: false, reason }.
 */
export function applySingleCharHint(session, mode, fromAutoError = false) {
  if (!session || !session.sentences.length) return { session, hinted: false };
  const sIdx = session.currentSentenceIndex;
  const curSent = session.sentences[sIdx];
  if (!curSent || curSent.isCompleted) return { session, hinted: false };

  const curItem = curSent.flatChars[curSent.typedCharIndex];
  if (!curItem || !curItem.isWord) return { session, hinted: false };

  if (isCharVisibleByMode(curItem, mode)) {
    return {
      session,
      hinted: false,
      reason: fromAutoError ? null : "Ký tự này đã hiển thị — hãy gõ đúng để qua ký tự tiếp theo.",
    };
  }

  const curWord = curSent.words[curItem.wordIndex];
  if (curWord.hintedCharIndex === curItem.charIndex) {
    return {
      session,
      hinted: false,
      shake: true,
      reason: fromAutoError ? null : "Gõ đúng ký tự đang hiện trước khi gợi ý ký tự tiếp theo.",
    };
  }

  const sentences = cloneSentencesForUpdate(session.sentences, sIdx);
  const w = sentences[sIdx].words[curItem.wordIndex];
  w.hintedCharIndex = curItem.charIndex;

  const weakKey = curItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, "");
  const weakSet = new Set(session.weakWords || []);
  if (weakKey) weakSet.add(weakKey);

  return {
    session: {
      ...session,
      sentences,
      hintsUsedCount: session.hintsUsedCount + 1,
      weakWords: Array.from(weakSet),
    },
    hinted: true,
    shake: fromAutoError,
  };
}

/**
 * Pure typing transition for a single typed character.
 */
export function applyTypedChar(session, typedKey, { mode, errMode, now = Date.now() }) {
  if (!session || !session.sentences.length) return { session, event: "noop" };
  const sIdx = session.currentSentenceIndex;
  const origSent = session.sentences[sIdx];
  if (!origSent || origSent.isCompleted) {
    return { session, event: "already_completed" };
  }

  const sentences = cloneSentencesForUpdate(session.sentences, sIdx);
  const sent = sentences[sIdx];
  let charIdx = sent.typedCharIndex;

  const firstItem = sent.flatChars[charIdx];
  if (!firstItem) return { session, event: "noop" };

  // Ignore space right between words
  if (typedKey === " " && firstItem.charIndex === 0 && charIdx > 0) {
    return { session, event: "space_ignored" };
  }

  // Auto-skip leading non-word punctuation
  while (charIdx < sent.flatChars.length && !sent.flatChars[charIdx].isWord) {
    charIdx++;
  }
  if (charIdx >= sent.flatChars.length) {
    sent.typedCharIndex = sent.charCount;
    sent.isCompleted = true;
    return finalizeSentenceAdvance({ ...session, sentences }, sIdx);
  }

  const curItem = sent.flatChars[charIdx];
  const wordObj = sent.words[curItem.wordIndex];
  const expectedChar = curItem.char;
  const startTime = session.startTime || now;
  const totalTyped = session.totalTyped + 1;

  const isMatch =
    typedKey.toLowerCase() === expectedChar.toLowerCase() ||
    (typedKey === "'" && expectedChar === "’") ||
    (typedKey === '"' && expectedChar === "“");

  if (isMatch) {
    if (wordObj.hintedCharIndex === curItem.charIndex) {
      wordObj.hintedCharIndex = null;
    }
    delete wordObj.wrongChars[curItem.charIndex];

    charIdx++;
    while (charIdx < sent.flatChars.length && !sent.flatChars[charIdx].isWord) {
      charIdx++;
    }

    sent.typedCharIndex = charIdx;
    const nextItem = sent.flatChars[charIdx];
    sent.typedWordIndex = nextItem ? nextItem.wordIndex : Math.max(0, sent.words.length - 1);

    const updated = {
      ...session,
      sentences,
      startTime,
      totalTyped,
      correctTyped: session.correctTyped + 1,
      consecutiveErrors: 0,
    };

    if (!nextItem) {
      return finalizeSentenceAdvance(updated, sIdx);
    }
    return { session: updated, event: "correct" };
  }

  // Wrong keystroke
  const consecutiveErrors = session.consecutiveErrors + 1;
  const weakKey = curItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, "");
  const weakSet = new Set(session.weakWords || []);
  if (weakKey) weakSet.add(weakKey);

  if (errMode === "stop") {
    sent.typedCharIndex = charIdx;
    sent.typedWordIndex = curItem.wordIndex;
    let nextState = {
      ...session,
      sentences,
      startTime,
      totalTyped,
      consecutiveErrors,
      weakWords: Array.from(weakSet),
    };
    const alreadyHinted = wordObj.hintedCharIndex === curItem.charIndex;
    if (consecutiveErrors >= 2 && !alreadyHinted && !isCharVisibleByMode(curItem, mode)) {
      const hintRes = applySingleCharHint(nextState, mode, true);
      nextState = hintRes.session;
    }
    return { session: nextState, event: "wrong_stop", shakeIndex: charIdx };
  }

  // Free mode: record wrong char and advance
  wordObj.wrongChars[curItem.charIndex] = typedKey;
  charIdx++;
  while (charIdx < sent.flatChars.length && !sent.flatChars[charIdx].isWord) {
    charIdx++;
  }
  sent.typedCharIndex = charIdx;
  const nextItem = sent.flatChars[charIdx];
  sent.typedWordIndex = nextItem ? nextItem.wordIndex : Math.max(0, sent.words.length - 1);

  const updated = {
    ...session,
    sentences,
    startTime,
    totalTyped,
    consecutiveErrors,
    weakWords: Array.from(weakSet),
  };

  if (!nextItem) {
    return finalizeSentenceAdvance(updated, sIdx);
  }
  return { session: updated, event: "wrong_free" };
}

function finalizeSentenceAdvance(session, finishedIdx) {
  const sentences = session.sentences.slice();
  const doneSent = {
    ...sentences[finishedIdx],
    isCompleted: true,
    typedCharIndex: sentences[finishedIdx].charCount,
    typedWordIndex: Math.max(0, sentences[finishedIdx].words.length - 1),
  };
  sentences[finishedIdx] = doneSent;

  const nextUnfinished = findNextUncompletedSentenceIndex(sentences, finishedIdx);
  if (nextUnfinished >= 0) {
    const wrappedBack = nextUnfinished < finishedIdx;
    return {
      session: {
        ...session,
        sentences,
        currentSentenceIndex: nextUnfinished,
        consecutiveErrors: 0,
      },
      event: "sentence_done",
      finishedSentenceText: doneSent.text,
      wrappedToSentence: wrappedBack ? nextUnfinished + 1 : null,
    };
  }

  return {
    session: {
      ...session,
      sentences,
      isCompleted: true,
      consecutiveErrors: 0,
    },
    event: "essay_done",
    finishedSentenceText: doneSent.text,
  };
}

export function applyBackspace(session, errMode) {
  if (!session || errMode !== "free") return session;
  const sIdx = session.currentSentenceIndex;
  const origSent = session.sentences[sIdx];
  if (!origSent || origSent.typedCharIndex <= 0) return session;

  const sentences = cloneSentencesForUpdate(session.sentences, sIdx);
  const sent = sentences[sIdx];
  sent.isCompleted = false;

  let charIdx = sent.typedCharIndex;
  while (charIdx > 0 && !sent.flatChars[charIdx - 1].isWord) {
    charIdx--;
  }
  if (charIdx > 0) {
    charIdx--;
    const item = sent.flatChars[charIdx];
    const wObj = sent.words[item.wordIndex];
    if (wObj) {
      delete wObj.wrongChars[item.charIndex];
      if (wObj.hintedCharIndex === item.charIndex) wObj.hintedCharIndex = null;
    }
  }

  sent.typedCharIndex = charIdx;
  const curItem = sent.flatChars[charIdx];
  sent.typedWordIndex = curItem ? curItem.wordIndex : 0;

  return {
    ...session,
    sentences,
    isCompleted: false,
    consecutiveErrors: 0,
  };
}

export function resetSentenceInSession(session, targetIdx = session?.currentSentenceIndex) {
  if (!session || !session.sentences[targetIdx]) return session;
  const sentences = cloneSentencesForUpdate(session.sentences, targetIdx);
  const sent = sentences[targetIdx];
  sent.isCompleted = false;
  sent.typedCharIndex = 0;
  sent.typedWordIndex = 0;
  sent.words.forEach((w) => {
    w.wrongChars = {};
    w.hintedCharIndex = null;
  });
  return {
    ...session,
    sentences,
    isCompleted: false,
    consecutiveErrors: 0,
  };
}

export function computeEssayMetrics(session, now = Date.now()) {
  if (!session) return { wpm: 0, accuracy: 100, hints: 0, overallRatio: 0, sentencePct: 0 };
  const elapsedMins = session.startTime
    ? Math.max(0.01, (now - session.startTime) / 60000)
    : 0;
  const wpm =
    session.startTime && session.correctTyped > 0
      ? Math.round(session.correctTyped / 5 / elapsedMins)
      : 0;
  const accuracy =
    session.totalTyped > 0
      ? Math.round((session.correctTyped / session.totalTyped) * 100)
      : 100;

  let completedChars = 0;
  for (const s of session.sentences) {
    completedChars += s.isCompleted ? s.charCount : s.typedCharIndex || 0;
  }
  const overallRatio = session.isCompleted
    ? 1
    : Math.min(1, Math.max(0, completedChars / Math.max(1, session.totalEssayChars)));

  const cur = session.sentences[session.currentSentenceIndex];
  const sentencePct = !cur
    ? 0
    : cur.isCompleted
      ? 100
      : cur.charCount
        ? Math.round((cur.typedCharIndex / cur.charCount) * 100)
        : 0;

  return {
    wpm: Number.isFinite(wpm) ? wpm : 0,
    accuracy: Number.isFinite(accuracy) ? accuracy : 100,
    hints: session.hintsUsedCount || 0,
    overallRatio,
    sentencePct,
  };
}

export async function translateTextGtx(text) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(text)}`,
      { signal: ctrl.signal }
    );
    if (!res.ok) return "";
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return "";
    return data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("");
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

export async function translateSentenceMyMemory(trimmed) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|vi`,
      { signal: ctrl.signal }
    );
    const data = await res.json();
    return data?.responseData?.translatedText || "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
