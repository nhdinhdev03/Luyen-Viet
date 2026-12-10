/**
 * Vocaquill Vocabulary Learn & Bulk Import Studio Module
 * - Quizlet-style 4-option multiple choice (keys 1-4) + Active Recall typing mode
 * - Smooth 6-segment GPU mastery bar with wrong-card re-queue & weak-word review
 * - Bulk Import from Excel/Word/Google Docs/CSV with configurable delimiters + live preview
 * - Full pronunciation support for every word/phrase while studying (shared multi-voice engine)
 */

const STORAGE_DECKS_KEY = "vocaquill_vocab_decks";
const STORAGE_LAST_DECK_KEY = "vocaquill_vocab_last_deck";
const STORAGE_VOCAB_PROGRESS_KEY = "vocaquill_vocab_progress";
const STORAGE_VOCAB_AUTOREAD_KEY = "vocaquill_vocab_auto_read";

const SPEAKER_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
  '<path d="M2.5 6.2h2.6l3.4-3v9.6l-3.4-3H2.5z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
  '<path d="M11 5.4a3.5 3.5 0 0 1 0 5.2M12.8 3.6a6 6 0 0 1 0 8.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
  "</svg>";

const vState = {
  decks: [],
  currentDeckId: null,
  editingDeckId: null,
  studyDir: "meaning-to-term", // 'meaning-to-term' (VN -> EN, Image 1) | 'term-to-meaning' (EN -> VN)
  studyMode: "mcq", // 'mcq' | 'type'
  autoRead: true,
  swapCols: false,
  masteredIds: new Set(),
  missedIds: new Set(),
  queueIds: [],
  totalAttempts: 0,
  correctAttempts: 0,
  currentCard: null,
  currentChoices: [],
  isAnswered: false,
  typeHintCount: 0,
};

let bridge = null;
let vel = {};
let autoNextTimer = null;
let clearAllDecksArmed = false;
let clearAllDecksTimer = null;

function cacheVocabElements() {
  const ids = {
    panel: "panel-vocab",
    btnDirMeaning: "vc-dir-meaning",
    btnDirTerm: "vc-dir-term",
    btnModeMcq: "vc-mode-mcq",
    btnModeType: "vc-mode-type",
    btnAutoRead: "vc-btn-auto-read",
    btnVoice: "vc-btn-voice",
    voiceLabel: "vc-voice-label",
    selectRate: "vc-select-rate",
    btnOpenImport: "vc-btn-open-import",
    currentDeckLabel: "vc-current-deck-label",
    progressWrap: "vc-progress-wrap",
    masteredCount: "vc-mastered-count",
    totalCount: "vc-total-count",
    segments: "vc-segments",
    btnShuffle: "vc-btn-shuffle",
    btnRestart: "vc-btn-restart",
    learnCard: "vc-learn-card",
    promptLabel: "vc-prompt-label",
    cardBadge: "vc-card-badge",
    btnSpeakPrompt: "vc-btn-speak-prompt",
    promptText: "vc-prompt-text",
    instructionLabel: "vc-instruction-label",
    shortcutHint: "vc-shortcut-hint",
    choicesGrid: "vc-choices-grid",
    typeBox: "vc-type-box",
    typeHintPreview: "vc-type-hint-preview",
    typeInput: "vc-type-input",
    btnTypeHint: "vc-btn-type-hint",
    btnTypeSubmit: "vc-btn-type-submit",
    feedback: "vc-feedback",
    feedbackText: "vc-feedback-text",
    btnFeedbackSpeak: "vc-btn-feedback-speak",
    btnNextCard: "vc-btn-next-card",
    emptyState: "vc-empty-state",
    btnEmptyImport: "vc-btn-empty-import",
    doneState: "vc-done-state",
    btnDoneImport: "vc-btn-done-import",
    doneMastered: "vc-done-mastered",
    doneAcc: "vc-done-acc",
    doneMissed: "vc-done-missed",
    doneMissedList: "vc-done-missed-list",
    btnPracticeMissed: "vc-btn-practice-missed",
    btnDoneRestart: "vc-btn-done-restart",
    importDrawer: "vc-import-drawer",
    btnCloseImport: "vc-btn-close-import",
    savedDecksList: "vc-saved-decks-list",
    btnClearAllDecks: "vc-btn-clear-all-decks",
    fileInput: "vc-file-input",
    btnUploadFile: "vc-btn-upload-file",
    btnSwapCols: "vc-btn-swap-cols",
    inputDeckTitle: "vc-input-deck-title",
    importTextarea: "vc-import-textarea",
    customTermSep: "vc-custom-term-sep",
    customCardSep: "vc-custom-card-sep",
    previewCount: "vc-preview-count",
    previewList: "vc-preview-list",
    btnCancelEdit: "vc-btn-cancel-edit",
    btnClearImport: "vc-btn-clear-import",
    btnSaveDeck: "vc-btn-save-deck",
  };
  vel = {};
  for (const [k, id] of Object.entries(ids)) {
    vel[k] = document.getElementById(id);
  }
}

/* ---------------- Storage ---------------- */
function loadDecksFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        vState.decks = parsed.filter(
          (d) => d && typeof d.id === "string" && Array.isArray(d.items) && d.items.length > 0
        );
      }
    }
    const autoReadRaw = localStorage.getItem(STORAGE_VOCAB_AUTOREAD_KEY);
    if (autoReadRaw === "0") vState.autoRead = false;
  } catch {
    vState.decks = [];
  }
}

function saveDecksToStorage() {
  try {
    localStorage.setItem(STORAGE_DECKS_KEY, JSON.stringify(vState.decks));
  } catch {}
}

function saveLastDeckId(id) {
  try {
    if (id) localStorage.setItem(STORAGE_LAST_DECK_KEY, id);
    else localStorage.removeItem(STORAGE_LAST_DECK_KEY);
  } catch {}
}

function loadAllVocabProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_VOCAB_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return {};
}

function saveCurrentDeckProgress() {
  if (!vState.currentDeckId) return;
  try {
    const all = loadAllVocabProgress();
    all[vState.currentDeckId] = {
      masteredIds: Array.from(vState.masteredIds),
      missedIds: Array.from(vState.missedIds),
      queueIds: vState.queueIds.slice(),
      totalAttempts: vState.totalAttempts,
      correctAttempts: vState.correctAttempts,
      studyDir: vState.studyDir,
      studyMode: vState.studyMode,
    };
    localStorage.setItem(STORAGE_VOCAB_PROGRESS_KEY, JSON.stringify(all));
  } catch {}
}

function clearDeckProgress(deckId) {
  if (!deckId) return;
  try {
    const all = loadAllVocabProgress();
    if (deckId in all) {
      delete all[deckId];
      localStorage.setItem(STORAGE_VOCAB_PROGRESS_KEY, JSON.stringify(all));
    }
  } catch {}
}

