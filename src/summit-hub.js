/**
 * 1. TRANG HỌC THEO UNIT (Summit 2 Unit Hub & Home Dashboard)
 * - Home strip: due words count, latest writing draft, adaptive A2-B1 -> B1+ level, smart "Học tiếp" CTA
 * - Unit & Lesson explorer showing Vocab, Grammar, Writing, and Practice Exams with source/notes
 * - JSON Unit importer with template loader & stable-ID merge (keeps progress & drafts)
 */

import {
  getAllUnits,
  getAllVocabItems,
  getAllExams,
  getDueVocabItems,
  getWeakVocabItems,
  getSrsRecord,
  getLatestWritingDraftSummary,
  getLastActivity,
  getAdaptiveDifficultyState,
  getStorageError,
  importUnitsFromJson,
  deleteCustomUnit,
  subscribeSummitStore,
} from "./summit-store.js";
import { SAMPLE_UNIT_JSON_TEMPLATE } from "./data/summit-seed.js";

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatShortTime(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return "";
  }
}

export function initSummitHub(appBridge) {
  const root = document.getElementById("panel-summit-hub");
  if (!root) return null;

  let selectedUnitId = null;
  let showJsonImporter = false;
  let importErrorMsg = "";

  function ensureSelectedUnit() {
    const units = getAllUnits();
    if (!units.length) {
      selectedUnitId = null;
      return null;
    }
    const found = units.find((u) => u.id === selectedUnitId) || units[0];
    selectedUnitId = found.id;
    return found;
  }

  function handleSmartContinue() {
    const due = getDueVocabItems();
    const last = getLastActivity();
    if (due.length > 0) {
      appBridge.openVocabMaster({ filterStatus: "due", startDueSession: true });
      return;
    }
    if (last?.type === "writing" && last.targetId) {
      appBridge.openWritingStudio(last.targetId);
      return;
    }
    if (last?.type === "exam") {
      appBridge.openExamCenter({ unitId: last.unitId });
      return;
    }
    const unit = ensureSelectedUnit();
    appBridge.openVocabMaster({ unitId: unit?.id || "ALL", startLearnSession: true });
  }

  function render() {
    const units = getAllUnits();
    const activeUnit = ensureSelectedUnit();
    const allVocab = getAllVocabItems();
    const dueItems = getDueVocabItems();
    const weakItems = getWeakVocabItems();
    const latestWriting = getLatestWritingDraftSummary();
    const adaptive = getAdaptiveDifficultyState();
    const storageErr = getStorageError();
    const lastAct = getLastActivity();

    const masteredCount = allVocab.filter((v) => getSrsRecord(v.id).status === "mastered").length;
    const activeExams = activeUnit
      ? getAllExams().filter((ex) => ex.unitId === activeUnit.id)
      : [];

    root.innerHTML = `
      <div class="sm-scroll">
        ${
          storageErr
            ? `<div class="sm-banner sm-banner--err" role="alert">${escHtml(storageErr)}</div>`
            : ""
        }

        <!-- Home Summary Dashboard -->
        <div class="sm-home-hero">
          <div class="sm-home-hero__main">
            <div class="sm-kicker-row">
              <span class="sm-badge sm-badge--level">${escHtml(adaptive.label)}</span>
              <span class="sm-muted-sm">${escHtml(adaptive.hintVi)}</span>
            </div>
            <h3 class="sm-h3">Lộ trình tự học theo Unit · Từ vựng → Viết → Luyện đề</h3>
            <div class="sm-home-actions">
              <button type="button" class="st-ctrl st-ctrl--accent sm-btn-lg" data-hub-action="continue">
                Học tiếp ${dueItems.length > 0 ? `(${dueItems.length} từ đến hạn ôn)` : lastAct ? `· ${escHtml(lastAct.label.slice(0, 26))}` : ""}
              </button>
              <button type="button" class="st-ctrl" data-hub-action="toggle-import">
                ${showJsonImporter ? "Đóng nhập Unit JSON" : "+ Nhập Unit từ JSON"}
              </button>
            </div>
          </div>

          <div class="sm-home-cards">
            <button type="button" class="sm-kpi-card" data-hub-action="go-due">
              <span class="sm-kpi-card__label">Từ đến hạn ôn</span>
              <strong class="sm-kpi-card__val ${dueItems.length > 0 ? "is-accent" : ""}">${dueItems.length}</strong>
              <span class="sm-kpi-card__sub">${masteredCount}/${allVocab.length} đã nắm · ${weakItems.length} hay sai</span>
            </button>

            <button type="button" class="sm-kpi-card" data-hub-action="go-latest-writing">
              <span class="sm-kpi-card__label">Bài viết gần nhất</span>
              <strong class="sm-kpi-card__val sm-kpi-card__val--text">
                ${latestWriting ? escHtml(latestWriting.prompt.titleVi) : "Chưa có nháp bài viết"}
              </strong>
              <span class="sm-kpi-card__sub">
                ${
                  latestWriting
                    ? `${latestWriting.wordCount} từ · ${latestWriting.versionCount} phiên bản · ${formatShortTime(latestWriting.record.updatedAt)}`
                    : "Bấm để bắt đầu bước phân tích đề"
                }
              </span>
            </button>
          </div>
        </div>

        <!-- JSON Unit Importer Drawer (Inline expandable) -->
        ${
          showJsonImporter
            ? `
          <div class="sm-panel sm-import-panel">
            <div class="sm-panel__head">
              <div>
                <strong>Nhập dữ liệu Unit từ JSON</strong>
                <p class="sm-muted-sm">Cập nhật cùng <code>id</code> sẽ giữ nguyên toàn bộ tiến độ SRS, câu đặt và bài viết cũ của bạn.</p>
              </div>
              <div class="st-ribbon__group">
                <button type="button" class="st-ctrl" data-hub-action="load-unit-template">Điền JSON mẫu</button>
                <input type="file" id="sm-unit-file-input" accept=".json,application/json" hidden>
                <button type="button" class="st-ctrl" data-hub-action="upload-unit-file">Tải file .json</button>
              </div>
            </div>
            ${importErrorMsg ? `<div class="sm-banner sm-banner--err">${escHtml(importErrorMsg)}</div>` : ""}
            <textarea id="sm-unit-json-input" class="sm-textarea is-mono" rows="7" placeholder="Dán đối tượng hoặc mảng Unit JSON theo cấu trúc mẫu vào đây…"></textarea>
            <div class="st-ribbon__group">
              <button type="button" class="st-ctrl st-ctrl--accent" data-hub-action="submit-unit-json">Lưu Unit vào lộ trình</button>
              <button type="button" class="st-ctrl" data-hub-action="toggle-import">Đóng</button>
            </div>
          </div>
        `
            : ""
        }

        <!-- Unit Selector Strip -->
        <div class="sm-unit-strip" role="tablist" aria-label="Danh sách Unit">
          ${units
            .map((u) => {
              const uVocab = u.vocab || [];
              const uMastered = uVocab.filter((v) => getSrsRecord(v.id).status === "mastered").length;
              const isSelected = activeUnit && u.id === activeUnit.id;
              return `
                <div class="sm-unit-pill ${isSelected ? "is-active" : ""}">
                  <button type="button" class="sm-unit-pill__btn" data-select-unit="${escHtml(u.id)}">
                    <span class="sm-unit-pill__top">
                      <strong>${escHtml(u.code)}</strong>
                      <span class="sm-badge ${u.isSample ? "sm-badge--sample" : "sm-badge--custom"}">${escHtml(u.originLabel || (u.isSample ? "Bài mẫu" : "Tự nhập"))}</span>
                    </span>
                    <span class="sm-unit-pill__title">${escHtml(u.title)}</span>
                    <span class="sm-unit-pill__meta">${uMastered}/${uVocab.length} từ đã nắm · ${(u.writingPrompts || []).length} đề viết</span>
                  </button>
                  ${
                    !u.isSample
                      ? `<button type="button" class="sm-unit-pill__del" data-delete-unit="${escHtml(u.id)}" title="Xóa Unit tự nhập" aria-label="Xóa ${escHtml(u.title)}">×</button>`
                      : ""
                  }
                </div>
              `;
            })
            .join("")}
        </div>

        <!-- Active Unit Full Content View -->
        ${
          activeUnit
            ? `
          <div class="sm-unit-detail">
            <div class="sm-unit-detail__head">
              <div>
                <div class="sm-kicker-row">
                  <span class="sm-badge ${activeUnit.isSample ? "sm-badge--sample" : "sm-badge--custom"}">${escHtml(activeUnit.originLabel || "Bài mẫu")}</span>
                  <span class="sm-badge">${escHtml(activeUnit.level || "A2–B1")}</span>
                  <span class="sm-source-tag">Nguồn: ${escHtml(activeUnit.source || "Chưa ghi nguồn")}</span>
                </div>
                <h4 class="sm-h4">${escHtml(activeUnit.code)}: ${escHtml(activeUnit.title)}</h4>
                ${activeUnit.note ? `<p class="sm-muted-sm">${escHtml(activeUnit.note)}</p>` : ""}
              </div>
              <div class="st-ribbon__group">
                <button type="button" class="st-ctrl st-ctrl--accent" data-hub-action="learn-unit-vocab">Học từ Unit này</button>
                <button type="button" class="st-ctrl" data-hub-action="exam-unit">Ôn tập Unit này</button>
              </div>
            </div>

            <!-- Lessons -->
            ${
              (activeUnit.lessons || []).length
                ? `
              <div class="sm-section-block">
                <div class="sm-section-title">Các bài học (Lessons)</div>
                <div class="sm-lesson-grid">
                  ${activeUnit.lessons
                    .map(
                      (les) => `
                    <div class="sm-mini-card">
                      <div class="sm-kicker-row">
                        <strong>${escHtml(les.code)} · ${escHtml(les.title)}</strong>
                      </div>
                      <p class="sm-muted-sm">${escHtml(les.goalVi)}</p>
                      <span class="sm-source-tag">${escHtml(les.source || "")}${les.note ? ` · ${escHtml(les.note)}` : ""}</span>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              </div>
            `
                : ""
            }

            <!-- Vocab Preview in Unit -->
            <div class="sm-section-block">
              <div class="sm-section-head">
                <span class="sm-section-title">Từ &amp; cụm từ trọng tâm (${(activeUnit.vocab || []).length})</span>
                <button type="button" class="st-ctrl" data-hub-action="learn-unit-vocab">Mở Vocabulary Master →</button>
              </div>
              <div class="sm-vocab-grid">
                ${(activeUnit.vocab || [])
                  .map((v) => {
                    const rec = getSrsRecord(v.id);
                    const statusMap = {
                      new: ["Chưa học", ""],
                      learning: ["Đang học", "sm-badge--warn"],
                      review: ["Đang ôn", "sm-badge--info"],
                      mastered: ["Đã nắm", "sm-badge--ok"],
                    };
                    const [stLabel, stCls] = statusMap[rec.status] || statusMap.new;
                    const showB2 = adaptive.code === "b2" && v.exampleB2;
                    return `
                      <div class="sm-mini-card sm-vocab-mini">
                        <div class="sm-vocab-mini__top">
                          <div>
                            <strong class="sm-term">${escHtml(v.term)}</strong>
                            <span class="sm-pos">${escHtml(v.pos)}</span>
                          </div>
                          <div class="st-ribbon__group">
                            <span class="sm-badge ${stCls}">${stLabel}</span>
                            <button type="button" class="st-ctrl sm-icon-btn" data-speak-text="${escHtml(v.term)}" title="Nghe phát âm ${escHtml(v.term)}">Nghe</button>
                          </div>
                        </div>
                        <div class="sm-meaning">${escHtml(v.meaningVi)}</div>
                        <div class="sm-example">"${escHtml(showB2 ? v.exampleB2 : v.exampleA2B1)}"</div>
                        <div class="sm-source-tag">${escHtml(v.source || "")}</div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>

            <!-- Grammar Points -->
            <div class="sm-section-block">
              <div class="sm-section-title">Ngữ pháp trọng tâm (${(activeUnit.grammar || []).length})</div>
              <div class="sm-grammar-list">
                ${(activeUnit.grammar || [])
                  .map(
                    (g) => `
                  <div class="sm-mini-card">
                    <div class="sm-kicker-row">
                      <strong>${escHtml(g.title)}</strong>
                      <span class="sm-source-tag">${escHtml(g.source || "")}</span>
                    </div>
                    ${g.formula ? `<div class="sm-formula">${escHtml(g.formula)}</div>` : ""}
                    <p class="sm-body-sm">${escHtml(g.explanationVi)}</p>
                    ${
                      g.commonMistake
                        ? `<div class="sm-compare-row"><span class="sm-err-txt">✗ ${escHtml(g.commonMistake)}</span><span class="sm-ok-txt">✓ ${escHtml(g.correctForm)}</span></div>`
                        : ""
                    }
                    <div class="sm-example">Ví dụ: ${escHtml(adaptive.code === "b2" && g.exampleB2 ? g.exampleB2 : g.exampleA2B1)}</div>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </div>

            <!-- Writing Prompts & Practice Exams -->
            <div class="sm-two-col">
              <div class="sm-section-block">
                <div class="sm-section-title">Bài viết của Unit (${(activeUnit.writingPrompts || []).length})</div>
                <div class="sm-stack">
                  ${(activeUnit.writingPrompts || [])
                    .map(
                      (wp) => `
                    <div class="sm-mini-card">
                      <div class="sm-vocab-mini__top">
                        <span class="sm-badge">${escHtml(wp.typeLabel)}</span>
                        <button type="button" class="st-ctrl st-ctrl--accent" data-open-writing="${escHtml(wp.id)}">Luyện viết →</button>
                      </div>
                      <strong>${escHtml(wp.titleVi)}</strong>
                      <p class="sm-muted-sm">${escHtml(wp.promptVi)}</p>
                      <span class="sm-source-tag">${escHtml(wp.source || "")}</span>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              </div>

              <div class="sm-section-block">
                <div class="sm-section-title">Bài ôn tập &amp; Đề luyện (${activeExams.length})</div>
                <div class="sm-stack">
                  ${
                    activeExams.length
                      ? activeExams
                          .map(
                            (ex) => `
                        <div class="sm-mini-card">
                          <div class="sm-vocab-mini__top">
                            <span class="sm-badge ${ex.origin === "sample" ? "sm-badge--sample" : "sm-badge--custom"}">${escHtml(ex.originLabel || "Đề tự soạn")}</span>
                            <button type="button" class="st-ctrl st-ctrl--accent" data-open-exam="${escHtml(ex.id)}">Làm bài →</button>
                          </div>
                          <strong>${escHtml(ex.title)}</strong>
                          <p class="sm-muted-sm">${(ex.questions || []).length} câu hỏi · Thời lượng thi ${ex.durationMinutes} phút</p>
                          <span class="sm-source-tag">${escHtml(ex.source || "")}</span>
                        </div>
                      `
                          )
                          .join("")
                      : `<div class="sm-mini-card"><p class="sm-muted-sm">Chưa có đề riêng cho Unit này. Bạn có thể tạo đề ôn theo Unit hoặc nhập đề FE JSON tại tab <strong>Ôn tập &amp; Luyện đề</strong>.</p><button type="button" class="st-ctrl" data-hub-action="exam-unit">Mở Ôn tập &amp; Luyện đề</button></div>`
                  }
                </div>
              </div>
            </div>
          </div>
        `
            : `<div class="sm-empty-state"><p>Chưa có Unit nào. Nhấn "+ Nhập Unit từ JSON" để thêm bài học đầu tiên.</p></div>`
        }
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const speakBtn = e.target.closest("[data-speak-text]");
    if (speakBtn) {
      appBridge.speakText(speakBtn.dataset.speakText);
      return;
    }

    const selUnitBtn = e.target.closest("[data-select-unit]");
    if (selUnitBtn) {
      selectedUnitId = selUnitBtn.dataset.selectUnit;
      render();
      return;
    }

    const delUnitBtn = e.target.closest("[data-delete-unit]");
    if (delUnitBtn) {
      deleteCustomUnit(delUnitBtn.dataset.deleteUnit);
      appBridge.showToast("Đã xóa Unit tự nhập (tiến độ cũ vẫn được bảo toàn theo ID).");
      return;
    }

    const openWrBtn = e.target.closest("[data-open-writing]");
    if (openWrBtn) {
      appBridge.openWritingStudio(openWrBtn.dataset.openWriting);
      return;
    }

    const openExBtn = e.target.closest("[data-open-exam]");
    if (openExBtn) {
      appBridge.openExamCenter({ examId: openExBtn.dataset.openExam });
      return;
    }

    const actBtn = e.target.closest("[data-hub-action]");
    if (!actBtn) return;
    const act = actBtn.dataset.hubAction;

    if (act === "continue") {
      handleSmartContinue();
    } else if (act === "go-due") {
      const due = getDueVocabItems();
      appBridge.openVocabMaster({
        filterStatus: due.length > 0 ? "due" : "all",
        startDueSession: due.length > 0,
      });
    } else if (act === "go-latest-writing") {
      const latest = getLatestWritingDraftSummary();
      appBridge.openWritingStudio(latest?.prompt?.id || null);
    } else if (act === "learn-unit-vocab") {
      appBridge.openVocabMaster({ unitId: selectedUnitId || "ALL", startLearnSession: true });
    } else if (act === "exam-unit") {
      appBridge.openExamCenter({ unitId: selectedUnitId, sourceMode: "unit" });
    } else if (act === "toggle-import") {
      showJsonImporter = !showJsonImporter;
      importErrorMsg = "";
      render();
    } else if (act === "load-unit-template") {
      const ta = root.querySelector("#sm-unit-json-input");
      if (ta) ta.value = JSON.stringify(SAMPLE_UNIT_JSON_TEMPLATE, null, 2);
    } else if (act === "upload-unit-file") {
      root.querySelector("#sm-unit-file-input")?.click();
    } else if (act === "submit-unit-json") {
      const ta = root.querySelector("#sm-unit-json-input");
      try {
        const added = importUnitsFromJson(ta?.value || "");
        importErrorMsg = "";
        showJsonImporter = false;
        selectedUnitId = added[0].id;
        appBridge.showToast(`Đã nhập ${added.length} Unit thành công (giữ nguyên tiến độ cũ theo ID).`);
        render();
      } catch (err) {
        importErrorMsg = `JSON chưa hợp lệ: ${err.message || "kiểm tra dấu ngoặc và trường bắt buộc."}`;
        render();
      }
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "sm-unit-file-input") {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const ta = root.querySelector("#sm-unit-json-input");
        if (ta) ta.value = String(reader.result || "");
        appBridge.showToast(`Đã nạp tệp "${file.name}" — nhấn Lưu Unit để nhập.`);
      };
      reader.readAsText(file, "utf-8");
      e.target.value = "";
    }
  });

  subscribeSummitStore(render);
  render();

  return {
    focusUnit(unitId) {
      if (unitId) selectedUnitId = unitId;
      render();
    },
    render,
  };
}
