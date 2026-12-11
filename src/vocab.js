/**
 * Vocaquill "Bộ từ riêng" Controller
 * - Retains all user-created vocabulary decks (localStorage backward-compatible)
 * - Embeds built-in "Summit 2 – ENT503" (952 items across 10 Units: Preview, Lesson 1–4, Review)
 * - Remembers selected Deck, Unit, and Section across all 6 modes and page reloads
 * - Implements all 6 Quizlet-style modes:
 *    Group 1 (Trò chơi nhiều người): Quizlet Live, Blast, Chơi nhóm Ghép thẻ
 *    Group 2 (Ôn tập trên lớp): Thẻ ghi nhớ, Học, Kiểm tra
 */

import {
  ENT503_DECK_ID,
  ENT503_DECK_TITLE,
  ENT503_EXPECTED_TOTAL,
  ENT503_UNITS,
  extractDocumentXmlFromDocxBuffer,
  parseEnt503DocumentXml,
} from "./data/summit-ent503.js";
import {
  createMultiplayerController,
  loadActiveRoomSession,
} from "./vocab-multiplayer.js";

const STORAGE_DECKS_KEY = "vocaquill_vocab_decks";
const STORAGE_LAST_DECK_KEY = "vocaquill_vocab_last_deck";
const STORAGE_VOCAB_PROGRESS_KEY = "vocaquill_vocab_progress";
const STORAGE_VOCAB_AUTOREAD_KEY = "vocaquill_vocab_auto_read";
const STORAGE_ENT503_SCOPE_KEY = "vocaquill_ent503_scope";
const STORAGE_ENT503_CUSTOM_KEY = "vocaquill_ent503_custom_units";