const VI_DIACRITIC_RE =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

// Common ASCII-only Vietnamese words (strictly excluding common English words)
const VI_ASCII_STARTERS = new Set([
  "xin", "theo", "khong", "nguoi", "cong", "viec", "thoi", "quen", "tien", "tieu",
  "hoc", "ngay", "nha", "nhieu", "rat", "nhung", "cac", "cai", "su", "trong", "ngoai",
  "tren", "duoi", "truoc", "sau", "khi", "neu", "tuy", "cho", "cua", "voi", "nhu",
  "thay", "khien", "giup", "tao", "tang", "giam", "giu", "mang", "dua", "gui", "nhan",
  "mua", "tra", "doc", "viet", "nghe", "noi", "xem", "tim", "biet", "hieu", "nghi",
  "chon", "dong", "chay", "dung", "ngoi", "uong", "ngu", "choi", "thich", "yeu",
  "ghet", "muon", "phai", "nen", "dang", "chua", "hoan", "thanh", "phat", "trien",
  "giai", "quyet", "thien", "kiem", "soat", "tiet", "giao", "duc", "kinh", "truong",
  "hoi", "suc", "khoe", "hoa", "gia", "dinh", "cuoc", "song", "thong", "quan", "trong",
  "thuong", "xuyen", "luon", "doi", "luoi", "bieng", "thu", "gian", "thoai", "mai",
  "nhanh", "cham", "khac", "giong", "chung", "rieng", "chinh", "phu", "moi", "tot",
  "xau", "vui", "buon", "kho", "cao", "thap", "dai", "ngan", "gan", "sai", "hay",
  "hoac", "va", "la", "co", "di", "lam", "len", "xuong", "vao", "qua", "lai", "tai",
  "boi", "tu", "den", "ve", "mot", "hai", "bon", "bay", "tam", "chin", "muoi", "chao",
]);

/* ---------------- Bulk Import Parser ---------------- */
function unescapeCustomSep(str) {
  return String(str || "")
    .replace(/\\t/g, "\t")
    .replace(/\\n/g, "\n");
}

function getSelectedRadioValue(name, fallback) {
  const checked = vel.importDrawer?.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : fallback;
}

function resolveDelimiters() {
  const termMode = getSelectedRadioValue("vc-term-sep", "auto");
  const cardMode = getSelectedRadioValue("vc-card-sep", "newline");

  let termSep = "\t";
  if (termMode === "comma") termSep = ",";
  else if (termMode === "colon") termSep = ":";
  else if (termMode === "dash") termSep = " - ";
  else if (termMode === "custom") {
    termSep = unescapeCustomSep(vel.customTermSep?.value || "|") || "|";
  }

  let cardSep = "\n";
  if (cardMode === "semicolon") cardSep = ";";
  else if (cardMode === "custom") {
    cardSep = unescapeCustomSep(vel.customCardSep?.value || "\n\n") || "\n";
  }

  return { termMode, cardMode, termSep, cardSep };
}

function splitCsvFirstColumn(line) {
  if (!line.startsWith('"')) {
    const idx = line.indexOf(",");
    if (idx < 0) return null;
    return [line.slice(0, idx), line.slice(idx + 1)];
  }
  let i = 1;
  let col1 = "";
  while (i < line.length) {
    if (line[i] === '"') {
      if (line[i + 1] === '"') {
        col1 += '"';
        i += 2;
        continue;
      }
      i++;
      break;
    }
    col1 += line[i++];
  }
  const restStart = line.indexOf(",", i);
  if (restStart < 0) return null;
  let col2 = line.slice(restStart + 1).trim();
  if (col2.startsWith('"') && col2.endsWith('"') && col2.length >= 2) {
    col2 = col2.slice(1, -1).replace(/""/g, '"');
  }
  return [col1, col2];
}

function splitEnViBoundary(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;

  const viFlags = tokens.map((t) => VI_DIACRITIC_RE.test(t));
  const firstViIdx = viFlags.indexOf(true);
  const lastViIdx = viFlags.lastIndexOf(true);
  const firstClean = tokens[0].replace(/[^a-zA-Z]/g, "").toLowerCase();
  const startsWithVi =
    firstViIdx === 0 ||
    (firstViIdx === 1 && Boolean(firstClean) && VI_ASCII_STARTERS.has(firstClean));

  // Case B (checked before A when Vietnamese clearly starts the line, e.g. "Xin chào Hello", "Theo kịp keep up")
  if (startsWithVi && lastViIdx >= 0 && lastViIdx < tokens.length - 1) {
    let splitIdx = lastViIdx + 1;
    while (splitIdx < tokens.length - 1) {
      const cur = tokens[splitIdx].replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (cur && VI_ASCII_STARTERS.has(cur)) splitIdx++;
      else break;
    }
    return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
  }

  // Case A: English first, Vietnamese second (e.g. "Hello Xin chào", "keep up Theo kịp tiến độ")
  if (firstViIdx >= 1) {
    let splitIdx = firstViIdx;
    while (splitIdx > 1) {
      const prev = tokens[splitIdx - 1];
      const cleanPrev = prev.replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (/^[A-Z]/.test(prev) && prev !== "I") {
        splitIdx--;
        break;
      }
      if (cleanPrev && VI_ASCII_STARTERS.has(cleanPrev)) {
        splitIdx--;
      } else {
        break;
      }
    }
    return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
  }

  // Case C: Pure ASCII without diacritics (e.g. "Hello Xin chao", "keep up theo kip", "hello hi")
  for (let i = 1; i < tokens.length; i++) {
    const clean = tokens[i].replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (clean && VI_ASCII_STARTERS.has(clean)) {
      return [tokens.slice(0, i).join(" "), tokens.slice(i).join(" ")];
    }
  }
  for (let i = 1; i < tokens.length; i++) {
    if (/^[A-Z]/.test(tokens[i]) && tokens[i] !== "I") {
      return [tokens.slice(0, i).join(" "), tokens.slice(i).join(" ")];
    }
  }

  // Final fallback for simple 2+ word space-separated input
  return [tokens[0], tokens.slice(1).join(" ")];
}

