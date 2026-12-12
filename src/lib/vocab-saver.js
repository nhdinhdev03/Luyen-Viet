/**
 * Save / Unsave Highlighted Vocabulary directly into Vocaquill's Personal Decks
 * (STORAGE_KEYS.VOCAB_DECKS) with case-insensitive deduplication and rich metadata.
 */

export const READING_SAVED_DECK_ID = "vdeck-reading-saved";
export const READING_SAVED_DECK_TITLE = "Từ đã lưu khi tra nhanh";

export function normalizeVocabTermKey(term) {
  return String(term || "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildSavedItemId(term) {
  const slug = normalizeVocabTermKey(term)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `saved-${slug || Date.now()}`;
}

/**
 * Find whether a term is already saved in the reading-saved deck (or any personal deck).
 */
export function findSavedVocabEntry(personalDecks = [], term = "") {
  const key = normalizeVocabTermKey(term);
  if (!key || !Array.isArray(personalDecks)) return null;

  // Prefer the dedicated reading-saved deck first
  const readingDeck = personalDecks.find((d) => d?.id === READING_SAVED_DECK_ID);
  if (readingDeck && Array.isArray(readingDeck.items)) {
    const match = readingDeck.items.find((it) => normalizeVocabTermKey(it?.term) === key);
    if (match) {
      return { deckId: readingDeck.id, deckTitle: readingDeck.title, item: match, inReadingDeck: true };
    }
  }

  for (const deck of personalDecks) {
    if (!deck || deck.id === READING_SAVED_DECK_ID || !Array.isArray(deck.items)) continue;
    const match = deck.items.find((it) => normalizeVocabTermKey(it?.term) === key);
    if (match) {
      return { deckId: deck.id, deckTitle: deck.title, item: match, inReadingDeck: false };
    }
  }

  return null;
}

/**
 * Toggle saving/unsaving a highlighted term into the user's personal decks.
 * - Never creates duplicate items (case-insensitive normalized key).
 * - Never overwrites or removes other personal decks.
 * - Removes empty reading-saved deck cleanly if its last item is unsaved.
 */
export function toggleSaveReadingVocab(
  personalDecks = [],
  {
    term,
    meaning,
    ipa = "",
    pos = "",
    example = "",
    unitId = "",
    unitTitle = "",
    lessonTag = "",
    readingTitle = "",
  } = {}
) {
  const cleanTerm = String(term || "").replace(/\s+/g, " ").trim();
  const cleanMeaning = String(meaning || "").replace(/\s+/g, " ").trim();
  const key = normalizeVocabTermKey(cleanTerm);

  if (!key) {
    return { nextDecks: personalDecks, saved: false, changed: false, deckTitle: READING_SAVED_DECK_TITLE };
  }

  const decks = Array.isArray(personalDecks) ? personalDecks.slice() : [];
  const existing = findSavedVocabEntry(decks, cleanTerm);

  // Unsave if already present
  if (existing) {
    const nextDecks = decks
      .map((d) => {
        if (d.id !== existing.deckId) return d;
        const filtered = (d.items || []).filter((it) => normalizeVocabTermKey(it?.term) !== key);
        return { ...d, items: filtered, updatedAt: Date.now() };
      })
      .filter((d) => Array.isArray(d.items) && d.items.length > 0);

    return {
      nextDecks,
      saved: false,
      changed: true,
      deckId: existing.deckId,
      deckTitle: existing.deckTitle || READING_SAVED_DECK_TITLE,
    };
  }

  if (!cleanMeaning) {
    return { nextDecks: decks, saved: false, changed: false, deckTitle: READING_SAVED_DECK_TITLE };
  }

  const newItem = {
    id: buildSavedItemId(cleanTerm),
    term: cleanTerm,
    meaning: cleanMeaning,
    ipa: String(ipa || "").trim(),
    pos: String(pos || "").trim(),
    example: String(example || "").replace(/\s+/g, " ").trim(),
    unitId: String(unitId || ""),
    unitTitle: String(unitTitle || ""),
    lessonTag: String(lessonTag || ""),
    readingTitle: String(readingTitle || ""),
    savedAt: Date.now(),
  };

  const idx = decks.findIndex((d) => d?.id === READING_SAVED_DECK_ID);
  if (idx >= 0) {
    const cur = decks[idx];
    decks[idx] = {
      ...cur,
      items: [newItem, ...(cur.items || [])],
      updatedAt: Date.now(),
    };
  } else {
    decks.unshift({
      id: READING_SAVED_DECK_ID,
      title: READING_SAVED_DECK_TITLE,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      items: [newItem],
    });
  }

  return {
    nextDecks: decks,
    saved: true,
    changed: true,
    deckId: READING_SAVED_DECK_ID,
    deckTitle: READING_SAVED_DECK_TITLE,
    item: newItem,
  };
}