/* Crisp Blue Quizlet-Style Mode Icons */
const MODE_ICONS = {
  live: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <circle cx="9" cy="10" r="3.2" fill="currentColor"/>
    <circle cx="23" cy="10" r="3.2" fill="currentColor"/>
    <circle cx="16" cy="22" r="3.4" fill="currentColor"/>
    <path d="M11.6 11.8L14.5 19M20.4 11.8L17.5 19M12.2 10H19.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,
  blast: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M19.5 5.5c4.2-.4 6.9.6 7 0 .6 3.5-.5 7.4-3.7 10.6l-4.2 4.2-5.1-5.1 4.2-4.2c.6-.6 1.2-1.1 1.8-1.5z" fill="currentColor" opacity="0.18"/>
    <path d="M25.8 6.2c-3.9-.4-7.9 1.1-10.7 3.9l-3.6 3.6-3.7.8 2.5 2.5-.9 3.6 3.6-.9 2.5 2.5.8-3.7 3.6-3.6c2.8-2.8 4.3-6.8 3.9-10.7z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="19.5" cy="12.5" r="1.8" fill="currentColor"/>
    <path d="M6.2 25.8l3.5-3.5M5 21.5l2.2-.6M10.5 27l.6-2.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`,
  match: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect x="5" y="6" width="9.5" height="8.5" rx="2.2" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="2.1"/>
    <rect x="17.5" y="6" width="9.5" height="8.5" rx="2.2" stroke="currentColor" stroke-width="2.1"/>
    <rect x="5" y="17.5" width="9.5" height="8.5" rx="2.2" stroke="currentColor" stroke-width="2.1"/>
    <rect x="17.5" y="17.5" width="9.5" height="8.5" rx="2.2" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="2.1"/>
  </svg>`,
  flashcards: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect x="8.5" y="5.5" width="17" height="19" rx="2.8" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="2"/>
    <rect x="5.5" y="8.5" width="17" height="18.5" rx="2.8" fill="#ffffff" stroke="currentColor" stroke-width="2.2"/>
    <path d="M9.5 15h9M9.5 19.5h6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`,
  learn: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M16 5.5a10.5 10.5 0 1 1-8.8 4.8" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="3.5 3.2"/>
    <path d="M16 5.5A10.5 10.5 0 0 1 26.5 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M12.2 16.3l2.6 2.6 5.4-5.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  test: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect x="7" y="5" width="18" height="22" rx="3" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="2.2"/>
    <path d="M11 11.5h10M11 16h10M11 20.5h6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="21.2" cy="20.5" r="1.6" fill="currentColor"/>
  </svg>`,
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeAnswerText(str) {
  return String(str || "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const VI_DIACRITIC_RE =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

const VI_ASCII_STARTERS = new Set([
  "xin", "theo", "khong", "nguoi", "cong", "viec", "thoi", "quen", "tien", "tieu",
  "hoc", "ngay", "nha", "nhieu", "rat", "nhung", "cac", "cai", "su", "trong", "ngoai",
  "tren", "duoi", "truoc", "sau", "khi", "neu", "tuy", "cho", "cua", "voi", "nhu",
  "thay", "khien", "giup", "tao", "tang", "giam", "giu", "mang", "dua", "gui", "nhan",
  "mua", "tra", "doc", "viet", "nghe", "noi", "xem", "tim", "biet", "hieu", "nghi",
  "chon", "dong", "chay", "dung", "ngoi", "uong", "ngu", "choi", "thich", "yeu",
  "ghet", "muon", "phai", "nen", "dang", "chua", "hoan", "thanh", "phat", "trien",
  "giai", "quyet", "thien", "kiem", "soat", "tiet", "giao", "duc", "kinh", "truong",
  "hoi", "suc", "khoe", "hoa", "gia", "dinh", "cuoc", "song", "thong", "quan",
  "thuong", "xuyen", "luon", "doi", "luoi", "bieng", "thu", "gian", "thoai", "mai",
  "nhanh", "cham", "khac", "giong", "chung", "rieng", "chinh", "phu", "moi", "tot",
  "xau", "vui", "buon", "kho", "cao", "thap", "dai", "ngan", "gan", "sai", "hay",
  "hoac", "va", "la", "co", "di", "lam", "len", "xuong", "vao", "qua", "lai", "tai",
  "boi", "tu", "den", "ve", "mot", "hai", "bon", "bay", "tam", "chin", "muoi", "chao",
]);

export function initVocabStudio(studioBridge) {
  const bridge = studioBridge;
  const panel = document.getElementById("panel-vocab");
  const root = document.getElementById("qz-vocab-root");
  if (!panel || !root) return null;

  const drawerEls = {
    drawer: document.getElementById("vc-import-drawer"),
    btnClose: document.getElementById("vc-btn-close-import"),
    entStatus: document.getElementById("vc-ent503-import-status"),
    docxInput: document.getElementById("vc-docx-input"),
    btnUploadDocx: document.getElementById("vc-btn-upload-docx"),
    btnResetEnt503: document.getElementById("vc-btn-reset-ent503"),
    savedList: document.getElementById("vc-saved-decks-list"),
    btnClearAll: document.getElementById("vc-btn-clear-all-decks"),
    fileInput: document.getElementById("vc-file-input"),
    btnUploadFile: document.getElementById("vc-btn-upload-file"),
    btnSwapCols: document.getElementById("vc-btn-swap-cols"),
    inputTitle: document.getElementById("vc-input-deck-title"),
    textarea: document.getElementById("vc-import-textarea"),
    customTermSep: document.getElementById("vc-custom-term-sep"),
    customCardSep: document.getElementById("vc-custom-card-sep"),
    previewCount: document.getElementById("vc-preview-count"),
    previewList: document.getElementById("vc-preview-list"),
    btnCancelEdit: document.getElementById("vc-btn-cancel-edit"),
    btnClearImport: document.getElementById("vc-btn-clear-import"),
    btnSaveDeck: document.getElementById("vc-btn-save-deck"),
  };

  const state = {
    personalDecks: [],
    ent503Units: ENT503_UNITS,
    isCustomEnt503: false,
    activeDeckId: ENT503_DECK_ID,
    unitId: "u01",
    sectionId: "ALL", // "ALL" = Ôn cả Unit, or section.id e.g. "u01-preview"
    activeMode: "hub", // "hub" | "flashcards" | "learn" | "test" | "live" | "blast" | "match"
    searchQuery: "",
    autoRead: true,
    voiceBadge: "US",
    speechRate: 1,

    // Bulk import drawer state
    editingDeckId: null,
    swapCols: false,
    clearAllArmed: false,
    clearAllTimer: null,

    // Mode 4: Flashcards state
    fc: {
      cards: [],
      index: 0,
      flipped: false,
      shuffled: false,
    },

    // Mode 5: Learn (Học) state
    learn: {
      style: "mixed", // "mixed" | "mcq" | "type"
      queue: [], // Array<{ item, task: "mcq" | "type" }>
      masteredIds: new Set(),
      missedIds: new Set(),
      totalCount: 0,
      attempts: 0,
      correctAttempts: 0,
      current: null,
      choices: [],
      answered: false,
      lastCorrect: false,
      hintChars: 0,
    },

    // Mode 6: Test (Kiểm tra) state
    test: {
      questionCount: 10,
      format: "auto", // "auto" | "mcq" | "written"
      forcedWritten: false,
      questions: [],
      submitted: false,
    },
  };

  const mpController = createMultiplayerController({
    container: root,
    bridge,
    onExit: () => {
      state.activeMode = "hub";
      render();
    },
  });

  /* ---------------- Storage Load / Save ---------------- */
  function loadFromStorage() {
    // 1. Personal decks
    try {
      const rawDecks = localStorage.getItem(STORAGE_DECKS_KEY);
      if (rawDecks) {
        const parsed = JSON.parse(rawDecks);
        if (Array.isArray(parsed)) {
          state.personalDecks = parsed.filter(
            (d) =>
              d &&
              typeof d.id === "string" &&
              d.id !== ENT503_DECK_ID &&
              Array.isArray(d.items) &&
              d.items.length > 0
          );
        }
      }
    } catch {
      state.personalDecks = [];
    }

    // 2. Custom re-imported ENT503 units (if user uploaded .docx)
    try {
      const rawCustom = localStorage.getItem(STORAGE_ENT503_CUSTOM_KEY);
      if (rawCustom) {
        const parsedUnits = JSON.parse(rawCustom);
        if (Array.isArray(parsedUnits) && parsedUnits.length > 0) {
          state.ent503Units = parsedUnits;
          state.isCustomEnt503 = true;
        } else {
          state.ent503Units = ENT503_UNITS;
          state.isCustomEnt503 = false;
        }
      } else {
        state.ent503Units = ENT503_UNITS;
        state.isCustomEnt503 = false;
      }
    } catch {
      state.ent503Units = ENT503_UNITS;
      state.isCustomEnt503 = false;
    }

    // 3. Remembered ENT503 Unit & Section
    try {
      const rawScope = localStorage.getItem(STORAGE_ENT503_SCOPE_KEY);
      if (rawScope) {
        const parsedScope = JSON.parse(rawScope);
        if (parsedScope && typeof parsedScope === "object") {
          const validUnit = state.ent503Units.find((u) => u.id === parsedScope.unitId);
          if (validUnit) {
            state.unitId = validUnit.id;
            const validSec =
              parsedScope.sectionId === "ALL" ||
              validUnit.sections.some((s) => s.id === parsedScope.sectionId);
            state.sectionId = validSec ? parsedScope.sectionId : "ALL";
          }
        }
      }
    } catch {}

    // 4. Last selected deck
    try {
      const lastDeck = localStorage.getItem(STORAGE_LAST_DECK_KEY);
      if (lastDeck === ENT503_DECK_ID) {
        state.activeDeckId = ENT503_DECK_ID;
      } else if (lastDeck && state.personalDecks.some((d) => d.id === lastDeck)) {
        state.activeDeckId = lastDeck;
      } else {
        state.activeDeckId = ENT503_DECK_ID;
      }
    } catch {
      state.activeDeckId = ENT503_DECK_ID;
    }

    // 5. Auto-read preference
    try {
      const ar = localStorage.getItem(STORAGE_VOCAB_AUTOREAD_KEY);
      state.autoRead = ar !== "0";
    } catch {}
  }

  function savePersonalDecks() {
    try {
      localStorage.setItem(STORAGE_DECKS_KEY, JSON.stringify(state.personalDecks));
    } catch {}
  }

  function saveScopeSelection() {
    try {
      localStorage.setItem(STORAGE_LAST_DECK_KEY, state.activeDeckId);
      localStorage.setItem(
        STORAGE_ENT503_SCOPE_KEY,
        JSON.stringify({ unitId: state.unitId, sectionId: state.sectionId })
      );
    } catch {}
  }

  function getEnt503TotalCount() {
    return state.ent503Units.reduce(
      (sum, u) => sum + u.sections.reduce((sAcc, s) => sAcc + (s.items?.length || 0), 0),
      0
    );
  }

  /* ---------------- Active Scope Resolution ---------------- */
  function getActiveScope() {
    if (state.activeDeckId === ENT503_DECK_ID) {
      const unit =
        state.ent503Units.find((u) => u.id === state.unitId) || state.ent503Units[0];
      if (!unit) {
        return {
          isEnt503: true,
          deckTitle: ENT503_DECK_TITLE,
          scopeTitle: ENT503_DECK_TITLE,
          unit: null,
          section: null,
          items: [],
        };
      }
      if (state.sectionId === "ALL") {
        const allUnitItems = unit.sections.flatMap((s) =>
          (s.items || []).map((it) => ({
            ...it,
            sectionLabel: s.label,
          }))
        );
        return {
          isEnt503: true,
          deckTitle: ENT503_DECK_TITLE,
          scopeTitle: `Unit ${unit.number} – ${unit.title} · Ôn cả Unit`,
          unit,
          section: null,
          items: allUnitItems,
        };
      }
      const sec =
        unit.sections.find((s) => s.id === state.sectionId) || unit.sections[0];
      const secItems = (sec?.items || []).map((it) => ({
        ...it,
        sectionLabel: sec.label,
      }));
      return {
        isEnt503: true,
        deckTitle: ENT503_DECK_TITLE,
        scopeTitle: `Unit ${unit.number} – ${unit.title} · ${sec ? sec.label : "Ôn cả Unit"}`,
        unit,
        section: sec || null,
        items: secItems,
      };
    }

    const pDeck = state.personalDecks.find((d) => d.id === state.activeDeckId);
    if (!pDeck) {
      state.activeDeckId = ENT503_DECK_ID;
      return getActiveScope();
    }
    return {
      isEnt503: false,
      deckTitle: pDeck.title,
      scopeTitle: pDeck.title,
      unit: null,
      section: null,
      items: pDeck.items.map((it, idx) => ({
        id: it.id || `${pDeck.id}-${idx}`,
        term: it.term,
        pos: it.pos || "",
        meaning: it.meaning,
        example: it.example || "",
      })),
    };
  }

  /* ---------------- Main Hub Renderer (Deck Bar + Scope + 6 Quizlet Modes + Term List) ---------------- */
  function renderHub() {
    const scope = getActiveScope();
    const entTotal = getEnt503TotalCount();
    const qLower = state.searchQuery.trim().toLowerCase();
    const filteredItems = qLower
      ? scope.items.filter(
          (it) =>
            it.term.toLowerCase().includes(qLower) ||
            it.meaning.toLowerCase().includes(qLower) ||
            (it.pos && it.pos.toLowerCase().includes(qLower))
        )
      : scope.items;

    root.innerHTML = `
      <!-- Top Deck Switcher Bar -->
      <div class="qz-topbar">
        <div class="qz-deck-pills" role="group" aria-label="Chọn bộ từ vựng">
          <button type="button" class="qz-deck-pill ${state.activeDeckId === ENT503_DECK_ID ? "is-active" : ""}" data-select-deck="${ENT503_DECK_ID}">
            <span>${escapeHtml(ENT503_DECK_TITLE)}</span>
            <span class="qz-deck-pill__count">${entTotal}</span>
          </button>
          ${state.personalDecks
            .map(
              (d) => `
            <button type="button" class="qz-deck-pill ${state.activeDeckId === d.id ? "is-active" : ""}" data-select-deck="${escapeHtml(d.id)}">
              <span>${escapeHtml(d.title)}</span>
              <span class="qz-deck-pill__count">${d.items.length}</span>
            </button>
          `
            )
            .join("")}
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <button type="button" class="qz-btn" id="qz-btn-audio-pop" data-open-audio-pop>
            🔊 Giọng ${escapeHtml(state.voiceBadge)} · ${state.speechRate}x
          </button>
          <button type="button" class="qz-btn qz-btn--primary" id="qz-btn-manage-decks">
            + Tạo / Quản lý bộ từ
          </button>
        </div>
      </div>

      <div class="qz-container">
        <!-- Active Scope & ENT503 Unit / Section Picker -->
        <div class="qz-scope-box">
          <div class="qz-scope-head">
            <div class="qz-scope-title-wrap">
              <span class="qz-scope-kicker">${scope.isEnt503 ? "Đang học theo giáo trình Summit 2 – ENT503" : "Bộ từ cá nhân của bạn"}</span>
              <h2 class="qz-scope-current" id="qz-active-scope-heading">${escapeHtml(scope.scopeTitle)}</h2>
            </div>
            <span class="qz-scope-badge" id="qz-active-scope-count">${scope.items.length} mục từ</span>
          </div>

          ${
            scope.isEnt503 && scope.unit
              ? `
            <div class="qz-unit-row">
              <label class="qz-unit-label" for="qz-unit-select">Chọn Unit:</label>
              <select id="qz-unit-select" class="qz-unit-select" aria-label="Chọn Unit Summit 2 ENT503">
                ${state.ent503Units
                  .map(
                    (u) => `
                  <option value="${escapeHtml(u.id)}" ${u.id === scope.unit.id ? "selected" : ""}>
                    ${escapeHtml(u.displayTitle)}${u.titleVi ? ` — ${escapeHtml(u.titleVi)}` : ""} (${u.sections.reduce((acc, s) => acc + s.items.length, 0)} mục)
                  </option>
                `
                  )
                  .join("")}
              </select>
            </div>

            <div class="qz-section-chips" role="group" aria-label="Chọn phần học trong Unit">
              <button type="button" class="qz-sec-chip ${state.sectionId === "ALL" ? "is-active" : ""}" data-select-sec="ALL">
                <span>Ôn cả Unit</span>
                <span class="qz-sec-chip__cnt">${scope.unit.sections.reduce((acc, s) => acc + s.items.length, 0)}</span>
              </button>
              ${scope.unit.sections
                .map(
                  (sec) => `
                <button type="button" class="qz-sec-chip ${state.sectionId === sec.id ? "is-active" : ""}" data-select-sec="${escapeHtml(sec.id)}">
                  <span>${escapeHtml(sec.label)}</span>
                  <span class="qz-sec-chip__cnt">${sec.items.length}</span>
                </button>
              `
                )
                .join("")}
            </div>
          `
              : `
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13.5px;color:var(--qz-muted);">
              <span>Cả 6 chế độ học và trò chơi bên dưới đang lấy dữ liệu trực tiếp từ bộ từ <strong>${escapeHtml(scope.deckTitle)}</strong> (${scope.items.length} mục).</span>
              <button type="button" class="qz-btn" id="qz-btn-edit-personal">Sửa / xóa bộ từ này</button>
            </div>
          `
          }
        </div>

        <!-- Six Modes Grid (Modeled After Quizlet Reference Image) -->
        <div class="qz-modes-wrap">
          <!-- Group 1: Trò chơi nhiều người -->
          <section class="qz-mode-group" aria-labelledby="qz-group-multi">
            <div class="qz-mode-group__head">
              <h3 id="qz-group-multi" class="qz-mode-group__title">Trò chơi nhiều người</h3>
              <button type="button" class="qz-quick-join-btn" id="qz-btn-quick-join">
                Tham gia phòng bằng mã →
              </button>
            </div>
            <div class="qz-mode-grid">
              <button type="button" class="qz-mode-card" data-open-mode="live">
                <span class="qz-mode-card__icon">${MODE_ICONS.live}</span>
                <span class="qz-mode-card__label">Quizlet Live</span>
              </button>
              <button type="button" class="qz-mode-card" data-open-mode="blast">
                <span class="qz-mode-card__icon">${MODE_ICONS.blast}</span>
                <span class="qz-mode-card__label">Blast</span>
              </button>
              <button type="button" class="qz-mode-card" data-open-mode="match">
                <span class="qz-mode-card__icon">${MODE_ICONS.match}</span>
                <span class="qz-mode-card__label">Chơi nhóm Ghép thẻ</span>
              </button>
            </div>
          </section>

          <!-- Group 2: Ôn tập trên lớp -->
          <section class="qz-mode-group" aria-labelledby="qz-group-class">
            <div class="qz-mode-group__head">
              <h3 id="qz-group-class" class="qz-mode-group__title">Ôn tập trên lớp</h3>
            </div>
            <div class="qz-mode-grid">
              <button type="button" class="qz-mode-card" data-open-mode="flashcards">
                <span class="qz-mode-card__icon">${MODE_ICONS.flashcards}</span>
                <span class="qz-mode-card__label">Thẻ ghi nhớ</span>
              </button>
              <button type="button" class="qz-mode-card" data-open-mode="learn">
                <span class="qz-mode-card__icon">${MODE_ICONS.learn}</span>
                <span class="qz-mode-card__label">Học</span>
              </button>
              <button type="button" class="qz-mode-card" data-open-mode="test">
                <span class="qz-mode-card__icon">${MODE_ICONS.test}</span>
                <span class="qz-mode-card__label">Kiểm tra</span>
              </button>
            </div>
          </section>
        </div>

        <!-- Active Scope Vocabulary Entries Table -->
        <section class="qz-terms-section" aria-label="Danh sách mục từ trong phạm vi đang chọn">
          <div class="qz-terms-head">
            <h3 class="qz-terms-title">Thuật ngữ trong phạm vi này (${filteredItems.length}/${scope.items.length})</h3>
            <input type="search" id="qz-term-search" class="qz-search-input" value="${escapeHtml(state.searchQuery)}" placeholder="Tìm từ, từ loại hoặc nghĩa…">
          </div>

          <div class="qz-terms-list" id="qz-terms-list">
            ${filteredItems
              .map(
                (it) => `
              <div class="qz-term-row">
                <div>
                  <div class="qz-term-row__en">${escapeHtml(it.term)}</div>
                  ${it.pos ? `<span class="qz-term-row__pos">${escapeHtml(it.pos)}</span>` : ""}
                </div>
                <div class="qz-term-row__vi">${escapeHtml(it.meaning)}</div>
                <div class="qz-term-row__ex">${it.example ? escapeHtml(it.example) : ""}</div>
                <button type="button" class="qz-btn" data-speak-term="${escapeHtml(it.term)}" title="Nghe phát âm ${escapeHtml(it.term)}">🔊</button>
              </div>
            `
              )
              .join("")}
          </div>
        </section>
      </div>
    `;

    // Wire hub events
    root.querySelectorAll("[data-select-deck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.dataset.selectDeck;
        if (!nextId || nextId === state.activeDeckId) return;
        state.activeDeckId = nextId;
        state.searchQuery = "";
        saveScopeSelection();
        renderHub();
      });
    });

    root.querySelector("#qz-unit-select")?.addEventListener("change", (e) => {
      const nextUnitId = e.target.value;
      const found = state.ent503Units.find((u) => u.id === nextUnitId);
      if (!found) return;
      state.unitId = found.id;
      state.sectionId = "ALL";
      state.searchQuery = "";
      saveScopeSelection();
      renderHub();
    });

    root.querySelectorAll("[data-select-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const secId = btn.dataset.selectSec || "ALL";
        state.sectionId = secId;
        state.searchQuery = "";
        saveScopeSelection();
        renderHub();
      });
    });

    root.querySelector("#qz-btn-manage-decks")?.addEventListener("click", () => openImportDrawer(false));
    root.querySelector("#qz-btn-edit-personal")?.addEventListener("click", () => openImportDrawer(false));
    root.querySelector("#qz-btn-audio-pop")?.addEventListener("click", (e) => {
      bridge?.toggleAudioPopover(e.currentTarget);
    });

    root.querySelector("#qz-btn-quick-join")?.addEventListener("click", () => {
      openMode("live", true);
    });

    root.querySelectorAll("[data-open-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openMode(btn.dataset.openMode, false);
      });
    });

    const searchInput = root.querySelector("#qz-term-search");
    searchInput?.addEventListener("input", () => {
      state.searchQuery = searchInput.value;
      const pos = searchInput.selectionStart;
      renderHub();
      const nextInput = root.querySelector("#qz-term-search");
      if (nextInput) {
        nextInput.focus();
        try {
          nextInput.setSelectionRange(pos, pos);
        } catch {}
      }
    });

    root.querySelectorAll("[data-speak-term]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bridge?.speakText(btn.dataset.speakTerm);
      });
    });
  }

  /* ---------------- Mode Launcher ---------------- */
  function openMode(modeName, joinOnly = false) {
    bridge?.stopSpeech();
    const scope = getActiveScope();
    if (!joinOnly && !scope.items.length) {
      bridge?.showToast("Phạm vi đang chọn chưa có mục từ nào.");
      return;
    }

    state.activeMode = modeName;

    if (modeName === "flashcards") {
      initFlashcardsMode(scope);
      renderFlashcardsMode();
    } else if (modeName === "learn") {
      initLearnMode(scope);
      renderLearnMode();
    } else if (modeName === "test") {
      initTestMode(scope);
      renderTestMode();
    } else if (modeName === "live" || modeName === "blast" || modeName === "match") {
      mpController.openGame(
        modeName,
        () => {
          const cur = getActiveScope();
          return { scopeTitle: cur.scopeTitle, items: cur.items };
        },
        joinOnly
      );
    } else {
      state.activeMode = "hub";
      renderHub();
    }
  }

  /* ============================================================================
   * MODE 4: THẺ GHI NHỚ (FLASHCARDS)
   * Front: English term. Tap/Space flips to Back: POS, Vietnamese meaning, English example.
   * Controls: Previous, Next, Shuffle, and X / N position indicator.
   * ============================================================================ */
  function initFlashcardsMode(scope) {
    state.fc.cards = scope.items.slice();
    state.fc.index = 0;
    state.fc.flipped = false;
    state.fc.shuffled = false;
  }

  function renderFlashcardsMode() {
    const scope = getActiveScope();
    const cards = state.fc.cards;
    const total = cards.length;
    const idx = Math.min(Math.max(0, state.fc.index), Math.max(0, total - 1));
    state.fc.index = idx;
    const card = cards[idx];
    const pct = total > 0 ? Math.round(((idx + 1) / total) * 100) : 0;

    if (!card) {
      state.activeMode = "hub";
      renderHub();
      return;
    }

    root.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" id="qz-fc-back">← Quay lại bộ từ</button>
          <strong>Thẻ ghi nhớ</strong>
          <span class="qz-mode-header__scope">${escapeHtml(scope.scopeTitle)} (${total} mục từ)</span>
        </div>
        <button type="button" class="qz-btn" id="qz-fc-audio-pop" data-open-audio-pop>
          🔊 ${escapeHtml(state.voiceBadge)} · ${state.speechRate}x
        </button>
      </div>

      <div class="qz-container">
        <div class="qz-fc-stage">
          <div class="qz-fc-progress-track" aria-hidden="true">
            <div class="qz-fc-progress-fill" style="width:${pct}%;"></div>
          </div>

          <div
            id="qz-fc-card"
            class="qz-fc-card ${state.fc.flipped ? "is-flipped" : ""}"
            role="button"
            tabindex="0"
            aria-pressed="${state.fc.flipped}"
            aria-label="${state.fc.flipped ? "Mặt sau: từ loại, nghĩa và ví dụ. Nhấn để lật lại mặt trước." : "Mặt trước: từ tiếng Anh. Nhấn để lật xem nghĩa."}"
          >
            <div class="qz-fc-card__top">
              <span class="qz-fc-side-tag">
                ${state.fc.flipped ? "Mặt sau · Từ loại, Nghĩa tiếng Việt & Ví dụ" : "Mặt trước · Tiếng Anh"}
              </span>
              <button type="button" class="qz-btn" id="qz-fc-speak-term" title="Nghe phát âm ${escapeHtml(card.term)}">
                🔊 Nghe từ
              </button>
            </div>

            <div class="qz-fc-card__body">
              ${
                !state.fc.flipped
                  ? `
                <div class="qz-fc-term" lang="en">${escapeHtml(card.term)}</div>
              `
                  : `
                <div style="font:600 15px/1.3 var(--font-text);color:var(--qz-muted);" lang="en">${escapeHtml(card.term)}</div>
                ${card.pos ? `<span class="qz-fc-pos">${escapeHtml(card.pos)}</span>` : ""}
                <div class="qz-fc-meaning">${escapeHtml(card.meaning)}</div>
                ${
                  card.example
                    ? `
                  <div class="qz-fc-example" lang="en">
                    <div>“${escapeHtml(card.example)}”</div>
                    <button type="button" class="qz-btn" id="qz-fc-speak-ex" style="margin-top:8px;min-height:30px;font-size:12px;">
                      🔊 Nghe câu ví dụ
                    </button>
                  </div>
                `
                    : ""
                }
              `
              }
            </div>

            <div class="qz-fc-hint">
              Chạm vào thẻ hoặc nhấn Phím cách (Space) để lật thẻ · Phím ← / → chuyển thẻ
            </div>
          </div>

          <div class="qz-fc-controls">
            <button type="button" class="qz-btn ${state.fc.shuffled ? "qz-btn--active" : ""}" id="qz-fc-shuffle">
              🔀 ${state.fc.shuffled ? "Đang xáo trộn" : "Xáo trộn"}
            </button>

            <div class="qz-fc-nav">
              <button type="button" class="qz-btn" id="qz-fc-prev" ${idx <= 0 ? "disabled" : ""} aria-label="Thẻ trước">
                ← Trước
              </button>
              <span class="qz-fc-pos-indicator" id="qz-fc-pos-indicator">${idx + 1} / ${total}</span>
              <button type="button" class="qz-btn qz-btn--primary" id="qz-fc-next" ${idx >= total - 1 ? "disabled" : ""} aria-label="Thẻ sau">
                Sau →
              </button>
            </div>

            <button type="button" class="qz-btn" id="qz-fc-reset">
              Đặt lại từ đầu
            </button>
          </div>
        </div>
      </div>
    `;

    root.querySelector("#qz-fc-back")?.addEventListener("click", () => {
      state.activeMode = "hub";
      renderHub();
    });

    root.querySelector("#qz-fc-audio-pop")?.addEventListener("click", (e) => {
      bridge?.toggleAudioPopover(e.currentTarget);
    });

    root.querySelector("#qz-fc-speak-term")?.addEventListener("click", (e) => {
      e.stopPropagation();
      bridge?.speakText(card.term);
    });

    root.querySelector("#qz-fc-speak-ex")?.addEventListener("click", (e) => {
      e.stopPropagation();
      bridge?.speakText(card.example);
    });

    const fcCardEl = root.querySelector("#qz-fc-card");
    const toggleFlip = () => {
      state.fc.flipped = !state.fc.flipped;
      renderFlashcardsMode();
      root.querySelector("#qz-fc-card")?.focus({ preventScroll: true });
    };

    fcCardEl?.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      toggleFlip();
    });

    fcCardEl?.addEventListener("keydown", (e) => {
      if (e.target !== fcCardEl) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        toggleFlip();
      }
    });

    root.querySelector("#qz-fc-prev")?.addEventListener("click", () => {
      if (state.fc.index > 0) {
        state.fc.index--;
        state.fc.flipped = false;
        renderFlashcardsMode();
      }
    });

    root.querySelector("#qz-fc-next")?.addEventListener("click", () => {
      if (state.fc.index < total - 1) {
        state.fc.index++;
        state.fc.flipped = false;
        renderFlashcardsMode();
      }
    });

    root.querySelector("#qz-fc-shuffle")?.addEventListener("click", () => {
      state.fc.shuffled = !state.fc.shuffled;
      state.fc.cards = state.fc.shuffled
        ? shuffleArray(scope.items)
        : scope.items.slice();
      state.fc.index = 0;
      state.fc.flipped = false;
      renderFlashcardsMode();
      bridge?.showToast(
        state.fc.shuffled ? "Đã xáo trộn thứ tự thẻ ghi nhớ." : "Đã khôi phục thứ tự gốc trong bài."
      );
    });

    root.querySelector("#qz-fc-reset")?.addEventListener("click", () => {
      state.fc.index = 0;
      state.fc.flipped = false;
      renderFlashcardsMode();
    });
  }

  /* ============================================================================
   * MODE 5: HỌC (LEARN)
   * Practices via meaning MCQ + typing English term.
   * Shows feedback after each answer and re-queues wrong items back into the round!
   * ============================================================================ */
  function countDistinctMeanings(items) {
    return new Set(items.map((it) => it.meaning.toLowerCase())).size;
  }

  function buildLearnQueue(items, style) {
    const canMcq = countDistinctMeanings(items) >= 2;
    const shuffled = shuffleArray(items);
    return shuffled.map((item, idx) => {
      let task = "mcq";
      if (!canMcq || style === "type") task = "type";
      else if (style === "mcq") task = "mcq";
      else task = idx % 2 === 0 ? "mcq" : "type";
      return { item, task };
    });
  }

  function initLearnMode(scope, onlyItems = null) {
    const pool = onlyItems && onlyItems.length ? onlyItems : scope.items;
    state.learn.queue = buildLearnQueue(pool, state.learn.style);
    state.learn.masteredIds = new Set();
    state.learn.missedIds = new Set();
    state.learn.totalCount = pool.length;
    state.learn.attempts = 0;
    state.learn.correctAttempts = 0;
    state.learn.answered = false;
    state.learn.hintChars = 0;
    prepareNextLearnQuestion(scope.items);
  }

  function prepareNextLearnQuestion(allScopeItems) {
    state.learn.answered = false;
    state.learn.lastCorrect = false;
    state.learn.hintChars = 0;

    if (!state.learn.queue.length) {
      state.learn.current = null;
      state.learn.choices = [];
      return;
    }

    const head = state.learn.queue[0];
    state.learn.current = head;

    if (head.task === "mcq") {
      const target = head.item;
      const seen = new Set([target.meaning.toLowerCase()]);
      const distractors = [];
      for (const cand of shuffleArray(allScopeItems.filter((x) => x.id !== target.id))) {
        if (distractors.length >= 3) break;
        const mKey = cand.meaning.toLowerCase();
        if (seen.has(mKey)) continue;
        seen.add(mKey);
        distractors.push(cand);
      }
      state.learn.choices = shuffleArray([target, ...distractors]);
    } else {
      state.learn.choices = [];
    }
  }

  function submitLearnAnswer(isCorrect, userAnswerLabel = "") {
    const cur = state.learn.current;
    if (!cur || state.learn.answered) return;

    state.learn.answered = true;
    state.learn.lastCorrect = isCorrect;
    state.learn.attempts++;
    state.learn.userAnswerLabel = userAnswerLabel;

    // Pop front of queue
    state.learn.queue.shift();

    if (isCorrect) {
      state.learn.correctAttempts++;
      state.learn.masteredIds.add(cur.item.id);
    } else {
      state.learn.missedIds.add(cur.item.id);
      // Re-queue wrong item 2-3 steps later so learner practices it again in this round!
      const nextTask =
        state.learn.style === "mcq"
          ? "mcq"
          : state.learn.style === "type"
            ? "type"
            : cur.task === "mcq"
              ? "mcq"
              : "type";
      const insertAt = Math.min(state.learn.queue.length, 2);
      state.learn.queue.splice(insertAt, 0, { item: cur.item, task: nextTask, isRetry: true });
    }

    if (state.autoRead) {
      bridge?.speakText(cur.item.term);
    }

    renderLearnMode();
  }

  function buildMaskedHint(term, count) {
    let shown = 0;
    let out = "";
    for (let i = 0; i < term.length; i++) {
      const ch = term[i];
      if (/\s/.test(ch)) out += "   ";
      else if (!/[a-zA-Z0-9]/.test(ch)) out += ch;
      else if (shown < count) {
        out += ch;
        shown++;
      } else out += "_";
    }
    return out;
  }

  function renderLearnMode() {
    const scope = getActiveScope();
    const cur = state.learn.current;
    const mastered = state.learn.masteredIds.size;
    const total = state.learn.totalCount || scope.items.length;
    const pct = total > 0 ? Math.min(100, Math.round((mastered / total) * 100)) : 0;

    root.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" id="qz-learn-back">← Quay lại bộ từ</button>
          <strong>Học</strong>
          <span class="qz-mode-header__scope">${escapeHtml(scope.scopeTitle)}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" class="qz-btn ${state.learn.style === "mixed" ? "qz-btn--active" : ""}" data-learn-style="mixed">Kết hợp</button>
          <button type="button" class="qz-btn ${state.learn.style === "mcq" ? "qz-btn--active" : ""}" data-learn-style="mcq">Chọn nghĩa</button>
          <button type="button" class="qz-btn ${state.learn.style === "type" ? "qz-btn--active" : ""}" data-learn-style="type">Gõ từ</button>
        </div>
      </div>

      <div class="qz-container">
        <div style="width:min(820px,100%);margin:0 auto;display:flex;align-items:center;gap:12px;">
          <span class="qz-scope-badge">${mastered} / ${total} đã thuộc</span>
          <div class="qz-fc-progress-track" style="flex:1;">
            <div class="qz-fc-progress-fill" style="width:${pct}%;"></div>
          </div>
          <button type="button" class="qz-btn" id="qz-learn-restart">Học lại</button>
        </div>

        ${
          !cur
            ? `
          <div class="qz-study-card">
            <h3 style="margin:0;font-size:22px;">🎉 Hoàn thành lượt Học!</h3>
            <p style="margin:0;color:var(--qz-muted);">
              Bạn đã nắm vững toàn bộ <strong>${total} mục từ</strong> trong phạm vi <strong>${escapeHtml(scope.scopeTitle)}</strong>.
              Độ chính xác: <strong>${state.learn.attempts ? Math.round((state.learn.correctAttempts / state.learn.attempts) * 100) : 100}%</strong>.
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              ${
                state.learn.missedIds.size > 0
                  ? `<button type="button" class="qz-btn qz-btn--primary" id="qz-learn-missed">Ôn lại ${state.learn.missedIds.size} từ từng trả lời sai</button>`
                  : ""
              }
              <button type="button" class="qz-btn ${state.learn.missedIds.size === 0 ? "qz-btn--primary" : ""}" id="qz-learn-again">Học lại toàn bộ</button>
              <button type="button" class="qz-btn" id="qz-learn-to-test">Chuyển sang Kiểm tra →</button>
            </div>
          </div>
        `
            : `
          <div class="qz-study-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="qz-scope-kicker">
                  ${cur.task === "mcq" ? "Chọn nghĩa tiếng Việt đúng" : "Gõ lại từ hoặc cụm tiếng Anh"}
                </span>
                ${cur.item.pos ? `<span class="qz-fc-pos">${escapeHtml(cur.item.pos)}</span>` : ""}
                ${
                  cur.isRetry || state.learn.missedIds.has(cur.item.id)
                    ? `<span class="qz-fc-pos" style="background:var(--qz-warn-soft);color:var(--qz-warn);">Ôn lại từ sai</span>`
                    : ""
                }
              </div>
              <button type="button" class="qz-btn" id="qz-learn-speak">🔊 Nghe phát âm</button>
            </div>

            <div class="qz-prompt-text">
              ${escapeHtml(cur.task === "mcq" ? cur.item.term : cur.item.meaning)}
            </div>

            ${
              cur.task === "mcq"
                ? `
              <div class="qz-options-grid">
                ${state.learn.choices
                  .map((opt, i) => {
                    let cls = "qz-opt-btn";
                    if (state.learn.answered) {
                      if (opt.id === cur.item.id) cls += " is-correct";
                      else if (state.learn.userAnswerLabel === opt.id) cls += " is-wrong";
                    }
                    return `
                      <button type="button" class="${cls}" data-learn-choice="${i}" ${state.learn.answered ? "disabled" : ""}>
                        <span class="qz-opt-num">${i + 1}</span>
                        <span>${escapeHtml(opt.meaning)}</span>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            `
                : `
              ${
                state.learn.hintChars > 0
                  ? `<div class="qz-alert qz-alert--warn" style="font-family:var(--font-mono);letter-spacing:0.06em;">Gợi ý: ${escapeHtml(buildMaskedHint(cur.item.term, state.learn.hintChars))}</div>`
                  : ""
              }
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <input
                  id="qz-learn-type-input"
                  class="qz-input"
                  type="text"
                  lang="en"
                  autocomplete="off"
                  autocapitalize="off"
                  autocorrect="off"
                  spellcheck="false"
                  value="${state.learn.answered ? escapeHtml(state.learn.userAnswerLabel || "") : ""}"
                  placeholder="Gõ từ hoặc cụm tiếng Anh rồi nhấn Enter…"
                  ${state.learn.answered ? "disabled" : ""}
                >
                <button type="button" class="qz-btn" id="qz-learn-hint-btn" ${state.learn.answered ? "disabled" : ""}>Gợi ý 1 chữ</button>
                <button type="button" class="qz-btn qz-btn--primary" id="qz-learn-submit-type" ${state.learn.answered ? "disabled" : ""}>Kiểm tra</button>
              </div>
            `
            }

            ${
              state.learn.answered
                ? `
              <div class="qz-alert ${state.learn.lastCorrect ? "qz-alert--ok" : "qz-alert--err"}">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                  <div>
                    <strong>${state.learn.lastCorrect ? "✓ Chính xác!" : "× Chưa đúng — từ này sẽ quay lại trong lượt ôn!"}</strong>
                    <div style="margin-top:4px;">
                      <strong>${escapeHtml(cur.item.term)}</strong>
                      ${cur.item.pos ? ` (${escapeHtml(cur.item.pos)})` : ""} — ${escapeHtml(cur.item.meaning)}
                    </div>
                    ${cur.item.example ? `<div style="margin-top:3px;font-style:italic;opacity:0.9;">Ví dụ: ${escapeHtml(cur.item.example)}</div>` : ""}
                  </div>
                  <button type="button" class="qz-btn qz-btn--primary" id="qz-learn-next">Tiếp tục →</button>
                </div>
              </div>
            `
                : ""
            }
          </div>
        `
        }
      </div>
    `;

    root.querySelector("#qz-learn-back")?.addEventListener("click", () => {
      state.activeMode = "hub";
      renderHub();
    });

    root.querySelectorAll("[data-learn-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.learn.style = btn.dataset.learnStyle || "mixed";
        initLearnMode(scope);
        renderLearnMode();
      });
    });

    root.querySelector("#qz-learn-restart")?.addEventListener("click", () => {
      initLearnMode(scope);
      renderLearnMode();
    });

    root.querySelector("#qz-learn-again")?.addEventListener("click", () => {
      initLearnMode(scope);
      renderLearnMode();
    });

    root.querySelector("#qz-learn-missed")?.addEventListener("click", () => {
      const missedItems = scope.items.filter((it) => state.learn.missedIds.has(it.id));
      initLearnMode(scope, missedItems);
      renderLearnMode();
    });

    root.querySelector("#qz-learn-to-test")?.addEventListener("click", () => {
      openMode("test", false);
    });

    root.querySelector("#qz-learn-speak")?.addEventListener("click", () => {
      if (cur?.item) bridge?.speakText(cur.item.term);
    });

    root.querySelectorAll("[data-learn-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cIdx = Number(btn.dataset.learnChoice);
        const chosen = state.learn.choices[cIdx];
        if (!chosen || !cur) return;
        submitLearnAnswer(chosen.id === cur.item.id, chosen.id);
      });
    });

    const typeInput = root.querySelector("#qz-learn-type-input");
    const doTypeCheck = () => {
      if (!typeInput || !cur) return;
      const rawVal = typeInput.value.trim();
      if (!rawVal) {
        typeInput.focus();
        return;
      }
      const isOk = normalizeAnswerText(rawVal) === normalizeAnswerText(cur.item.term);
      submitLearnAnswer(isOk, rawVal);
    };

    root.querySelector("#qz-learn-submit-type")?.addEventListener("click", doTypeCheck);
    root.querySelector("#qz-learn-hint-btn")?.addEventListener("click", () => {
      if (!cur) return;
      const maxHints = Math.max(1, (cur.item.term.match(/[a-zA-Z0-9]/g) || []).length - 1);
      if (state.learn.hintChars < maxHints) {
        state.learn.hintChars++;
        const savedVal = typeInput?.value || "";
        renderLearnMode();
        const nextInp = root.querySelector("#qz-learn-type-input");
        if (nextInp) {
          nextInp.value = savedVal;
          nextInp.focus();
        }
      } else {
        bridge?.showToast("Đã mở tối đa gợi ý từng chữ!");
        typeInput?.focus();
      }
    });

    typeInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doTypeCheck();
      } else if (e.key === "Tab" && !state.learn.answered) {
        e.preventDefault();
        root.querySelector("#qz-learn-hint-btn")?.click();
      }
    });

    if (cur?.task === "type" && !state.learn.answered) {
      typeInput?.focus({ preventScroll: true });
    }

    root.querySelector("#qz-learn-next")?.addEventListener("click", () => {
      prepareNextLearnQuestion(scope.items);
      renderLearnMode();
    });
  }

  /* ============================================================================
   * MODE 6: KIỂM TRA (TEST)
   * Configurable question count <= scope size.
   * Automatic written/typed fallback when scope has < 4 distinct options!
   * Shows score, wrong answers, and correct answers upon submission.
   * ============================================================================ */
  function buildTestQuestions(scopeItems, requestedCount, formatPref) {
    const maxCount = scopeItems.length;
    const count = Math.max(1, Math.min(maxCount, Number(requestedCount) || Math.min(10, maxCount)));
    const distinctMeanings = countDistinctMeanings(scopeItems);
    const forcedWritten = distinctMeanings < 4;

    const chosenItems = shuffleArray(scopeItems).slice(0, count);
    const questions = chosenItems.map((item, idx) => {
      let qType = "mcq";
      if (forcedWritten || formatPref === "written") {
        qType = "written";
      } else if (formatPref === "mcq") {
        qType = "mcq";
      } else {
        // Mixed auto: 60% MCQ + 40% written
        qType = idx % 3 === 2 ? "written" : "mcq";
      }

      let options = [];
      if (qType === "mcq") {
        const seen = new Set([item.meaning.toLowerCase()]);
        const distractors = [];
        for (const cand of shuffleArray(scopeItems.filter((x) => x.id !== item.id))) {
          if (distractors.length >= 3) break;
          const mKey = cand.meaning.toLowerCase();
          if (seen.has(mKey)) continue;
          seen.add(mKey);
          distractors.push(cand);
        }
        if (distractors.length < 3) {
          qType = "written";
        } else {
          options = shuffleArray([item, ...distractors]).map((o) => ({
            id: o.id,
            label: o.meaning,
          }));
        }
      }

      return {
        index: idx,
        item,
        qType, // "mcq" (Term -> choose Meaning) | "written" (Meaning -> type English Term)
        options,
        userAnswer: "",
        isCorrect: false,
      };
    });

    return { count, forcedWritten, questions };
  }

  function initTestMode(scope) {
    const defaultCount = Math.min(10, scope.items.length);
    state.test.questionCount = defaultCount;
    state.test.format = "auto";
    regenerateTestSheet(scope);
  }

  function regenerateTestSheet(scope) {
    const built = buildTestQuestions(scope.items, state.test.questionCount, state.test.format);
    state.test.questionCount = built.count;
    state.test.forcedWritten = built.forcedWritten;
    state.test.questions = built.questions;
    state.test.submitted = false;
  }

  function renderTestMode() {
    const scope = getActiveScope();
    const maxN = scope.items.length;
    const qs = state.test.questions;
    const submitted = state.test.submitted;

    const correctCount = submitted ? qs.filter((q) => q.isCorrect).length : 0;
    const wrongQuestions = submitted ? qs.filter((q) => !q.isCorrect) : [];
    const scorePct = submitted && qs.length ? Math.round((correctCount / qs.length) * 100) : 0;
    const score10 = submitted && qs.length ? ((correctCount / qs.length) * 10).toFixed(1) : "0.0";

    const presetCounts = Array.from(new Set([5, 10, 20, maxN].filter((n) => n >= 1 && n <= maxN))).sort(
      (a, b) => a - b
    );

    root.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" id="qz-test-back">← Quay lại bộ từ</button>
          <strong>Kiểm tra</strong>
          <span class="qz-mode-header__scope">${escapeHtml(scope.scopeTitle)} (${maxN} mục từ)</span>
        </div>
        <span class="qz-scope-badge">${qs.length} câu hỏi</span>
      </div>

      <div class="qz-container">
        <!-- Test Configuration Bar -->
        <div class="qz-scope-box">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <label for="qz-test-count-input" style="font-weight:600;font-size:13.5px;">Số câu (1–${maxN}):</label>
              <input
                id="qz-test-count-input"
                class="qz-input"
                style="flex:0 0 82px;min-height:36px;padding:0 10px;"
                type="number"
                min="1"
                max="${maxN}"
                value="${state.test.questionCount}"
              >
              ${presetCounts
                .map(
                  (n) => `
                <button type="button" class="qz-btn ${state.test.questionCount === n ? "qz-btn--active" : ""}" data-test-preset="${n}" style="min-height:34px;padding:0 11px;">
                  ${n === maxN ? `Tất cả (${n})` : `${n} câu`}
                </button>
              `
                )
                .join("")}
            </div>

            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              ${
                !state.test.forcedWritten
                  ? `
                <select id="qz-test-format-select" class="qz-unit-select" style="flex:0 0 auto;min-height:36px;font-size:13px;" aria-label="Dạng câu hỏi kiểm tra">
                  <option value="auto" ${state.test.format === "auto" ? "selected" : ""}>Kết hợp (Trắc nghiệm + Gõ từ)</option>
                  <option value="mcq" ${state.test.format === "mcq" ? "selected" : ""}>Trắc nghiệm 4 lựa chọn</option>
                  <option value="written" ${state.test.format === "written" ? "selected" : ""}>Tự gõ đáp án</option>
                </select>
              `
                  : ""
              }
              <button type="button" class="qz-btn" id="qz-test-regen">Tạo đề mới</button>
            </div>
          </div>

          ${
            state.test.forcedWritten
              ? `<div class="qz-alert qz-alert--warn" id="qz-test-small-deck-notice">Phạm vi hiện tại có <strong>${maxN} mục từ</strong> (không đủ 4 lựa chọn khác nhau cho trắc nghiệm), nên bài kiểm tra tự động dùng dạng <strong>gõ đáp án</strong>.</div>`
              : ""
          }
        </div>

        ${
          submitted
            ? `
          <div class="qz-study-card" id="qz-test-result-summary">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
              <div>
                <span class="qz-scope-kicker">Kết quả bài kiểm tra</span>
                <h3 style="margin:4px 0 0;font-size:24px;">
                  Điểm: ${score10}/10 (${correctCount}/${qs.length} câu đúng · ${scorePct}%)
                </h3>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${
                  wrongQuestions.length > 0
                    ? `<button type="button" class="qz-btn qz-btn--primary" id="qz-test-practice-wrong">Ôn ${wrongQuestions.length} câu sai ở chế độ Học</button>`
                    : ""
                }
                <button type="button" class="qz-btn" id="qz-test-retry">Làm đề mới</button>
              </div>
            </div>

            ${
              wrongQuestions.length === 0
                ? `<div class="qz-alert qz-alert--ok">Tuyệt vời! Bạn trả lời chính xác 100% tất cả các câu hỏi.</div>`
                : `
              <div style="display:flex;flex-direction:column;gap:8px;">
                <strong style="color:var(--qz-err);">Tổng hợp các câu sai (${wrongQuestions.length} câu):</strong>
                ${wrongQuestions
                  .map(
                    (wq) => `
                  <div class="qz-alert qz-alert--err" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                    <div>
                      <div><strong>Câu ${wq.index + 1}:</strong> ${escapeHtml(wq.qType === "mcq" ? wq.item.term : wq.item.meaning)}</div>
                      <div>Bạn chọn/gõ: <strong>${escapeHtml(wq.userAnswerLabel || "(Bỏ trống)")}</strong></div>
                      <div style="color:var(--qz-ok);">Đáp án đúng: <strong>${escapeHtml(wq.qType === "mcq" ? wq.item.meaning : wq.item.term)}</strong> (${escapeHtml(wq.item.term)} — ${escapeHtml(wq.item.meaning)})</div>
                    </div>
                    <button type="button" class="qz-btn" data-speak-term="${escapeHtml(wq.item.term)}">🔊</button>
                  </div>
                `
                  )
                  .join("")}
              </div>
            `
            }
          </div>
        `
            : ""
        }

        <!-- Numbered Questions List -->
        <form id="qz-test-form" class="qz-test-list" novalidate>
          ${qs
            .map((q) => {
              const reviewCls = submitted
                ? q.isCorrect
                  ? "is-ok-review"
                  : "is-wrong-review"
                : "";
              return `
                <div class="qz-test-item ${reviewCls}" data-q-idx="${q.index}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <span class="qz-scope-kicker">
                      Câu ${q.index + 1}/${qs.length} · ${q.qType === "mcq" ? "Chọn nghĩa đúng" : "Gõ từ / cụm từ tiếng Anh"}
                      ${q.item.pos ? ` (${escapeHtml(q.item.pos)})` : ""}
                    </span>
                    ${
                      q.qType === "mcq" || submitted
                        ? `<button type="button" class="qz-btn" data-speak-term="${escapeHtml(q.item.term)}" style="min-height:30px;padding:0 10px;font-size:12px;">🔊 Nghe</button>`
                        : ""
                    }
                  </div>

                  <div class="qz-prompt-text" style="font-size:20px;">
                    ${escapeHtml(q.qType === "mcq" ? q.item.term : q.item.meaning)}
                  </div>

                  ${
                    q.qType === "mcq"
                      ? `
                    <div class="qz-options-grid">
                      ${q.options
                        .map((opt, oIdx) => {
                          let cls = "qz-opt-btn";
                          if (!submitted && q.userAnswer === opt.id) cls += " is-selected";
                          if (submitted) {
                            if (opt.id === q.item.id) cls += " is-correct";
                            else if (q.userAnswer === opt.id) cls += " is-wrong";
                          }
                          return `
                            <button
                              type="button"
                              class="${cls}"
                              data-test-q="${q.index}"
                              data-test-opt="${escapeHtml(opt.id)}"
                              ${submitted ? "disabled" : ""}
                            >
                              <span class="qz-opt-num">${oIdx + 1}</span>
                              <span>${escapeHtml(opt.label)}</span>
                            </button>
                          `;
                        })
                        .join("")}
                    </div>
                  `
                      : `
                    <input
                      type="text"
                      class="qz-input"
                      data-test-written="${q.index}"
                      lang="en"
                      autocomplete="off"
                      autocapitalize="off"
                      autocorrect="off"
                      spellcheck="false"
                      value="${escapeHtml(q.userAnswer)}"
                      placeholder="Gõ từ hoặc cụm tiếng Anh tương ứng…"
                      ${submitted ? "disabled" : ""}
                    >
                  `
                  }

                  ${
                    submitted
                      ? `
                    <div class="qz-alert ${q.isCorrect ? "qz-alert--ok" : "qz-alert--err"}">
                      ${
                        q.isCorrect
                          ? `✓ Chính xác: <strong>${escapeHtml(q.item.term)}</strong> — ${escapeHtml(q.item.meaning)}`
                          : `× Sai (Bạn trả lời: <strong>${escapeHtml(q.userAnswerLabel || "(Bỏ trống)")}</strong>) · Đáp án đúng: <strong>${escapeHtml(q.qType === "mcq" ? q.item.meaning : q.item.term)}</strong>`
                      }
                      ${q.item.example ? `<div style="margin-top:3px;font-style:italic;">Ví dụ: ${escapeHtml(q.item.example)}</div>` : ""}
                    </div>
                  `
                      : ""
                  }
                </div>
              `;
            })
            .join("")}

          ${
            !submitted
              ? `
            <div style="display:flex;justify-content:center;padding-top:6px;">
              <button type="submit" class="qz-btn qz-btn--primary" id="qz-btn-submit-test" style="min-height:46px;padding:0 28px;font-size:15px;">
                Nộp bài kiểm tra (${qs.length} câu)
              </button>
            </div>
          `
              : ""
          }
        </form>
      </div>
    `;

    root.querySelector("#qz-test-back")?.addEventListener("click", () => {
      state.activeMode = "hub";
      renderHub();
    });

    const countInput = root.querySelector("#qz-test-count-input");
    countInput?.addEventListener("change", () => {
      const val = Math.max(1, Math.min(maxN, Number(countInput.value) || 1));
      state.test.questionCount = val;
      regenerateTestSheet(scope);
      renderTestMode();
    });

    root.querySelectorAll("[data-test-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.test.questionCount = Number(btn.dataset.testPreset) || Math.min(10, maxN);
        regenerateTestSheet(scope);
        renderTestMode();
      });
    });

    root.querySelector("#qz-test-format-select")?.addEventListener("change", (e) => {
      state.test.format = e.target.value;
      regenerateTestSheet(scope);
      renderTestMode();
    });

    root.querySelector("#qz-test-regen")?.addEventListener("click", () => {
      if (countInput) {
        state.test.questionCount = Math.max(1, Math.min(maxN, Number(countInput.value) || 1));
      }
      regenerateTestSheet(scope);
      renderTestMode();
    });

    root.querySelector("#qz-test-retry")?.addEventListener("click", () => {
      regenerateTestSheet(scope);
      renderTestMode();
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    root.querySelector("#qz-test-practice-wrong")?.addEventListener("click", () => {
      const wrongItems = wrongQuestions.map((wq) => wq.item);
      state.activeMode = "learn";
      initLearnMode(scope, wrongItems);
      renderLearnMode();
    });

    root.querySelectorAll("[data-speak-term]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bridge?.speakText(btn.dataset.speakTerm);
      });
    });

    // MCQ option click in live test
    root.querySelectorAll("[data-test-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.test.submitted) return;
        const qIdx = Number(btn.dataset.testQ);
        const optId = btn.dataset.testOpt || "";
        const q = state.test.questions[qIdx];
        if (!q) return;
        q.userAnswer = optId;
        const box = root.querySelector(`[data-q-idx="${qIdx}"]`);
        box?.querySelectorAll("[data-test-opt]").forEach((b) => {
          b.classList.toggle("is-selected", b.dataset.testOpt === optId);
        });
      });
    });

    // Written inputs live binding
    root.querySelectorAll("[data-test-written]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const qIdx = Number(inp.dataset.testWritten);
        const q = state.test.questions[qIdx];
        if (q) q.userAnswer = inp.value;
      });
    });

    // Submit & Grade Test
    root.querySelector("#qz-test-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.test.submitted) return;
      state.test.questions.forEach((q) => {
        if (q.qType === "mcq") {
          const picked = q.options.find((o) => o.id === q.userAnswer);
          q.userAnswerLabel = picked ? picked.label : "";
          q.isCorrect = q.userAnswer === q.item.id;
        } else {
          q.userAnswerLabel = String(q.userAnswer || "").trim();
          q.isCorrect =
            normalizeAnswerText(q.userAnswerLabel) === normalizeAnswerText(q.item.term);
        }
      });
      state.test.submitted = true;
      renderTestMode();
      root.querySelector("#qz-test-result-summary")?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }

  /* ---------------- Top-Level Render Dispatcher ---------------- */
  function render() {
    if (state.activeMode === "flashcards") renderFlashcardsMode();
    else if (state.activeMode === "learn") renderLearnMode();
    else if (state.activeMode === "test") renderTestMode();
    else if (["live", "blast", "match"].includes(state.activeMode)) {
      // Managed by mpController
    } else {
      state.activeMode = "hub";
      renderHub();
    }
  }

  /* ============================================================================
   * PERSONAL DECKS & IDEMPOTENT .DOCX / BULK IMPORT DRAWER
   * ============================================================================ */
  function unescapeCustomSep(str) {
    return String(str || "").replace(/\\t/g, "\t").replace(/\\n/g, "\n");
  }

  function getSelectedRadioValue(name, fallback) {
    const checked = drawerEls.drawer?.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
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

    if (startsWithVi && lastViIdx >= 0 && lastViIdx < tokens.length - 1) {
      let splitIdx = lastViIdx + 1;
      while (splitIdx < tokens.length - 1) {
        const cur = tokens[splitIdx].replace(/[^a-zA-Z]/g, "").toLowerCase();
        if (cur && VI_ASCII_STARTERS.has(cur)) splitIdx++;
        else break;
      }
      return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
    }

    if (firstViIdx >= 1) {
      let splitIdx = firstViIdx;
      while (splitIdx > 1) {
        const prev = tokens[splitIdx - 1];
        const cleanPrev = prev.replace(/[^a-zA-Z]/g, "").toLowerCase();
        if (/^[A-Z]/.test(prev) && prev !== "I") {
          splitIdx--;
          break;
        }
        if (cleanPrev && VI_ASCII_STARTERS.has(cleanPrev)) splitIdx--;
        else break;
      }
      return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
    }

    for (let i = 1; i < tokens.length; i++) {
      const clean = tokens[i].replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (clean && VI_ASCII_STARTERS.has(clean)) {
        return [tokens.slice(0, i).join(" "), tokens.slice(i).join(" ")];
      }
    }
    return [tokens[0], tokens.slice(1).join(" ")];
  }

  function smartSplitLine(rawLine) {
    const cleaned = rawLine.replace(/^\s*(?:\d+[.)]\s+|[•*]\s+|-\s+)/, "");
    const trimmed = cleaned.trim();
    if (!trimmed) return null;

    const tabIdx = cleaned.indexOf("\t");
    if (tabIdx > 0) return [cleaned.slice(0, tabIdx), cleaned.slice(tabIdx + 1)];

    const dashMatch = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
    if (dashMatch && dashMatch[1].trim() && dashMatch[2].trim()) {
      return [dashMatch[1], dashMatch[2]];
    }

    const colonMatch = trimmed.match(/^([^:]+?)\s*:\s+(.+)$/);
    if (colonMatch) return [colonMatch[1], colonMatch[2]];

    const pipeEqMatch = trimmed.match(/^([^|=]+?)\s*[|=]\s*(.+)$/);
    if (pipeEqMatch && pipeEqMatch[1].trim() && pipeEqMatch[2].trim()) {
      return [pipeEqMatch[1], pipeEqMatch[2]];
    }

    const multiSpaceMatch = trimmed.match(/^(.*?)\s{2,}(.+)$/);
    if (multiSpaceMatch && multiSpaceMatch[1].trim() && multiSpaceMatch[2].trim()) {
      return [multiSpaceMatch[1], multiSpaceMatch[2]];
    }

    if (trimmed.includes(",")) {
      const csvPair = splitCsvFirstColumn(trimmed);
      if (csvPair && csvPair[0].trim() && csvPair[1].trim()) {
        return [csvPair[0].trim(), csvPair[1].trim()];
      }
    }

    return splitEnViBoundary(trimmed);
  }

  function parseImportText(rawText, overrideTermMode = null) {
    const normalized = String(rawText || "").replace(/\r\n?/g, "\n");
    if (!normalized.trim()) return { items: [], skipped: 0, termMode: overrideTermMode || "auto" };

    const termMode = overrideTermMode || getSelectedRadioValue("vc-term-sep", "auto");
    const cardMode = getSelectedRadioValue("vc-card-sep", "newline");

    let termSep = "\t";
    if (termMode === "comma") termSep = ",";
    else if (termMode === "colon") termSep = ":";
    else if (termMode === "dash") termSep = " - ";
    else if (termMode === "custom") {
      termSep = unescapeCustomSep(drawerEls.customTermSep?.value || "|") || "|";
    }

    let cardSep = "\n";
    if (cardMode === "semicolon") cardSep = ";";
    else if (cardMode === "custom") {
      cardSep = unescapeCustomSep(drawerEls.customCardSep?.value || "\n\n") || "\n";
    }

    const rawCards = normalized.split(cardSep);
    const items = [];
    const seenPairs = new Set();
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
        const m = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
        if (!m) {
          skipped++;
          return;
        }
        left = m[1];
        right = m[2];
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

      const term = state.swapCols ? cleanRight : cleanLeft;
      const meaning = state.swapCols ? cleanLeft : cleanRight;
      const pairSig = `${term.toLowerCase()}||${meaning.toLowerCase()}`;
      if (seenPairs.has(pairSig)) return;
      seenPairs.add(pairSig);

      items.push({
        id: `pv-${idx}-${term.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`,
        term,
        meaning,
      });
    });

    return { items, skipped, termMode };
  }

  function renderImportPreview() {
    if (!drawerEls.previewList || !drawerEls.previewCount) return;
    const raw = drawerEls.textarea?.value || "";
    const { items, skipped } = parseImportText(raw);
    drawerEls.previewCount.textContent =
      skipped > 0 ? `${items.length} thẻ hợp lệ (${skipped} dòng bỏ qua)` : `${items.length} thẻ`;

    drawerEls.previewList.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "st-saved-empty";
      empty.textContent = raw.trim()
        ? "Chưa tách được cặp Từ – Nghĩa nào. Hãy thử chọn dấu phân cách «Tự động»."
        : "Dán danh sách từ vựng từ Word, Excel, Google Docs (vd: «job application - đơn xin việc»).";
      drawerEls.previewList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    items.slice(0, 50).forEach((it, idx) => {
      const row = document.createElement("div");
      row.className = "vc-preview-row";
      row.innerHTML = `
        <span class="vc-preview-row__idx">${idx + 1}</span>
        <span class="vc-preview-row__term">${escapeHtml(it.term)}</span>
        <span class="vc-preview-row__def">${escapeHtml(it.meaning)}</span>
      `;
      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "vc-preview-row__play";
      playBtn.textContent = "Nghe";
      playBtn.addEventListener("click", () => bridge?.speakText(it.term));
      row.appendChild(playBtn);
      frag.appendChild(row);
    });
    drawerEls.previewList.appendChild(frag);
  }

  function syncEnt503DrawerStatus() {
    const total = getEnt503TotalCount();
    if (drawerEls.entStatus) {
      const diffNote =
        total === ENT503_EXPECTED_TOTAL
          ? `Khớp chính xác ${ENT503_EXPECTED_TOTAL}/${ENT503_EXPECTED_TOTAL} mục học trong 10 Unit.`
          : `Hiện có ${total} mục học (chênh ${total - ENT503_EXPECTED_TOTAL} so với mốc ${ENT503_EXPECTED_TOTAL}).`;
      drawerEls.entStatus.textContent = `${state.ent503Units.length} Unit · ${total} mục từ. ${diffNote}`;
    }
    if (drawerEls.btnResetEnt503) {
      drawerEls.btnResetEnt503.hidden = !state.isCustomEnt503;
    }
  }

  function renderSavedPersonalDecks() {
    if (!drawerEls.savedList) return;
    drawerEls.savedList.replaceChildren();
    if (drawerEls.btnClearAll) {
      drawerEls.btnClearAll.hidden = state.personalDecks.length < 2;
    }

    if (!state.personalDecks.length) {
      const empty = document.createElement("div");
      empty.className = "st-saved-empty";
      empty.textContent =
        "Chưa có bộ từ cá nhân nào ngoài bộ «Summit 2 – ENT503». Bạn có thể tạo bộ từ mới ở khung bên dưới.";
      drawerEls.savedList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    state.personalDecks.forEach((deck) => {
      const wrap = document.createElement("div");
      wrap.className =
        deck.id === state.activeDeckId ? "st-saved-item is-current" : "st-saved-item";

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "st-saved-item__load";
      loadBtn.textContent = `${deck.title} (${deck.items.length} từ)`;
      loadBtn.addEventListener("click", () => {
        state.activeDeckId = deck.id;
        state.activeMode = "hub";
        saveScopeSelection();
        closeImportDrawer();
        render();
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "st-saved-item__edit";
      editBtn.textContent = "Sửa";
      editBtn.addEventListener("click", () => {
        state.editingDeckId = deck.id;
        if (drawerEls.inputTitle) drawerEls.inputTitle.value = deck.title;
        const tabRadio = drawerEls.drawer?.querySelector('input[name="vc-term-sep"][value="tab"]');
        if (tabRadio) tabRadio.checked = true;
        if (drawerEls.textarea) {
          drawerEls.textarea.value = deck.items.map((it) => `${it.term}\t${it.meaning}`).join("\n");
        }
        if (drawerEls.btnCancelEdit) drawerEls.btnCancelEdit.hidden = false;
        if (drawerEls.btnSaveDeck) drawerEls.btnSaveDeck.textContent = "Cập nhật bộ từ này";
        renderImportPreview();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "st-saved-item__del";
      delBtn.textContent = "×";
      delBtn.title = `Xóa bộ ${deck.title}`;
      delBtn.addEventListener("click", () => {
        state.personalDecks = state.personalDecks.filter((d) => d.id !== deck.id);
        savePersonalDecks();
        if (state.activeDeckId === deck.id) {
          state.activeDeckId = ENT503_DECK_ID;
          saveScopeSelection();
        }
        renderSavedPersonalDecks();
        render();
        bridge?.showToast(`Đã xóa bộ từ "${deck.title}".`);
      });

      wrap.append(loadBtn, editBtn, delBtn);
      frag.appendChild(wrap);
    });
    drawerEls.savedList.appendChild(frag);
  }

  function clearImportForm() {
    state.editingDeckId = null;
    state.swapCols = false;
    drawerEls.btnSwapCols?.classList.remove("vc-ctrl-on");
    if (drawerEls.inputTitle) drawerEls.inputTitle.value = "";
    if (drawerEls.textarea) drawerEls.textarea.value = "";
    if (drawerEls.btnCancelEdit) drawerEls.btnCancelEdit.hidden = true;
    if (drawerEls.btnSaveDeck) drawerEls.btnSaveDeck.textContent = "Lưu và mở bộ từ này";
    renderImportPreview();
  }

  function openImportDrawer(focusTextarea = false) {
    syncEnt503DrawerStatus();
    renderSavedPersonalDecks();
    renderImportPreview();
    if (drawerEls.drawer) drawerEls.drawer.hidden = false;
    if (focusTextarea) drawerEls.textarea?.focus();
  }

  function closeImportDrawer() {
    clearImportForm();
    if (drawerEls.drawer) drawerEls.drawer.hidden = true;
  }

  function setupDrawerListeners() {
    drawerEls.btnClose?.addEventListener("click", closeImportDrawer);
    drawerEls.textarea?.addEventListener("input", renderImportPreview);
    drawerEls.textarea?.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const ta = drawerEls.textarea;
        const s = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + "\t" + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 1;
        renderImportPreview();
      }
    });

    drawerEls.drawer
      ?.querySelectorAll('input[name="vc-term-sep"], input[name="vc-card-sep"]')
      .forEach((r) => r.addEventListener("change", renderImportPreview));

    drawerEls.customTermSep?.addEventListener("input", () => {
      const r = drawerEls.drawer?.querySelector('input[name="vc-term-sep"][value="custom"]');
      if (r) r.checked = true;
      renderImportPreview();
    });
    drawerEls.customCardSep?.addEventListener("input", () => {
      const r = drawerEls.drawer?.querySelector('input[name="vc-card-sep"][value="custom"]');
      if (r) r.checked = true;
      renderImportPreview();
    });

    drawerEls.btnSwapCols?.addEventListener("click", () => {
      state.swapCols = !state.swapCols;
      drawerEls.btnSwapCols.classList.toggle("vc-ctrl-on", state.swapCols);
      renderImportPreview();
    });

    // Idempotent .docx ENT503 re-importer
    drawerEls.btnUploadDocx?.addEventListener("click", () => drawerEls.docxInput?.click());
    drawerEls.docxInput?.addEventListener("change", async () => {
      const file = drawerEls.docxInput.files?.[0];
      drawerEls.docxInput.value = "";
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const xml = await extractDocumentXmlFromDocxBuffer(buf);
        const parsed = parseEnt503DocumentXml(xml);
        state.ent503Units = parsed.units;
        state.isCustomEnt503 = true;
        try {
          localStorage.setItem(STORAGE_ENT503_CUSTOM_KEY, JSON.stringify(parsed.units));
        } catch {}
        state.activeDeckId = ENT503_DECK_ID;
        const keepUnit = parsed.units.find((u) => u.id === state.unitId) || parsed.units[0];
        state.unitId = keepUnit.id;
        if (
          state.sectionId !== "ALL" &&
          !keepUnit.sections.some((s) => s.id === state.sectionId)
        ) {
          state.sectionId = "ALL";
        }
        saveScopeSelection();
        syncEnt503DrawerStatus();
        render();
        bridge?.showToast(
          `Đã nhập đồng bộ "${file.name}": ${parsed.units.length} Unit · ${parsed.totalItems} mục từ (không nhân đôi dữ liệu).`
        );
      } catch (err) {
        bridge?.showToast(err?.message || "Không đọc được bảng từ vựng từ file .docx.");
      }
    });

    drawerEls.btnResetEnt503?.addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_ENT503_CUSTOM_KEY);
      } catch {}
      state.ent503Units = ENT503_UNITS;
      state.isCustomEnt503 = false;
      syncEnt503DrawerStatus();
      render();
      bridge?.showToast(`Đã khôi phục bộ "${ENT503_DECK_TITLE}" gốc (${ENT503_EXPECTED_TOTAL} mục).`);
    });

    // .txt / .csv file upload for personal decks
    drawerEls.btnUploadFile?.addEventListener("click", () => drawerEls.fileInput?.click());
    drawerEls.fileInput?.addEventListener("change", () => {
      const file = drawerEls.fileInput.files?.[0];
      drawerEls.fileInput.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        if (drawerEls.textarea) drawerEls.textarea.value = text;
        if (drawerEls.inputTitle && !drawerEls.inputTitle.value.trim()) {
          drawerEls.inputTitle.value = file.name.replace(/\.[^.]+$/, "");
        }
        renderImportPreview();
      };
      reader.readAsText(file, "utf-8");
    });

    drawerEls.btnClearImport?.addEventListener("click", () => {
      clearImportForm();
      drawerEls.textarea?.focus();
    });
    drawerEls.btnCancelEdit?.addEventListener("click", clearImportForm);

    drawerEls.btnClearAll?.addEventListener("click", () => {
      if (!state.clearAllArmed) {
        state.clearAllArmed = true;
        drawerEls.btnClearAll.classList.add("is-armed");
        drawerEls.btnClearAll.textContent = "Nhấn lại để xóa hết";
        clearTimeout(state.clearAllTimer);
        state.clearAllTimer = setTimeout(() => {
          state.clearAllArmed = false;
          drawerEls.btnClearAll.classList.remove("is-armed");
          drawerEls.btnClearAll.textContent = "Xóa tất cả bộ cá nhân";
        }, 3500);
        return;
      }
      state.clearAllArmed = false;
      drawerEls.btnClearAll.classList.remove("is-armed");
      drawerEls.btnClearAll.textContent = "Xóa tất cả bộ cá nhân";
      state.personalDecks = [];
      savePersonalDecks();
      state.activeDeckId = ENT503_DECK_ID;
      saveScopeSelection();
      renderSavedPersonalDecks();
      render();
      bridge?.showToast("Đã xóa tất cả bộ từ cá nhân (giữ nguyên Summit 2 – ENT503).");
    });

    // Idempotent Save / Update personal deck
    drawerEls.btnSaveDeck?.addEventListener("click", () => {
      const { items } = parseImportText(drawerEls.textarea?.value || "");
      if (!items.length) {
        drawerEls.textarea?.focus();
        bridge?.showToast("Hãy nhập ít nhất 1 cặp Từ và Nghĩa hợp lệ.");
        return;
      }
      const customTitle = drawerEls.inputTitle?.value.trim();
      const autoTitle =
        items.length === 1 ? items[0].term : `${items[0].term} & ${items.length - 1} từ khác`;
      const title = customTitle || autoTitle;

      let targetDeck = null;
      if (state.editingDeckId) {
        targetDeck = state.personalDecks.find((d) => d.id === state.editingDeckId) || null;
      }
      // Idempotent re-import: if a personal deck with the exact same title exists, update in-place instead of duplicating
      if (!targetDeck && customTitle) {
        targetDeck =
          state.personalDecks.find(
            (d) => d.title.trim().toLowerCase() === customTitle.toLowerCase()
          ) || null;
      }

      if (targetDeck) {
        targetDeck.title = title;
        targetDeck.items = items;
      } else {
        targetDeck = {
          id: `vdeck-${Date.now()}`,
          title,
          items,
        };
        state.personalDecks.unshift(targetDeck);
      }

      savePersonalDecks();
      state.activeDeckId = targetDeck.id;
      state.activeMode = "hub";
      saveScopeSelection();
      closeImportDrawer();
      render();
      bridge?.showToast(`Đã lưu bộ từ "${targetDeck.title}" (${items.length} mục).`);
    });
  }

  /* ---------------- Global Scoped Keyboard Shortcuts ---------------- */
  function setupKeyboardShortcuts() {
    window.addEventListener("keydown", (e) => {
      if (bridge?.getActiveTab() !== "vocab") return;

      if (e.key === "Escape" && drawerEls.drawer && !drawerEls.drawer.hidden) {
        e.preventDefault();
        closeImportDrawer();
        return;
      }
      if (drawerEls.drawer && !drawerEls.drawer.hidden) return;
      if (bridge?.isAudioPopoverOpen?.()) return;

      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (state.activeMode === "flashcards" && !inInput) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          root.querySelector("#qz-fc-prev")?.click();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          root.querySelector("#qz-fc-next")?.click();
        } else if (e.key === " " && document.activeElement?.id !== "qz-fc-card") {
          e.preventDefault();
          state.fc.flipped = !state.fc.flipped;
          renderFlashcardsMode();
        }
      } else if (state.activeMode === "learn" && !inInput) {
        if (state.learn.answered && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          root.querySelector("#qz-learn-next")?.click();
        } else if (
          !state.learn.answered &&
          state.learn.current?.task === "mcq" &&
          ["1", "2", "3", "4"].includes(e.key)
        ) {
          const idx = Number(e.key) - 1;
          const btn = root.querySelector(`[data-learn-choice="${idx}"]`);
          if (btn) {
            e.preventDefault();
            btn.click();
          }
        }
      }
    });
  }

  /* ---------------- Init ---------------- */
  loadFromStorage();
  setupDrawerListeners();
  setupKeyboardShortcuts();

  bridge?.onAudioSettingsChange?.((snap) => {
    if (!snap) return;
    state.voiceBadge = snap.voiceBadge || "US";
    state.speechRate = snap.rate ?? 1;
    const popBtn = root.querySelector("#qz-btn-audio-pop, #qz-fc-audio-pop");
    if (popBtn) {
      popBtn.textContent = `🔊 Giọng ${state.voiceBadge} · ${state.speechRate}x`;
    }
  });

  render();

  // Auto-reconnect if this browser session reloaded while inside an active multiplayer room!
  const activeSession = loadActiveRoomSession();
  if (activeSession?.code) {
    state.activeMode = activeSession.gameType || "live";
    mpController
      .tryAutoReconnect(() => {
        const cur = getActiveScope();
        return { scopeTitle: cur.scopeTitle, items: cur.items };
      })
      .then((reconnected) => {
        if (!reconnected) {
          state.activeMode = "hub";
          render();
        }
      });
  }

  return {
    onTabActivated() {
      if (state.activeMode === "hub") renderHub();
    },
    onTabDeactivated() {
      // Keep active room SSE alive if user briefly glances at Gõ essay, or stop speech
      bridge?.stopSpeech();
    },
    openImport: () => openImportDrawer(true),
    reloadFromStorage() {
      loadFromStorage();
      if (!["live", "blast", "match"].includes(state.activeMode)) {
        render();
      }
    },
    getStats() {
      const totalWords = state.personalDecks.reduce((sum, d) => sum + (d.items?.length || 0), 0);
      return {
        deckCount: state.personalDecks.length,
        totalWords,
        ent503Words: getEnt503TotalCount(),
      };
    },
  };
}