function smartSplitLine(rawLine) {
  // Strip optional list prefixes like "1. ", "2) ", "• ", "- "
  const cleaned = rawLine.replace(/^\s*(?:\d+[.)]\s+|[•*]\s+|-\s+)/, "");
  const trimmed = cleaned.trim();
  if (!trimmed) return null;

  // 1. Tab (Excel / Google Sheets / Quizlet)
  const tabIdx = cleaned.indexOf("\t");
  if (tabIdx > 0) {
    return [cleaned.slice(0, tabIdx), cleaned.slice(tabIdx + 1)];
  }

  // 2. Spaced dash / en-dash / em-dash ("keep up - Theo kịp")
  const dashMatch = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
  if (dashMatch && dashMatch[1].trim() && dashMatch[2].trim()) {
    return [dashMatch[1], dashMatch[2]];
  }

  // 3. Colon ("keep up: Theo kịp")
  const colonMatch = trimmed.match(/^([^:]+?)\s*:\s+(.+)$/);
  if (colonMatch) {
    return [colonMatch[1], colonMatch[2]];
  }

  // 4. Pipe or equals ("keep up | Theo kịp", "keep up = Theo kịp")
  const pipeEqMatch = trimmed.match(/^([^|=]+?)\s*[|=]\s*(.+)$/);
  if (pipeEqMatch && pipeEqMatch[1].trim() && pipeEqMatch[2].trim()) {
    return [pipeEqMatch[1], pipeEqMatch[2]];
  }

  // 5. Multiple spaces ("Hello   Xin chào")
  const multiSpaceMatch = trimmed.match(/^(.*?)\s{2,}(.+)$/);
  if (multiSpaceMatch && multiSpaceMatch[1].trim() && multiSpaceMatch[2].trim()) {
    return [multiSpaceMatch[1], multiSpaceMatch[2]];
  }

  // 6. Comma / CSV (avoid splitting a comma inside a Vietnamese meaning like "be laid back Thư giãn, thoải mái")
  if (trimmed.includes(",")) {
    const csvPair = splitCsvFirstColumn(trimmed);
    if (csvPair) {
      const leftClean = csvPair[0].trim();
      const rightClean = csvPair[1].trim();
      const leftMixesEnVi =
        VI_DIACRITIC_RE.test(leftClean) && /\b[a-zA-Z]{2,}\b/.test(leftClean) && leftClean.split(/\s+/).length >= 3;
      if (leftClean && rightClean && !leftMixesEnVi) {
        return [leftClean, rightClean];
      }
    }
  }

  // 7. Smart English <-> Vietnamese space boundary ("Hello Xin chào", "keep up Theo kịp...")
  return splitEnViBoundary(trimmed);
}

function parseImportText(rawText, overrideTermMode = null) {
  const normalized = String(rawText || "").replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return { items: [], skipped: 0, termMode: overrideTermMode || "auto" };

  const resolved = resolveDelimiters();
  const termMode = overrideTermMode || resolved.termMode;
  const { termSep, cardSep } = resolved;
  const rawCards = normalized.split(cardSep);
  const items = [];
  let skipped = 0;

  rawCards.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    let left = "";
    let right = "";

    if (termMode === "auto") {
      const pair = smartSplitLine(rawLine);
      if (!pair) {
        skipped++;
        return;
      }
      [left, right] = pair;
    } else if (termMode === "comma") {
      const pair = splitCsvFirstColumn(trimmed);
      if (!pair) {
        skipped++;
        return;
      }
      [left, right] = pair;
    } else if (termMode === "dash") {
      const match = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
      if (!match) {
        skipped++;
        return;
      }
      left = match[1];
      right = match[2];
    } else {
      const splitIdx = rawLine.indexOf(termSep);
      if (splitIdx < 0) {
        skipped++;
        return;
      }
      left = rawLine.slice(0, splitIdx);
      right = rawLine.slice(splitIdx + termSep.length);
    }

    const cleanLeft = left.replace(/\s+/g, " ").trim();
    const cleanRight = right.replace(/\s+/g, " ").trim();
    if (!cleanLeft || !cleanRight) {
      skipped++;
      return;
    }

    const term = vState.swapCols ? cleanRight : cleanLeft;
    const meaning = vState.swapCols ? cleanLeft : cleanRight;
    items.push({ id: `v-${idx}-${Date.now()}`, term, meaning });
  });

  return { items, skipped, termMode };
}

function renderImportPreview() {
  if (!vel.previewList || !vel.previewCount) return;
  const raw = vel.importTextarea?.value || "";
  const { items, skipped, termMode } = parseImportText(raw);

  vel.previewCount.textContent =
    skipped > 0
      ? `${items.length} thẻ hợp lệ (${skipped} dòng bỏ qua)`
      : `${items.length} thẻ`;

  vel.previewList.replaceChildren();

  if (!items.length) {
    const msg = document.createElement("div");
    msg.className = "st-saved-empty";
    if (!raw.trim()) {
      msg.textContent =
        "Dán dữ liệu từ Excel/Word/Docs hoặc nhập trực tiếp (vd: «Hello Xin chào», «keep up - Theo kịp», «Từ [Tab] Nghĩa»).";
    } else if (termMode !== "auto") {
      const autoAttempt = parseImportText(raw, "auto");
      msg.textContent =
        termMode === "tab" && !raw.includes("\t")
          ? "Chưa thấy ký tự Tab (phím Tab) trong dữ liệu — bạn đang ngăn cách bằng dấu cách hoặc ký tự khác. "
          : "Chưa tách được cặp Từ – Nghĩa nào với dấu phân cách hiện tại. ";
      if (autoAttempt.items.length > 0) {
        const autoBtn = document.createElement("button");
        autoBtn.type = "button";
        autoBtn.className = "st-ctrl";
        autoBtn.style.marginLeft = "6px";
        autoBtn.textContent = `Chuyển sang Tự động (${autoAttempt.items.length} thẻ)`;
        autoBtn.addEventListener("click", () => {
          const autoRadio = vel.importDrawer?.querySelector('input[name="vc-term-sep"][value="auto"]');
          if (autoRadio) autoRadio.checked = true;
          renderImportPreview();
        });
        msg.appendChild(autoBtn);
      }
    } else {
      msg.textContent = "Mỗi dòng cần gồm cả Từ/Cụm và Nghĩa (vd: «Hello Xin chào» hoặc «keep up - Theo kịp»).";
    }
    vel.previewList.appendChild(msg);
    return;
  }

  const frag = document.createDocumentFragment();
  const maxShow = 60;
  items.slice(0, maxShow).forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "vc-preview-row";

    const num = document.createElement("span");
    num.className = "vc-preview-row__idx";
    num.textContent = String(idx + 1);

    const termEl = document.createElement("span");
    termEl.className = "vc-preview-row__term";
    termEl.textContent = item.term;
    termEl.title = item.term;

    const defEl = document.createElement("span");
    defEl.className = "vc-preview-row__def";
    defEl.textContent = item.meaning;
    defEl.title = item.meaning;

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "vc-preview-row__play";
    playBtn.textContent = "Nghe";
    playBtn.addEventListener("click", () => bridge?.speakText(item.term));

    row.append(num, termEl, defEl, playBtn);
    frag.appendChild(row);
  });

  if (items.length > maxShow) {
    const more = document.createElement("div");
    more.className = "st-saved-empty";
    more.textContent = `… và còn ${items.length - maxShow} thẻ nữa sẽ được nhập đầy đủ.`;
    frag.appendChild(more);
  }

  vel.previewList.appendChild(frag);
}

