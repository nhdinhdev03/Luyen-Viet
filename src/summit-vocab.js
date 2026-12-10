/**
 * 2. VOCABULARY MASTER (4-Stage Learning + Personal Sentence + True Spaced Repetition)
 * - Stages: 1. Xem thẻ từ -> 2. Nhớ nghĩa -> 3. Tự gõ từ -> 4. Điền vào câu + Đặt câu cá nhân
 * - SRS: wrong -> immediate early review; repeated correct across sessions -> longer spacing
 * - "Đã nắm" only earned via multi-session recall + usage (never a manual "Đã học" shortcut)
 * - Weak-words list + filters by Unit, Status, and Due Date
 */

import {
  getAllUnits,
  getAllVocabItems,
  getSrsRecord,
  isSrsDue,
  isSrsDueWithinDays,
  markVocabStageSeen,
  recordSrsReview,
  saveUserVocabSentence,
  getAdaptiveDifficultyState,
  getStorageError,
  subscribeSummitStore,
} from "./summit-store.js";

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeAns(s) {
  return String(s || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatDueBadge(rec) {
  if (!rec.dueAt) return "Chưa có lịch";
  const diff = rec.dueAt - Date.now();
  if (diff <= 0) return "Đến hạn hôm nay";
  const hours = Math.round(diff / 3600000);
  if (hours < 24) return `Ôn sau ${Math.max(1, hours)} giờ`;
  const days = Math.round(diff / 86400000);
  return `Ôn sau ${days} ngày`;
}

function checkSentenceContainsTerm(sentence, term) {
  const normSent = normalizeAns(sentence);
  const normTerm = normalizeAns(term);
  if (!normSent || !normTerm) return false;
  if (normSent.includes(normTerm)) return true;

  // Allow common inflections on the first verb word of a phrasal verb/collocation
  // e.g. "keep up with" -> "kept up with" / "keeping up with" / "keeps up with"
  const irregulars = {
    keep: ["keeps", "kept", "keeping"],
    meet: ["meets", "met", "meeting"],
    pay: ["pays", "paid", "paying"],
    burn: ["burns", "burned", "burnt", "burning"],
    take: ["takes", "took", "taken", "taking"],
    make: ["makes", "made", "making"],
    give: ["gives", "gave", "given", "giving"],
    procrastinate: ["procrastinates", "procrastinated", "procrastinating"],
  };
  const parts = normTerm.split(" ");
  const head = parts[0];
  const rest = parts.slice(1).join(" ");
  const variants = [
    ...(irregulars[head] || []),
    head + "s",
    head + "es",
    head + "ed",
    head + "ing",
    head.endsWith("e") ? head.slice(0, -1) + "ing" : "",
    head.endsWith("e") ? head + "d" : "",
  ].filter(Boolean);

  for (const v of variants) {
    const candidate = rest ? `${v} ${rest}` : v;
    if (normSent.includes(candidate)) return true;
  }
  return false;
}

const STAGE_LIST = [
  { key: "card", num: 1, label: "1. Xem thẻ từ" },
  { key: "meaning", num: 2, label: "2. Nhớ nghĩa" },
  { key: "type", num: 3, label: "3. Tự gõ từ" },
  { key: "cloze", num: 4, label: "4. Điền vào câu" },
  { key: "sentence", num: 5, label: "5. Đặt câu riêng" },
];

export function initSummitVocab(appBridge) {
  const root = document.getElementById("panel-summit-vocab");
  if (!root) return null;

  const ui = {
    view: "learn", // 'learn' | 'list'
    filterUnit: "ALL",
    filterStatus: "all", // 'all' | 'new' | 'learning' | 'review' | 'mastered' | 'weak' | 'due'
    filterDue: "all", // 'all' | 'today' | '3days' | 'unscheduled'
    selectedItemId: null,
    stage: "card", // 'card' | 'meaning' | 'type' | 'cloze' | 'sentence'
    showB2Example: false,
    mcqOptions: [],
    stageFeedback: null, // { ok: bool, msg: string }
    typeHintChars: 0,
    dueOnlyQueue: [],
  };

  const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  function getFilteredItems() {
    const all = getAllVocabItems();
    const now = Date.now();
    return all.filter((item) => {
      if (ui.filterUnit !== "ALL" && item.unitId !== ui.filterUnit) return false;
      const rec = getSrsRecord(item.id);

      if (ui.filterStatus === "weak" && rec.wrongCount === 0 && rec.lapses === 0) return false;
      else if (ui.filterStatus === "due" && !isSrsDue(rec, now)) return false;
      else if (
        ["new", "learning", "review", "mastered"].includes(ui.filterStatus) &&
        rec.status !== ui.filterStatus
      ) {
        return false;
      }

      if (ui.filterDue === "today" && !isSrsDue(rec, now)) return false;
      if (ui.filterDue === "3days" && !isSrsDueWithinDays(rec, 3, now)) return false;
      if (ui.filterDue === "unscheduled" && rec.dueAt !== null) return false;

      return true;
    });
  }

  function ensureActiveItem() {
    const items = getFilteredItems();
    const fallbackAll = getAllVocabItems();
    const pool = items.length ? items : fallbackAll;
    if (!pool.length) {
      ui.selectedItemId = null;
      return null;
    }
    const found = pool.find((it) => it.id === ui.selectedItemId) || pool[0];
    if (found.id !== ui.selectedItemId) {
      selectItem(found.id, false);
    }
    return found;
  }

  function buildMeaningOptions(targetItem) {
    const all = getAllVocabItems().filter((it) => it.id !== targetItem.id);
    const shuffled = all.slice().sort(() => Math.random() - 0.5);
    const picked = [targetItem, ...shuffled.slice(0, 3)].sort(() => Math.random() - 0.5);
    return picked;
  }

  function selectItem(itemId, resetStage = true) {
    ui.selectedItemId = itemId;
    ui.stageFeedback = null;
    ui.typeHintChars = 0;
    if (resetStage) {
      const rec = getSrsRecord(itemId);
      // If due for review and card was already seen, jump straight to active recall ("meaning")
      ui.stage = isSrsDue(rec) && rec.stages.card ? "meaning" : "card";
    }
    const item = getAllVocabItems().find((v) => v.id === itemId);
    if (item) {
      ui.mcqOptions = buildMeaningOptions(item);
      if (ui.stage === "card") {
        markVocabStageSeen(item.id, "card");
      }
    }
  }

  function setStage(stageKey) {
    ui.stage = stageKey;
    ui.stageFeedback = null;
    ui.typeHintChars = 0;
    const item = ensureActiveItem();
    if (item) {
      if (stageKey === "meaning") ui.mcqOptions = buildMeaningOptions(item);
      if (stageKey === "card") markVocabStageSeen(item.id, "card");
    }
    render();
  }

  function goToNextItem() {
    const pool = getFilteredItems();
    const list = pool.length ? pool : getAllVocabItems();
    if (!list.length) return;
    const idx = list.findIndex((it) => it.id === ui.selectedItemId);
    const next = list[(idx + 1) % list.length];
    selectItem(next.id, true);
    render();
  }

  function renderMaskedHint(term, visibleCount) {
    let shown = 0;
    let out = "";
    for (let i = 0; i < term.length; i++) {
      const ch = term[i];
      if (/\s/.test(ch)) out += "   ";
      else if (!/[a-zA-Z0-9]/.test(ch)) out += ch;
      else if (shown < visibleCount) {
        out += ch;
        shown++;
      } else {
        out += "_";
      }
    }
    return out;
  }

  function renderStageBody(item, rec, adaptive) {
    const useB2 = (adaptive.code === "b2" || ui.showB2Example) && item.exampleB2;
    const exampleEn = useB2 ? item.exampleB2 : item.exampleA2B1;
    const exampleVi = useB2 ? item.exampleB2Vi : item.exampleA2B1Vi;

    if (ui.stage === "card") {
      return `
        <div class="sm-vm-card-stage">
          <div class="sm-vm-term-row">
            <div>
              <h3 class="sm-vm-term">${escHtml(item.term)}</h3>
              <span class="sm-pos">${escHtml(item.pos)}</span>
              <span class="sm-badge">${escHtml(item.difficulty || "A2-B1")}</span>
            </div>
            <div class="st-ribbon__group">
              ${
                canSpeak
                  ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(item.term)}">🔊 Nghe phát âm</button>`
                  : `<span class="sm-muted-sm">Trình duyệt không hỗ trợ đọc giọng</span>`
              }
              <button type="button" class="st-ctrl" data-vm-action="toggle-b2">
                ${useB2 ? "Xem ví dụ A2–B1" : "Xem ví dụ nâng cao B1+"}
              </button>
            </div>
          </div>

          <div class="sm-vm-meaning-box">
            <span class="sm-label-xs">Nghĩa tiếng Việt</span>
            <strong>${escHtml(item.meaningVi)}</strong>
          </div>

          ${
            (item.collocations || []).length
              ? `
            <div class="sm-vm-block">
              <span class="sm-label-xs">Cụm hay đi kèm (Collocations)</span>
              <div class="sm-chip-wrap">
                ${item.collocations
                  .map(
                    (c) =>
                      `<button type="button" class="st-chip" data-vm-speak="${escHtml(c)}" title="Bấm để nghe phát âm cụm này"><span class="st-chip__en">${escHtml(c)}</span></button>`
                  )
                  .join("")}
              </div>
            </div>
          `
              : ""
          }

          <div class="sm-vm-block">
            <div class="sm-vocab-mini__top">
              <span class="sm-label-xs">Câu ví dụ (${useB2 ? "Mức B1+–B2" : "Mức A2–B1"})</span>
              ${
                canSpeak && exampleEn
                  ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(exampleEn)}">Nghe câu ví dụ</button>`
                  : ""
              }
            </div>
            <p class="sm-vm-example-en">${escHtml(exampleEn || "Chưa có câu ví dụ.")}</p>
            ${exampleVi ? `<p class="sm-muted-sm">${escHtml(exampleVi)}</p>` : ""}
          </div>

          <div class="sm-vm-meta-foot">
            <span class="sm-source-tag">Nguồn: ${escHtml(item.source || "Chưa ghi nguồn")}${item.note ? ` · ${escHtml(item.note)}` : ""}</span>
            <button type="button" class="st-ctrl st-ctrl--accent" data-vm-stage="meaning">Sang bước 2: Nhớ nghĩa →</button>
          </div>
        </div>
      `;
    }

    if (ui.stage === "meaning") {
      return `
        <div class="sm-vm-card-stage">
          <span class="sm-label-xs">Bước 2 · Chọn nghĩa tiếng Việt đúng cho cụm từ</span>
          <div class="sm-vm-term-row">
            <h3 class="sm-vm-term">${escHtml(item.term)} <span class="sm-pos">${escHtml(item.pos)}</span></h3>
            ${
              canSpeak
                ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(item.term)}">🔊 Nghe từ</button>`
                : ""
            }
          </div>
          <div class="vc-choices">
            ${ui.mcqOptions
              .map(
                (opt, i) => `
              <button type="button" class="vc-choice ${
                ui.stageFeedback
                  ? opt.id === item.id
                    ? "is-correct"
                    : "is-dimmed"
                  : ""
              }" data-vm-mcq="${escHtml(opt.id)}" ${ui.stageFeedback ? "disabled" : ""}>
                <span class="vc-choice__num">${i + 1}</span>
                <span class="vc-choice__text">${escHtml(opt.meaningVi)}</span>
              </button>
            `
              )
              .join("")}
          </div>
          ${renderStageFeedbackHtml("type", "Sang bước 3: Tự gõ từ →")}
        </div>
      `;
    }

    if (ui.stage === "type") {
      return `
        <div class="sm-vm-card-stage">
          <span class="sm-label-xs">Bước 3 · Tự gõ lại từ hoặc cụm tiếng Anh đúng chính tả</span>
          <div class="sm-vm-meaning-box">
            <strong>${escHtml(item.meaningVi)}</strong>
            <span class="sm-pos">${escHtml(item.pos)}</span>
          </div>
          ${
            ui.typeHintChars > 0
              ? `<div class="vc-type-hint">Gợi ý từng chữ: ${escHtml(renderMaskedHint(item.term, ui.typeHintChars))}</div>`
              : ""
          }
          <div class="vc-type-row">
            <input id="sm-vm-type-input" type="text" class="vc-type-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ cụm tiếng Anh tương ứng rồi nhấn Enter…">
            <button type="button" class="st-ctrl st-ctrl--hint" data-vm-action="type-hint">Gợi ý 1 chữ</button>
            ${
              canSpeak
                ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(item.term)}">🔊 Nghe</button>`
                : ""
            }
            <button type="button" class="st-ctrl st-ctrl--accent" data-vm-action="check-type">Kiểm tra</button>
          </div>
          ${renderStageFeedbackHtml("cloze", "Sang bước 4: Điền vào câu →")}
        </div>
      `;
    }

    if (ui.stage === "cloze") {
      const sentence = item.clozeSentence || `Use "${item.meaningVi}" here: ___ .`;
      return `
        <div class="sm-vm-card-stage">
          <span class="sm-label-xs">Bước 4 · Điền từ hoặc cụm đã học vào ngữ cảnh câu</span>
          <p class="sm-vm-cloze">${escHtml(sentence)}</p>
          <p class="sm-muted-sm">Gợi ý nghĩa tiếng Việt: <strong>${escHtml(item.meaningVi)}</strong> (${escHtml(item.pos)})</p>
          <div class="vc-type-row">
            <input id="sm-vm-cloze-input" type="text" class="vc-type-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Điền từ/cụm thích hợp vào chỗ trống ___…">
            <button type="button" class="st-ctrl st-ctrl--accent" data-vm-action="check-cloze">Kiểm tra</button>
          </div>
          ${renderStageFeedbackHtml("sentence", "Sang bước 5: Đặt câu của riêng bạn →")}
        </div>
      `;
    }

    // Stage 5: Personal Sentence Construction
    return `
      <div class="sm-vm-card-stage">
        <span class="sm-label-xs">Bước 5 · Đặt 1 câu tiếng Anh theo ngữ cảnh thực tế của bạn</span>
        <div class="sm-vm-term-row">
          <div>
            <strong class="sm-term">${escHtml(item.term)}</strong>
            <span class="sm-muted-sm"> — ${escHtml(item.meaningVi)}</span>
          </div>
          ${
            canSpeak
              ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(item.term)}">🔊 Nghe từ</button>`
              : ""
          }
        </div>
        <p class="sm-muted-sm">Hãy viết câu tối thiểu 5 từ có chứa <strong>${escHtml(item.term)}</strong> (hoặc dạng chia thì phù hợp). Đây là điều kiện bắt buộc cùng nhiều buổi ôn để từ đạt trạng thái <strong>Đã nắm</strong>.</p>
        <textarea id="sm-vm-sentence-input" class="sm-textarea" rows="3" placeholder="Ví dụ: I try to ${escHtml(item.term)} ..."></textarea>
        <div class="st-ribbon__group">
          <button type="button" class="st-ctrl st-ctrl--accent" data-vm-action="save-sentence">Lưu câu của tôi</button>
          <button type="button" class="st-ctrl" data-vm-action="next-item">Chuyển sang từ tiếp theo ›</button>
        </div>
        ${renderStageFeedbackHtml(null, "")}
        ${
          rec.userSentences.length
            ? `
          <div class="sm-vm-block">
            <span class="sm-label-xs">Các câu bạn đã đặt (${rec.userSentences.length})</span>
            <ul class="sm-sent-list">
              ${rec.userSentences
                .map(
                  (s) =>
                    `<li><span>${escHtml(s.text)}</span>${
                      canSpeak
                        ? `<button type="button" class="vc-preview-row__play" data-vm-speak="${escHtml(s.text)}">Nghe</button>`
                        : ""
                    }</li>`
                )
                .join("")}
            </ul>
          </div>
        `
            : ""
        }
      </div>
    `;
  }

  function renderStageFeedbackHtml(nextStageKey, nextLabel) {
    if (!ui.stageFeedback) return "";
    return `
      <div class="vc-feedback ${ui.stageFeedback.ok ? "is-ok" : "is-err"}">
        <div class="vc-feedback__text">${escHtml(ui.stageFeedback.msg)}</div>
        <div class="vc-feedback__acts">
          ${
            nextStageKey
              ? `<button type="button" class="st-ctrl st-ctrl--accent" data-vm-stage="${nextStageKey}">${escHtml(nextLabel)}</button>`
              : `<button type="button" class="st-ctrl st-ctrl--accent" data-vm-action="next-item">Từ tiếp theo ›</button>`
          }
        </div>
      </div>
    `;
  }

  function render() {
    const units = getAllUnits();
    const filtered = getFilteredItems();
    const activeItem = ensureActiveItem();
    const adaptive = getAdaptiveDifficultyState();
    const storageErr = getStorageError();
    const allVocab = getAllVocabItems();
    const weakCount = allVocab.filter((v) => {
      const r = getSrsRecord(v.id);
      return r.wrongCount > 0 || r.lapses > 0;
    }).length;
    const dueCount = allVocab.filter((v) => isSrsDue(getSrsRecord(v.id))).length;

    const activeRec = activeItem ? getSrsRecord(activeItem.id) : null;

    root.innerHTML = `
      <div class="st-ribbon">
        <div class="st-ribbon__group">
          <div class="st-seg" role="group" aria-label="Chế độ xem Vocabulary Master">
            <button type="button" class="${ui.view === "learn" ? "is-active" : ""}" data-vm-view="learn">Học 5 bước &amp; SRS</button>
            <button type="button" class="${ui.view === "list" ? "is-active" : ""}" data-vm-view="list">Danh sách &amp; Từ hay sai (${weakCount})</button>
          </div>

          <select id="sm-vm-filter-unit" class="st-select" aria-label="Lọc theo Unit">
            <option value="ALL" ${ui.filterUnit === "ALL" ? "selected" : ""}>Tất cả Unit</option>
            ${units
              .map(
                (u) =>
                  `<option value="${escHtml(u.id)}" ${ui.filterUnit === u.id ? "selected" : ""}>${escHtml(u.code)}</option>`
              )
              .join("")}
          </select>

          <select id="sm-vm-filter-status" class="st-select" aria-label="Lọc theo trạng thái">
            <option value="all" ${ui.filterStatus === "all" ? "selected" : ""}>Mọi trạng thái</option>
            <option value="due" ${ui.filterStatus === "due" ? "selected" : ""}>Đến hạn ôn (${dueCount})</option>
            <option value="weak" ${ui.filterStatus === "weak" ? "selected" : ""}>Hay sai (${weakCount})</option>
            <option value="new" ${ui.filterStatus === "new" ? "selected" : ""}>Chưa học</option>
            <option value="learning" ${ui.filterStatus === "learning" ? "selected" : ""}>Đang học</option>
            <option value="review" ${ui.filterStatus === "review" ? "selected" : ""}>Đang ôn SRS</option>
            <option value="mastered" ${ui.filterStatus === "mastered" ? "selected" : ""}>Đã nắm</option>
          </select>

          <select id="sm-vm-filter-due" class="st-select" aria-label="Lọc theo ngày đến hạn">
            <option value="all" ${ui.filterDue === "all" ? "selected" : ""}>Mọi hạn ôn</option>
            <option value="today" ${ui.filterDue === "today" ? "selected" : ""}>Đến hạn hôm nay</option>
            <option value="3days" ${ui.filterDue === "3days" ? "selected" : ""}>Trong 3 ngày tới</option>
            <option value="unscheduled" ${ui.filterDue === "unscheduled" ? "selected" : ""}>Chưa lên lịch</option>
          </select>
        </div>

        <div class="st-ribbon__group">
          <span class="sm-badge sm-badge--level">${filtered.length} từ khớp bộ lọc</span>
          <button type="button" class="st-ctrl" data-vm-action="open-audio">Giọng đọc ▾</button>
        </div>
      </div>

      <div class="sm-scroll">
        ${storageErr ? `<div class="sm-banner sm-banner--err">${escHtml(storageErr)}</div>` : ""}

        ${
          !filtered.length
            ? `
          <div class="sm-empty-state">
            <h4>Không có từ nào khớp bộ lọc hiện tại</h4>
            <p class="sm-muted-sm">Thử đặt lại bộ lọc sang "Mọi trạng thái" hoặc nhập thêm Unit mới ở Trang học theo Unit.</p>
            <button type="button" class="st-ctrl st-ctrl--accent" data-vm-action="reset-filters">Hiển thị tất cả từ</button>
          </div>
        `
            : ui.view === "learn" && activeItem && activeRec
              ? `
          <div class="sm-vm-layout">
            <!-- Left queue list -->
            <aside class="sm-vm-queue" aria-label="Danh sách từ đang học">
              ${filtered
                .map((it) => {
                  const r = getSrsRecord(it.id);
                  const due = isSrsDue(r);
                  return `
                    <button type="button" class="sm-vm-qitem ${it.id === activeItem.id ? "is-active" : ""}" data-vm-pick="${escHtml(it.id)}">
                      <span class="sm-vm-qitem__term">${escHtml(it.term)}</span>
                      <span class="sm-vm-qitem__meta">
                        ${r.status === "mastered" ? "✓ Đã nắm" : due ? "● Đến hạn" : r.wrongCount > 0 ? `! Sai ${r.wrongCount}` : r.status === "new" ? "Mới" : `Ôn ${r.repetitions}x`}
                      </span>
                    </button>
                  `;
                })
                .join("")}
            </aside>

            <!-- Right 5-stage active learning workspace -->
            <div class="sm-vm-main">
              <!-- SRS Mastery Transparency Strip (No manual "Đã nắm" bypass!) -->
              <div class="sm-srs-strip">
                <div class="sm-kicker-row">
                  <span class="sm-badge ${activeRec.status === "mastered" ? "sm-badge--ok" : activeRec.wrongCount > 0 ? "sm-badge--err" : "sm-badge--warn"}">
                    ${
                      activeRec.status === "mastered"
                        ? "✓ Đã nắm"
                        : activeRec.status === "review"
                          ? "Đang ôn ngắt quãng"
                          : activeRec.status === "learning"
                            ? "Đang học"
                            : "Chưa học"
                    }
                  </span>
                  <span class="sm-muted-sm">
                    Đúng liên tiếp: <strong>${activeRec.repetitions}/3</strong> ·
                    Số buổi ôn: <strong>${activeRec.sessionKeys.length}/2</strong> ·
                    Đặt câu: <strong>${activeRec.stages.sentence ? "✓" : "Chưa"}</strong> ·
                    Lịch: <strong>${formatDueBadge(activeRec)}</strong>
                  </span>
                </div>
                ${
                  activeRec.lastErrorNote
                    ? `<div class="sm-err-txt sm-muted-sm">Ghi chú lỗi gần nhất: ${escHtml(activeRec.lastErrorNote)}</div>`
                    : ""
                }
              </div>

              <!-- 5-Step Flow Stepper -->
              <div class="sm-stepper-bar" role="tablist" aria-label="Quy trình học từ vựng">
                ${STAGE_LIST.map((st) => {
                  const done = Boolean(activeRec.stages[st.key]);
                  return `
                    <button type="button" class="sm-step-btn ${ui.stage === st.key ? "is-active" : ""} ${done ? "is-done" : ""}" data-vm-stage="${st.key}">
                      ${done ? "✓ " : ""}${st.label}
                    </button>
                  `;
                }).join("")}
              </div>

              <!-- Stage Body -->
              <div class="sm-panel">
                ${renderStageBody(activeItem, activeRec, adaptive)}
              </div>
            </div>
          </div>
        `
              : `
          <!-- List & Weak Words Table View -->
          <div class="sm-table-wrap">
            ${filtered
              .map((it) => {
                const r = getSrsRecord(it.id);
                return `
                  <div class="sm-list-row">
                    <div class="sm-list-row__main">
                      <div class="sm-kicker-row">
                        <strong class="sm-term">${escHtml(it.term)}</strong>
                        <span class="sm-pos">${escHtml(it.pos)}</span>
                        <span class="sm-badge">${escHtml(it.unitCode)}</span>
                        ${r.wrongCount > 0 ? `<span class="sm-badge sm-badge--err">Sai ${r.wrongCount} lần</span>` : ""}
                        ${isSrsDue(r) ? `<span class="sm-badge sm-badge--warn">Đến hạn ôn</span>` : ""}
                        ${r.status === "mastered" ? `<span class="sm-badge sm-badge--ok">✓ Đã nắm</span>` : ""}
                      </div>
                      <div class="sm-meaning">${escHtml(it.meaningVi)}</div>
                      <div class="sm-source-tag">Lịch SRS: ${formatDueBadge(r)} · Chuỗi đúng: ${r.repetitions} · Khoảng cách: ${r.intervalDays} ngày · ${escHtml(it.source || "")}</div>
                    </div>
                    <div class="st-ribbon__group">
                      ${
                        canSpeak
                          ? `<button type="button" class="st-ctrl" data-vm-speak="${escHtml(it.term)}">🔊 Nghe</button>`
                          : ""
                      }
                      <button type="button" class="st-ctrl st-ctrl--accent" data-vm-drill="${escHtml(it.id)}">Ôn ngay →</button>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        `
        }
      </div>
    `;
  }

  function handleCheckType() {
    const item = ensureActiveItem();
    const input = root.querySelector("#sm-vm-type-input");
    if (!item || !input) return;
    const val = normalizeAns(input.value);
    if (!val) {
      input.focus();
      return;
    }
    const ok = val === normalizeAns(item.term);
    recordSrsReview(item.id, ok, "type");
    if (canSpeak) appBridge.speakText(item.term);
    ui.stageFeedback = ok
      ? { ok: true, msg: `Chính xác! "${item.term}" — khoảng cách ôn ngắt quãng đã được tăng lên.` }
      : { ok: false, msg: `Chưa đúng. Đáp án chuẩn: "${item.term}". Từ này đã được đưa lên ôn sớm hơn.` };
    render();
  }

  function handleCheckCloze() {
    const item = ensureActiveItem();
    const input = root.querySelector("#sm-vm-cloze-input");
    if (!item || !input) return;
    const val = normalizeAns(input.value);
    if (!val) {
      input.focus();
      return;
    }
    const accepted = [
      item.clozeAnswer || item.term,
      item.term,
      ...(item.clozeAccepted || []),
    ].map(normalizeAns);
    const ok = accepted.includes(val);
    recordSrsReview(item.id, ok, "cloze");
    if (canSpeak) appBridge.speakText(item.term);
    ui.stageFeedback = ok
      ? { ok: true, msg: `Chuẩn xác! Bạn đã điền đúng "${item.clozeAnswer || item.term}" vào ngữ cảnh câu.` }
      : { ok: false, msg: `Chưa khớp ngữ cảnh. Đáp án đúng: "${item.clozeAnswer || item.term}". Từ đã được hẹn ôn lại sớm.` };
    render();
  }

  function handleSaveSentence() {
    const item = ensureActiveItem();
    const ta = root.querySelector("#sm-vm-sentence-input");
    if (!item || !ta) return;
    const text = ta.value.replace(/\s+/g, " ").trim();
    const wordCount = text ? text.split(/\s+/).length : 0;
    if (wordCount < 5) {
      ui.stageFeedback = {
        ok: false,
        msg: "Hãy viết một câu đầy đủ ít nhất 5 từ để đưa cụm từ vào ngữ cảnh thật của bạn.",
      };
      render();
      return;
    }
    if (!checkSentenceContainsTerm(text, item.term)) {
      ui.stageFeedback = {
        ok: false,
        msg: `Câu của bạn chưa chứa cụm "${item.term}" (hoặc dạng chia động từ của nó). Hãy thử sửa lại nhé!`,
      };
      render();
      return;
    }
    const rec = saveUserVocabSentence(item.id, text);
    ui.stageFeedback = {
      ok: true,
      msg:
        rec?.status === "mastered"
          ? `Tuyệt vời! Bạn đã đạt đủ điều kiện và mở khóa trạng thái "Đã nắm" cho "${item.term}".`
          : `Đã lưu câu ví dụ cá nhân! Hãy tiếp tục ôn lại đúng hạn qua thêm buổi nữa để từ lên trạng thái "Đã nắm".`,
    };
    render();
  }

  root.addEventListener("click", (e) => {
    const speakBtn = e.target.closest("[data-vm-speak]");
    if (speakBtn) {
      appBridge.speakText(speakBtn.dataset.vmSpeak);
      return;
    }

    const viewBtn = e.target.closest("[data-vm-view]");
    if (viewBtn) {
      ui.view = viewBtn.dataset.vmView;
      render();
      return;
    }

    const pickBtn = e.target.closest("[data-vm-pick]");
    if (pickBtn) {
      selectItem(pickBtn.dataset.vmPick, true);
      render();
      return;
    }

    const drillBtn = e.target.closest("[data-vm-drill]");
    if (drillBtn) {
      ui.view = "learn";
      selectItem(drillBtn.dataset.vmDrill, false);
      ui.stage = "meaning";
      const item = getAllVocabItems().find((v) => v.id === drillBtn.dataset.vmDrill);
      if (item) ui.mcqOptions = buildMeaningOptions(item);
      render();
      return;
    }

    const stageBtn = e.target.closest("[data-vm-stage]");
    if (stageBtn) {
      setStage(stageBtn.dataset.vmStage);
      return;
    }

    const mcqBtn = e.target.closest("[data-vm-mcq]");
    if (mcqBtn) {
      const item = ensureActiveItem();
      if (!item || ui.stageFeedback) return;
      const ok = mcqBtn.dataset.vmMcq === item.id;
      recordSrsReview(item.id, ok, "meaning");
      if (canSpeak) appBridge.speakText(item.term);
      ui.stageFeedback = ok
        ? { ok: true, msg: `Đúng rồi! "${item.term}" = ${item.meaningVi}.` }
        : { ok: false, msg: `Nhầm một chút: "${item.term}" nghĩa là "${item.meaningVi}". Đã đưa từ này lên ôn lại sớm hơn.` };
      render();
      return;
    }

    const actBtn = e.target.closest("[data-vm-action]");
    if (!actBtn) return;
    const act = actBtn.dataset.vmAction;
    if (act === "open-audio") {
      appBridge.toggleAudioPopover(actBtn);
    } else if (act === "toggle-b2") {
      ui.showB2Example = !ui.showB2Example;
      render();
    } else if (act === "type-hint") {
      const item = ensureActiveItem();
      if (!item) return;
      const letters = (item.term.match(/[a-zA-Z0-9]/g) || []).length;
      if (ui.typeHintChars < Math.max(1, letters - 1)) {
        ui.typeHintChars++;
        render();
        root.querySelector("#sm-vm-type-input")?.focus();
      }
    } else if (act === "check-type") {
      handleCheckType();
    } else if (act === "check-cloze") {
      handleCheckCloze();
    } else if (act === "save-sentence") {
      handleSaveSentence();
    } else if (act === "next-item") {
      goToNextItem();
    } else if (act === "reset-filters") {
      ui.filterUnit = "ALL";
      ui.filterStatus = "all";
      ui.filterDue = "all";
      render();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "sm-vm-filter-unit") {
      ui.filterUnit = e.target.value;
      render();
    } else if (e.target.id === "sm-vm-filter-status") {
      ui.filterStatus = e.target.value;
      render();
    } else if (e.target.id === "sm-vm-filter-due") {
      ui.filterDue = e.target.value;
      render();
    }
  });

  root.addEventListener("keydown", (e) => {
    if (e.target.id === "sm-vm-type-input" && e.key === "Enter") {
      e.preventDefault();
      handleCheckType();
    } else if (e.target.id === "sm-vm-cloze-input" && e.key === "Enter") {
      e.preventDefault();
      handleCheckCloze();
    }
  });

  subscribeSummitStore(render);
  render();

  return {
    openWithOptions(opts = {}) {
      if (opts.unitId) ui.filterUnit = opts.unitId;
      if (opts.filterStatus) ui.filterStatus = opts.filterStatus;
      if (opts.filterDue) ui.filterDue = opts.filterDue;
      ui.view = opts.view || "learn";
      if (opts.itemId) {
        selectItem(opts.itemId, !opts.stage);
        if (opts.stage) ui.stage = opts.stage;
      } else {
        const items = getFilteredItems();
        if (items.length) {
          selectItem(items[0].id, true);
          if (opts.startDueSession) ui.stage = "meaning";
        }
      }
      render();
    },
    render,
  };
}