/* ---------------- Deck Management ---------------- */
function getCurrentDeck() {
  return vState.decks.find((d) => d.id === vState.currentDeckId) || null;
}

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadDeck(deck, restoreProgress = true) {
  clearTimeout(autoNextTimer);
  bridge?.stopSpeech();

  if (!deck || !deck.items.length) {
    vState.currentDeckId = null;
    vState.currentCard = null;
    vState.queueIds = [];
    vState.masteredIds.clear();
    vState.missedIds.clear();
    saveLastDeckId(null);
    if (vel.currentDeckLabel) vel.currentDeckLabel.textContent = "Nhập từ vựng";
    renderEmptyVocabView();
    renderSavedDecksList();
    return;
  }

  vState.currentDeckId = deck.id;
  saveLastDeckId(deck.id);
  if (vel.currentDeckLabel) {
    vel.currentDeckLabel.textContent = `${deck.title} (${deck.items.length})`;
  }

  const validIds = new Set(deck.items.map((it) => it.id));
  const saved = restoreProgress ? loadAllVocabProgress()[deck.id] : null;

  if (saved && Array.isArray(saved.queueIds)) {
    vState.masteredIds = new Set((saved.masteredIds || []).filter((id) => validIds.has(id)));
    vState.missedIds = new Set((saved.missedIds || []).filter((id) => validIds.has(id)));
    const validQueue = saved.queueIds.filter((id) => validIds.has(id) && !vState.masteredIds.has(id));
    // Ensure any unmastered items not in queue are appended
    const inQueue = new Set(validQueue);
    deck.items.forEach((it) => {
      if (!vState.masteredIds.has(it.id) && !inQueue.has(it.id)) {
        validQueue.push(it.id);
      }
    });
    vState.queueIds = validQueue;
    vState.totalAttempts = Number(saved.totalAttempts) || 0;
    vState.correctAttempts = Number(saved.correctAttempts) || 0;
    if (saved.studyDir === "term-to-meaning" || saved.studyDir === "meaning-to-term") {
      vState.studyDir = saved.studyDir;
    }
    if (saved.studyMode === "mcq" || saved.studyMode === "type") {
      vState.studyMode = saved.studyMode;
    }
  } else {
    vState.masteredIds = new Set();
    vState.missedIds = new Set();
    vState.queueIds = shuffleArray(deck.items.map((it) => it.id));
    vState.totalAttempts = 0;
    vState.correctAttempts = 0;
  }

  syncVocabModeButtons();
  renderSavedDecksList();
  renderNextCardOrDone(false);
}

function resetCurrentDeckSession(onlyMissed = false) {
  const deck = getCurrentDeck();
  if (!deck) return;
  clearTimeout(autoNextTimer);
  bridge?.stopSpeech();

  if (onlyMissed && vState.missedIds.size > 0) {
    const missedList = Array.from(vState.missedIds);
    missedList.forEach((id) => vState.masteredIds.delete(id));
    vState.missedIds.clear();
    vState.queueIds = shuffleArray(missedList);
  } else {
    vState.masteredIds.clear();
    vState.missedIds.clear();
    vState.queueIds = shuffleArray(deck.items.map((it) => it.id));
    vState.totalAttempts = 0;
    vState.correctAttempts = 0;
  }

  saveCurrentDeckProgress();
  renderNextCardOrDone(true);
}

/* ---------------- Progress Bar & Learn Rendering ---------------- */
function updateSegmentedProgress() {
  const deck = getCurrentDeck();
  const total = deck ? deck.items.length : 0;
  const mastered = vState.masteredIds.size;

  if (vel.masteredCount) vel.masteredCount.textContent = String(mastered);
  if (vel.totalCount) vel.totalCount.textContent = String(total);

  if (!vel.segments) return;
  const fills = vel.segments.querySelectorAll(".vc-seg-fill");
  const segCount = fills.length || 6;
  const ratio = total > 0 ? Math.min(1, Math.max(0, mastered / total)) : 0;
  const scaled = ratio * segCount;

  fills.forEach((fill, idx) => {
    const segFill = Math.min(1, Math.max(0, scaled - idx));
    fill.style.transform = `scaleX(${segFill.toFixed(4)})`;
  });
}

function renderEmptyVocabView() {
  if (vel.progressWrap) vel.progressWrap.hidden = true;
  if (vel.learnCard) vel.learnCard.hidden = true;
  if (vel.doneState) vel.doneState.hidden = true;
  if (vel.emptyState) vel.emptyState.hidden = false;
}

function renderDoneVocabView() {
  const deck = getCurrentDeck();
  if (!deck) {
    renderEmptyVocabView();
    return;
  }

  updateSegmentedProgress();
  if (vel.progressWrap) vel.progressWrap.hidden = false;
  if (vel.learnCard) vel.learnCard.hidden = true;
  if (vel.emptyState) vel.emptyState.hidden = true;
  if (vel.doneState) vel.doneState.hidden = false;

  const acc = vState.totalAttempts
    ? Math.round((vState.correctAttempts / vState.totalAttempts) * 100)
    : 100;

  if (vel.doneMastered) vel.doneMastered.textContent = `${vState.masteredIds.size}/${deck.items.length}`;
  if (vel.doneAcc) vel.doneAcc.textContent = `${acc}%`;
  if (vel.doneMissed) vel.doneMissed.textContent = `${vState.missedIds.size} từ`;

  if (vel.btnPracticeMissed) {
    vel.btnPracticeMissed.hidden = vState.missedIds.size === 0;
    vel.btnPracticeMissed.textContent = `Ôn lại từ hay sai (${vState.missedIds.size})`;
  }

  if (vel.doneMissedList) {
    vel.doneMissedList.replaceChildren();
    if (vState.missedIds.size === 0) {
      const ok = document.createElement("span");
      ok.className = "st-saved-empty";
      ok.textContent = "Xuất sắc! Bạn đã thuộc toàn bộ bộ từ mà không nhầm từ nào.";
      vel.doneMissedList.appendChild(ok);
    } else {
      const frag = document.createDocumentFragment();
      deck.items.forEach((item) => {
        if (!vState.missedIds.has(item.id)) return;
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "st-chip";
        const en = document.createElement("span");
        en.className = "st-chip__en";
        en.textContent = item.term;
        const vn = document.createElement("span");
        vn.className = "st-chip__vn";
        vn.textContent = item.meaning;
        chip.append(en, vn);
        chip.addEventListener("click", () => bridge?.speakText(item.term));
        frag.appendChild(chip);
      });
      vel.doneMissedList.appendChild(frag);
    }
  }
}

function buildChoicesForCard(deck, card) {
  const field = vState.studyDir === "meaning-to-term" ? "term" : "meaning";
  const targetVal = card[field].toLowerCase();
  const seenVals = new Set([targetVal]);

  const pool = shuffleArray(deck.items.filter((it) => it.id !== card.id));
  const distractors = [];
  for (const candidate of pool) {
    if (distractors.length >= 3) break;
    const val = candidate[field].toLowerCase();
    if (seenVals.has(val)) continue;
    seenVals.add(val);
    distractors.push(candidate);
  }

  return shuffleArray([card, ...distractors]);
}

function animateCardEntrance() {
  if (!vel.learnCard) return;
  vel.learnCard.classList.remove("is-entering");
  void vel.learnCard.offsetWidth;
  vel.learnCard.classList.add("is-entering");
}

function renderNextCardOrDone(animate = true) {
  clearTimeout(autoNextTimer);
  const deck = getCurrentDeck();
  if (!deck) {
    renderEmptyVocabView();
    return;
  }

  updateSegmentedProgress();

  if (!vState.queueIds.length) {
    vState.currentCard = null;
    renderDoneVocabView();
    return;
  }

  const nextId = vState.queueIds[0];
  const card = deck.items.find((it) => it.id === nextId);
  if (!card) {
    vState.queueIds.shift();
    renderNextCardOrDone(animate);
    return;
  }

  vState.currentCard = card;
  vState.isAnswered = false;
  vState.typeHintCount = 0;

  if (vel.progressWrap) vel.progressWrap.hidden = false;
  if (vel.emptyState) vel.emptyState.hidden = true;
  if (vel.doneState) vel.doneState.hidden = true;
  if (vel.learnCard) vel.learnCard.hidden = false;
  if (vel.feedback) vel.feedback.hidden = true;

  const isMeaningPrompt = vState.studyDir === "meaning-to-term" || vState.studyMode === "type";

  if (vel.promptLabel) {
    vel.promptLabel.textContent = isMeaningPrompt ? "Thuật ngữ" : "Định nghĩa";
  }
  if (vel.cardBadge) {
    vel.cardBadge.hidden = !vState.missedIds.has(card.id);
  }
  if (vel.promptText) {
    vel.promptText.textContent = isMeaningPrompt ? card.meaning : card.term;
  }

  if (vState.studyMode === "mcq") {
    if (vel.instructionLabel) vel.instructionLabel.textContent = "Chọn đáp án đúng";
    if (vel.shortcutHint) vel.shortcutHint.textContent = "Phím 1–4 chọn nhanh · R nghe phát âm";
    if (vel.choicesGrid) vel.choicesGrid.hidden = false;
    if (vel.typeBox) vel.typeBox.hidden = true;

    vState.currentChoices = buildChoicesForCard(deck, card);
    renderMcqChoices(isMeaningPrompt);
  } else {
    if (vel.instructionLabel) vel.instructionLabel.textContent = "Gõ lại từ hoặc cụm tiếng Anh";
    if (vel.shortcutHint) vel.shortcutHint.textContent = "Enter kiểm tra · Tab gợi ý 1 chữ · Ctrl+S nghe";
    if (vel.choicesGrid) vel.choicesGrid.hidden = true;
    if (vel.typeBox) vel.typeBox.hidden = false;
    if (vel.typeHintPreview) vel.typeHintPreview.hidden = true;
    if (vel.typeInput) {
      vel.typeInput.value = "";
      vel.typeInput.disabled = false;
      if (bridge?.getActiveTab() === "vocab" && vel.importDrawer?.hidden) {
        vel.typeInput.focus({ preventScroll: true });
      }
    }
    if (vel.btnTypeHint) vel.btnTypeHint.disabled = false;
    if (vel.btnTypeSubmit) vel.btnTypeSubmit.disabled = false;
  }

  if (animate) animateCardEntrance();

  // In EN -> VN mode, auto-speak the English prompt when entering the card
  if (!isMeaningPrompt && vState.autoRead && bridge?.getActiveTab() === "vocab" && vel.importDrawer?.hidden) {
    bridge.speakText(card.term);
  }
}

function renderMcqChoices(showEnglishChoices) {
  if (!vel.choicesGrid) return;
  vel.choicesGrid.replaceChildren();
  const frag = document.createDocumentFragment();

  vState.currentChoices.forEach((opt, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vc-choice";
    btn.dataset.choiceIdx = String(idx);
    btn.dataset.itemId = opt.id;

    const num = document.createElement("span");
    num.className = "vc-choice__num";
    num.textContent = String(idx + 1);

    const text = document.createElement("span");
    text.className = "vc-choice__text";
    text.textContent = showEnglishChoices ? opt.term : opt.meaning;

    btn.append(num, text);

    // Every English option gets a crisp inline speaker button to listen without submitting
    if (showEnglishChoices) {
      const audioBtn = document.createElement("span");
      audioBtn.role = "button";
      audioBtn.tabIndex = 0;
      audioBtn.className = "vc-choice__audio";
      audioBtn.title = `Nghe phát âm "${opt.term}"`;
      audioBtn.setAttribute("aria-label", `Nghe phát âm ${opt.term}`);
      audioBtn.innerHTML = SPEAKER_ICON_SVG;
      const playOpt = (e) => {
        e.preventDefault();
        e.stopPropagation();
        bridge?.speakText(opt.term);
      };
      audioBtn.addEventListener("click", playOpt);
      audioBtn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") playOpt(e);
      });
      btn.appendChild(audioBtn);
    }

    btn.addEventListener("click", () => handleMcqAnswer(idx));
    frag.appendChild(btn);
  });

  vel.choicesGrid.appendChild(frag);
}

function recordAnswerOutcome(isCorrect) {
  const card = vState.currentCard;
  if (!card) return;

  vState.isAnswered = true;
  vState.totalAttempts++;
  if (isCorrect) vState.correctAttempts++;

  // Remove current card from front of queue
  if (vState.queueIds[0] === card.id) {
    vState.queueIds.shift();
  } else {
    vState.queueIds = vState.queueIds.filter((id) => id !== card.id);
  }

  if (isCorrect) {
    vState.masteredIds.add(card.id);
  } else {
    vState.missedIds.add(card.id);
    // Re-queue 2-3 cards later so user practices & masters missed term
    const insertAt = Math.min(vState.queueIds.length, 2 + Math.floor(Math.random() * 2));
    vState.queueIds.splice(insertAt, 0, card.id);
  }

  updateSegmentedProgress();
  saveCurrentDeckProgress();

  // Auto-pronounce the English word/phrase on answer so learner hears correct pronunciation
  if (vState.autoRead) {
    bridge?.speakText(card.term);
  }

  if (vel.feedback && vel.feedbackText) {
    vel.feedback.hidden = false;
    vel.feedback.className = isCorrect ? "vc-feedback is-ok" : "vc-feedback is-err";
    vel.feedbackText.textContent = isCorrect
      ? `Chính xác! ${card.term} — ${card.meaning}`
      : `Chưa đúng — Đáp án đúng: ${card.term} (${card.meaning})`;
  }

  if (isCorrect) {
    autoNextTimer = setTimeout(() => {
      renderNextCardOrDone(true);
    }, 1050);
  }
}

function handleMcqAnswer(choiceIdx) {
  if (vState.isAnswered || !vState.currentCard) return;
  const chosen = vState.currentChoices[choiceIdx];
  if (!chosen) return;

  const isCorrect = chosen.id === vState.currentCard.id;
  const buttons = vel.choicesGrid.querySelectorAll(".vc-choice");

  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    const opt = vState.currentChoices[idx];
    const numEl = btn.querySelector(".vc-choice__num");
    if (opt.id === vState.currentCard.id) {
      btn.classList.add("is-correct");
      if (numEl) numEl.textContent = "✓";
    } else if (idx === choiceIdx && !isCorrect) {
      btn.classList.add("is-wrong");
      if (numEl) numEl.textContent = "×";
    } else {
      btn.classList.add("is-dimmed");
    }
  });

  recordAnswerOutcome(isCorrect);
}

function normalizeAnswerText(str) {
  return String(str || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function renderTypeHintPreview() {
  if (!vel.typeHintPreview || !vState.currentCard) return;
  const target = vState.currentCard.term;
  let shownLetters = 0;
  let preview = "";
  for (let i = 0; i < target.length; i++) {
    const ch = target[i];
    if (/\s/.test(ch)) {
      preview += "   ";
    } else if (!/[a-zA-Z0-9]/.test(ch)) {
      preview += ch;
    } else if (shownLetters < vState.typeHintCount) {
      preview += ch;
      shownLetters++;
    } else {
      preview += "_";
    }
  }
  vel.typeHintPreview.textContent = `Gợi ý từng chữ: ${preview}`;
  vel.typeHintPreview.hidden = false;
}

function triggerTypeSingleCharHint() {
  if (vState.isAnswered || !vState.currentCard) return;
  const letterCount = (vState.currentCard.term.match(/[a-zA-Z0-9]/g) || []).length;
  if (vState.typeHintCount < Math.max(1, letterCount - 1)) {
    vState.typeHintCount++;
    renderTypeHintPreview();
  } else {
    bridge?.showToast("Đã mở tối đa gợi ý từng chữ — hãy tự gõ nốt để nhớ từ!");
  }
  vel.typeInput?.focus();
}

function handleTypeSubmit() {
  if (vState.isAnswered) {
    renderNextCardOrDone(true);
    return;
  }
  if (!vState.currentCard || !vel.typeInput) return;
  const typed = normalizeAnswerText(vel.typeInput.value);
  if (!typed) {
    vel.typeInput.focus();
    return;
  }

  const expected = normalizeAnswerText(vState.currentCard.term);
  const isCorrect = typed === expected;

  vel.typeInput.disabled = true;
  if (vel.btnTypeHint) vel.btnTypeHint.disabled = true;
  if (vel.btnTypeSubmit) vel.btnTypeSubmit.disabled = true;

  recordAnswerOutcome(isCorrect);
}

/* ---------------- Saved Decks UI & Import Drawer ---------------- */
function disarmClearAllDecks() {
  clearAllDecksArmed = false;
  clearTimeout(clearAllDecksTimer);
  if (vel.btnClearAllDecks) {
    vel.btnClearAllDecks.classList.remove("is-armed");
    vel.btnClearAllDecks.textContent = "Xóa tất cả";
  }
}

function cancelEditDeck() {
  vState.editingDeckId = null;
  if (vel.btnCancelEdit) vel.btnCancelEdit.hidden = true;
  if (vel.btnSaveDeck) vel.btnSaveDeck.textContent = "Nhập và bắt đầu học";
}

function clearImportForm() {
  cancelEditDeck();
  vState.swapCols = false;
  if (vel.btnSwapCols) vel.btnSwapCols.classList.remove("vc-ctrl-on");
  if (vel.inputDeckTitle) vel.inputDeckTitle.value = "";
  if (vel.importTextarea) vel.importTextarea.value = "";
  renderImportPreview();
}

function openImportDrawer(focusTextarea = false) {
  disarmClearAllDecks();
  renderSavedDecksList();
  renderImportPreview();
  if (vel.importDrawer) vel.importDrawer.hidden = false;
  if (focusTextarea && vel.importTextarea) {
    vel.importTextarea.focus();
  }
}

function closeImportDrawer() {
  disarmClearAllDecks();
  cancelEditDeck();
  if (vel.importDrawer) vel.importDrawer.hidden = true;
}

function deleteDeck(deck) {
  disarmClearAllDecks();
  clearDeckProgress(deck.id);
  vState.decks = vState.decks.filter((d) => d.id !== deck.id);
  saveDecksToStorage();

  if (vState.editingDeckId === deck.id) clearImportForm();

  if (vState.currentDeckId === deck.id) {
    if (vState.decks.length > 0) {
      loadDeck(vState.decks[0], true);
    } else {
      loadDeck(null, false);
      openImportDrawer(true);
    }
  } else {
    renderSavedDecksList();
  }
  bridge?.showToast(`Đã xóa bộ "${deck.title}".`);
}

function renderSavedDecksList() {
  if (!vel.savedDecksList) return;
  vel.savedDecksList.replaceChildren();

  if (vel.btnClearAllDecks) {
    vel.btnClearAllDecks.hidden = vState.decks.length < 2;
  }

  if (!vState.decks.length) {
    const empty = document.createElement("div");
    empty.className = "st-saved-empty";
    empty.textContent = "Chưa có bộ từ vựng nào. Dán danh sách từ và nghĩa bên dưới để tạo bộ đầu tiên.";
    vel.savedDecksList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  vState.decks.forEach((deck) => {
    const wrap = document.createElement("div");
    wrap.className =
      deck.id === vState.currentDeckId ? "st-saved-item is-current" : "st-saved-item";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "st-saved-item__load";
    loadBtn.textContent = `${deck.title} (${deck.items.length} từ)`;
    loadBtn.addEventListener("click", () => {
      loadDeck(deck, true);
      closeImportDrawer();
    });
    wrap.appendChild(loadBtn);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "st-saved-item__edit";
    editBtn.textContent = "Sửa";
    editBtn.title = "Sửa hoặc thêm từ vào bộ này";
    editBtn.addEventListener("click", () => {
      vState.editingDeckId = deck.id;
      vState.swapCols = false;
      if (vel.btnSwapCols) vel.btnSwapCols.classList.remove("vc-ctrl-on");
      if (vel.inputDeckTitle) vel.inputDeckTitle.value = deck.title;
      // Set radio to Tab + Newline for clean round-trip editing
      const tabRadio = vel.importDrawer?.querySelector('input[name="vc-term-sep"][value="tab"]');
      const nlRadio = vel.importDrawer?.querySelector('input[name="vc-card-sep"][value="newline"]');
      if (tabRadio) tabRadio.checked = true;
      if (nlRadio) nlRadio.checked = true;
      if (vel.importTextarea) {
        vel.importTextarea.value = deck.items.map((it) => `${it.term}\t${it.meaning}`).join("\n");
      }
      if (vel.btnCancelEdit) vel.btnCancelEdit.hidden = false;
      if (vel.btnSaveDeck) vel.btnSaveDeck.textContent = "Cập nhật và học bộ này";
      renderImportPreview();
      vel.importTextarea?.focus();
    });
    wrap.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "st-saved-item__del";
    delBtn.setAttribute("aria-label", `Xóa bộ ${deck.title}`);
    delBtn.title = "Xóa bộ từ này";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => deleteDeck(deck));
    wrap.appendChild(delBtn);

    frag.appendChild(wrap);
  });

  vel.savedDecksList.appendChild(frag);
}

/* ---------------- Sync Mode & Shared Audio Controls ---------------- */
function setSegActive(group, activeBtn) {
  group.forEach((btn) => {
    if (!btn) return;
    const on = btn === activeBtn;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-pressed", String(on));
  });
}

function syncVocabModeButtons() {
  setSegActive(
    [vel.btnDirMeaning, vel.btnDirTerm],
    vState.studyDir === "term-to-meaning" ? vel.btnDirTerm : vel.btnDirMeaning
  );
  setSegActive(
    [vel.btnModeMcq, vel.btnModeType],
    vState.studyMode === "type" ? vel.btnModeType : vel.btnModeMcq
  );
  if (vel.btnAutoRead) {
    vel.btnAutoRead.classList.toggle("vc-ctrl-on", vState.autoRead);
    vel.btnAutoRead.setAttribute("aria-pressed", String(vState.autoRead));
    vel.btnAutoRead.textContent = vState.autoRead ? "Tự đọc: Bật" : "Tự đọc: Tắt";
  }
}

function syncSharedAudioUI(audioState) {
  if (!audioState) return;
  if (vel.voiceLabel && audioState.voiceBadge) {
    vel.voiceLabel.textContent = audioState.voiceBadge;
  }
  if (vel.selectRate && audioState.rate !== undefined) {
    const valStr = String(audioState.rate);
    if (vel.selectRate.value !== valStr) {
      vel.selectRate.value = valStr;
    }
  }
}

/* ---------------- Event Listeners ---------------- */
function setupVocabListeners() {
  vel.btnDirMeaning?.addEventListener("click", () => {
    vState.studyDir = "meaning-to-term";
    syncVocabModeButtons();
    saveCurrentDeckProgress();
    renderNextCardOrDone(false);
  });

  vel.btnDirTerm?.addEventListener("click", () => {
    vState.studyDir = "term-to-meaning";
    syncVocabModeButtons();
    saveCurrentDeckProgress();
    renderNextCardOrDone(false);
  });

  vel.btnModeMcq?.addEventListener("click", () => {
    vState.studyMode = "mcq";
    syncVocabModeButtons();
    saveCurrentDeckProgress();
    renderNextCardOrDone(false);
  });

  vel.btnModeType?.addEventListener("click", () => {
    vState.studyMode = "type";
    syncVocabModeButtons();
    saveCurrentDeckProgress();
    renderNextCardOrDone(false);
  });

  vel.btnAutoRead?.addEventListener("click", () => {
    vState.autoRead = !vState.autoRead;
    try {
      localStorage.setItem(STORAGE_VOCAB_AUTOREAD_KEY, vState.autoRead ? "1" : "0");
    } catch {}
    syncVocabModeButtons();
  });

  vel.btnVoice?.addEventListener("click", () => {
    bridge?.toggleAudioPopover(vel.btnVoice);
  });

  vel.selectRate?.addEventListener("change", () => {
    bridge?.setSpeechRate(parseFloat(vel.selectRate.value));
  });

  vel.btnOpenImport?.addEventListener("click", () => openImportDrawer(false));
  vel.btnEmptyImport?.addEventListener("click", () => openImportDrawer(true));
  vel.btnDoneImport?.addEventListener("click", () => openImportDrawer(false));
  vel.btnCloseImport?.addEventListener("click", closeImportDrawer);

  vel.btnShuffle?.addEventListener("click", () => {
    if (!vState.queueIds.length) return;
    vState.queueIds = shuffleArray(vState.queueIds);
    saveCurrentDeckProgress();
    renderNextCardOrDone(true);
    bridge?.showToast("Đã trộn ngẫu nhiên các thẻ chưa thuộc.");
  });

  vel.btnRestart?.addEventListener("click", () => {
    resetCurrentDeckSession(false);
    bridge?.showToast("Đã đặt lại lượt học từ đầu.");
  });

  vel.btnDoneRestart?.addEventListener("click", () => resetCurrentDeckSession(false));
  vel.btnPracticeMissed?.addEventListener("click", () => resetCurrentDeckSession(true));

  vel.btnSpeakPrompt?.addEventListener("click", () => {
    if (vState.currentCard) bridge?.speakText(vState.currentCard.term);
  });

  vel.btnFeedbackSpeak?.addEventListener("click", () => {
    if (vState.currentCard) bridge?.speakText(vState.currentCard.term);
  });

  vel.btnNextCard?.addEventListener("click", () => {
    renderNextCardOrDone(true);
  });

  vel.btnTypeHint?.addEventListener("click", triggerTypeSingleCharHint);
  vel.btnTypeSubmit?.addEventListener("click", handleTypeSubmit);
  vel.typeInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleTypeSubmit();
    } else if (e.key === "Tab") {
      e.preventDefault();
      triggerTypeSingleCharHint();
    } else if (e.code === "KeyS" && (e.ctrlKey || e.altKey)) {
      e.preventDefault();
      if (vState.currentCard) bridge?.speakText(vState.currentCard.term);
    }
  });

  // Bulk Import listeners
  vel.importTextarea?.addEventListener("input", renderImportPreview);
  vel.importTextarea?.addEventListener("keydown", (e) => {
    // Allow Tab key to insert a literal tab inside import textarea
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = vel.importTextarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      ta.value = ta.value.slice(0, start) + "\t" + ta.value.slice(end);
      ta.selectionStart = ta.selectionEnd = start + 1;
      renderImportPreview();
    }
  });

  vel.importDrawer?.querySelectorAll('input[name="vc-term-sep"], input[name="vc-card-sep"]').forEach((r) => {
    r.addEventListener("change", renderImportPreview);
  });

  vel.customTermSep?.addEventListener("input", () => {
    const customRadio = vel.importDrawer?.querySelector('input[name="vc-term-sep"][value="custom"]');
    if (customRadio) customRadio.checked = true;
    renderImportPreview();
  });

  vel.customCardSep?.addEventListener("input", () => {
    const customRadio = vel.importDrawer?.querySelector('input[name="vc-card-sep"][value="custom"]');
    if (customRadio) customRadio.checked = true;
    renderImportPreview();
  });

  vel.btnSwapCols?.addEventListener("click", () => {
    vState.swapCols = !vState.swapCols;
    vel.btnSwapCols.classList.toggle("vc-ctrl-on", vState.swapCols);
    renderImportPreview();
  });

  vel.btnUploadFile?.addEventListener("click", () => vel.fileInput?.click());
  vel.fileInput?.addEventListener("change", () => {
    const file = vel.fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      if (vel.importTextarea) vel.importTextarea.value = text;
      if (vel.inputDeckTitle && !vel.inputDeckTitle.value.trim()) {
        vel.inputDeckTitle.value = file.name.replace(/\.[^.]+$/, "");
      }
      if (/\.csv$/i.test(file.name) && !text.includes("\t")) {
        const commaRadio = vel.importDrawer?.querySelector('input[name="vc-term-sep"][value="comma"]');
        if (commaRadio) commaRadio.checked = true;
      }
      renderImportPreview();
      bridge?.showToast(`Đã nạp tệp "${file.name}".`);
    };
    reader.readAsText(file, "utf-8");
    vel.fileInput.value = "";
  });

  vel.btnClearImport?.addEventListener("click", () => {
    clearImportForm();
    vel.importTextarea?.focus();
  });

  vel.btnCancelEdit?.addEventListener("click", clearImportForm);

  vel.btnClearAllDecks?.addEventListener("click", () => {
    if (!clearAllDecksArmed) {
      clearAllDecksArmed = true;
      vel.btnClearAllDecks.classList.add("is-armed");
      vel.btnClearAllDecks.textContent = "Nhấn lại để xóa hết";
      clearTimeout(clearAllDecksTimer);
      clearAllDecksTimer = setTimeout(disarmClearAllDecks, 3500);
      return;
    }
    disarmClearAllDecks();
    vState.decks.forEach((d) => clearDeckProgress(d.id));
    vState.decks = [];
    saveDecksToStorage();
    clearImportForm();
    loadDeck(null, false);
    bridge?.showToast("Đã xóa toàn bộ bộ từ vựng.");
    vel.importTextarea?.focus();
  });

  vel.btnSaveDeck?.addEventListener("click", () => {
    const { items } = parseImportText(vel.importTextarea?.value || "");
    if (!items.length) {
      vel.importTextarea?.focus();
      bridge?.showToast("Hãy dán ít nhất 1 cặp Từ và Nghĩa hợp lệ trước khi nhập.");
      return;
    }

    const customTitle = vel.inputDeckTitle?.value.trim();
    const autoTitle =
      items.length === 1
        ? items[0].term
        : `${items[0].term} & ${items.length - 1} từ khác`;
    const title = customTitle || autoTitle;

    let targetDeck = null;
    const wasEditing = Boolean(vState.editingDeckId);
    if (vState.editingDeckId) {
      const existing = vState.decks.find((d) => d.id === vState.editingDeckId);
      if (existing) {
        existing.title = title;
        existing.items = items;
        targetDeck = existing;
        clearDeckProgress(existing.id);
      }
    }

    if (!targetDeck) {
      targetDeck = {
        id: "vdeck-" + Date.now(),
        title,
        items,
      };
      vState.decks.unshift(targetDeck);
    }

    saveDecksToStorage();
    clearImportForm();
    closeImportDrawer();
    loadDeck(targetDeck, false);
    bridge?.showToast(
      wasEditing
        ? `Đã cập nhật "${targetDeck.title}" (${items.length} từ).`
        : `Đã nhập ${items.length} thẻ vào "${targetDeck.title}".`
    );
  });

  // Scoped keyboard shortcuts for Vocab Learn tab
  window.addEventListener("keydown", (e) => {
    if (bridge?.getActiveTab() !== "vocab") return;

    if (e.key === "Escape" && vel.importDrawer && !vel.importDrawer.hidden) {
      e.preventDefault();
      closeImportDrawer();
      return;
    }

    if (vel.importDrawer && !vel.importDrawer.hidden) return;
    if (bridge?.isAudioPopoverOpen()) return;

    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if (!vState.currentCard) return;

    if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      bridge?.speakText(vState.currentCard.term);
      return;
    }

    if (e.code === "KeyS" && (e.ctrlKey || e.altKey)) {
      e.preventDefault();
      bridge?.speakText(vState.currentCard.term);
      return;
    }

    if (vState.isAnswered && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      renderNextCardOrDone(true);
      return;
    }

    if (!vState.isAnswered && vState.studyMode === "mcq" && ["1", "2", "3", "4"].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < vState.currentChoices.length) {
        e.preventDefault();
        handleMcqAnswer(idx);
      }
    }
  });
}

export function initVocabStudio(studioBridge) {
  bridge = studioBridge;
  cacheVocabElements();
  if (!vel.panel) return;

  loadDecksFromStorage();
  setupVocabListeners();
  syncVocabModeButtons();

  bridge.onAudioSettingsChange(syncSharedAudioUI);

  if (vState.decks.length > 0) {
    let lastId = null;
    try {
      lastId = localStorage.getItem(STORAGE_LAST_DECK_KEY);
    } catch {}
    const initial = vState.decks.find((d) => d.id === lastId) || vState.decks[0];
    loadDeck(initial, true);
  } else {
    loadDeck(null, false);
    openImportDrawer(false);
  }

  return {
    onTabActivated() {
      if (!vState.decks.length) {
        openImportDrawer(false);
      } else if (vState.studyMode === "type" && !vState.isAnswered && vel.importDrawer?.hidden) {
        vel.typeInput?.focus({ preventScroll: true });
      }
    },
    openImport: () => openImportDrawer(true),
    reloadFromStorage() {
      vState.autoRead = true;
      loadDecksFromStorage();
      syncVocabModeButtons();
      if (vState.decks.length > 0) {
        const keep =
          vState.decks.find((d) => d.id === vState.currentDeckId) || vState.decks[0];
        loadDeck(keep, true);
        closeImportDrawer();
      } else {
        loadDeck(null, false);
      }
    },
    getStats() {
      const totalWords = vState.decks.reduce((sum, d) => sum + (d.items?.length || 0), 0);
      return { deckCount: vState.decks.length, totalWords };
    },
  };
}
