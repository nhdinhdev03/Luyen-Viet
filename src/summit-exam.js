/**
 * 4. ÔN TẬP VÀ LUYỆN ĐỀ (Practice & Timed Exam Engine)
 * - Sources: "Ôn theo Unit" | "Ôn lỗi hay sai" | "Làm đề tổng hợp"
 * - Modes: "Chế độ luyện" (instant Vietnamese explanation) | "Chế độ thi" (timer + hold answers + auto-save in progress)
 * - Question types: MCQ vocab, Fill-in-blank, Error correction, Reading comprehension, Short Writing
 *   (Listening ONLY rendered when a valid audioUrl is attached!)
 * - Post-submit review: wrong items, Vietnamese reasons, related Unit link, 1-click "Đưa vào hàng đợi ôn" (SRS)
 * - Clear origin badges ("Đề tự soạn · Bài mẫu" vs "Đề bạn nhập") + JSON FE Exam Importer
 */

import {
  getAllUnits,
  getAllExams,
  getAllQuestions,
  getWeakVocabItems,
  getWeakQuestionIds,
  getActiveExamSession,
  saveActiveExamSession,
  clearActiveExamSession,
  recordExamResult,
  requeueVocabFromError,
  addWeakQuestionId,
  removeWeakQuestionId,
  importExamFromJson,
  deleteCustomExam,
  getExamHistory,
  isValidAudioUrl,
  getStorageError,
  subscribeSummitStore,
} from "./summit-store.js";
import { SAMPLE_EXAM_JSON_TEMPLATE } from "./data/summit-seed.js";

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normAnswer(s) {
  return String(s || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

const TYPE_LABELS = {
  mcq: "Trắc nghiệm từ vựng",
  fill: "Điền từ",
  error_correction: "Sửa câu",
  reading: "Đọc hiểu",
  writing: "Viết ngắn",
  listening: "Nghe hiểu",
};

export function initSummitExam(appBridge) {
  const root = document.getElementById("panel-summit-exam");
  if (!root) return null;

  const ui = {
    sourceMode: "exam", // 'unit' | 'weak' | 'exam'
    runMode: "practice", // 'practice' | 'timed'
    selectedUnitId: null,
    selectedExamId: null,
    showExamImporter: false,
    importError: "",
    activeAttempt: null, // { id, title, originLabel, unitId, examId, mode, questions, answers, checkedIds, remainingSec, submitted, queuedIds }
  };

  let timerHandle = null;

  function stopTimer() {
    clearInterval(timerHandle);
    timerHandle = null;
  }

  function startTimerIfNeeded() {
    stopTimer();
    const att = ui.activeAttempt;
    if (!att || att.mode !== "timed" || att.submitted) return;
    timerHandle = setInterval(() => {
      if (!ui.activeAttempt || ui.activeAttempt.submitted) {
        stopTimer();
        return;
      }
      ui.activeAttempt.remainingSec = Math.max(0, (ui.activeAttempt.remainingSec || 0) - 1);
      const clockEl = root.querySelector("#sm-exam-clock");
      if (clockEl) clockEl.textContent = formatTimer(ui.activeAttempt.remainingSec);
      if (ui.activeAttempt.remainingSec % 5 === 0) {
        saveActiveExamSession(ui.activeAttempt);
      }
      if (ui.activeAttempt.remainingSec <= 0) {
        stopTimer();
        submitActiveAttempt(true);
      }
    }, 1000);
  }

  function evaluateQuestion(q, rawAnswer) {
    if (q.type === "writing") {
      const wc = String(rawAnswer || "").trim().split(/\s+/).filter(Boolean).length;
      return { objective: false, answered: wc >= 10, correct: wc >= 10 };
    }
    const given = normAnswer(rawAnswer);
    if (!given) return { objective: true, answered: false, correct: false };
    const accepted = [q.answer, ...(q.acceptedAnswers || [])].filter(Boolean).map(normAnswer);
    // For error_correction also accept omitting trailing period if identical
    const givenNoDot = given.replace(/[.!?]+$/, "");
    const ok = accepted.some((a) => a === given || a.replace(/[.!?]+$/, "") === givenNoDot);
    return { objective: true, answered: true, correct: ok };
  }

  function buildDynamicWeakQuestions() {
    const allQs = getAllQuestions();
    const weakQIds = new Set(getWeakQuestionIds());
    const weakVocab = getWeakVocabItems();
    const weakVocabIds = new Set(weakVocab.map((v) => v.id));

    const picked = [];
    const seen = new Set();

    allQs.forEach((q) => {
      const isWeakQ =
        weakQIds.has(q.id) || (q.relatedVocabIds || []).some((vid) => weakVocabIds.has(vid));
      if (isWeakQ && !seen.has(q.id)) {
        seen.add(q.id);
        picked.push(q);
      }
    });

    // Dynamically generate fill questions for weak vocab items that have no static exam question yet
    weakVocab.forEach((v) => {
      const hasStatic = picked.some((q) => (q.relatedVocabIds || []).includes(v.id));
      if (!hasStatic && v.clozeSentence) {
        picked.push({
          id: `dyn-weak-${v.id}`,
          unitId: v.unitId,
          lessonId: v.lessonId,
          relatedVocabIds: [v.id],
          type: "fill",
          prompt: `Ôn từ hay sai · Điền cụm mang nghĩa "${v.meaningVi}":\n${v.clozeSentence}`,
          answer: v.clozeAnswer || v.term,
          acceptedAnswers: v.clozeAccepted || [v.term],
          explanationVi: `"${v.term}" (${v.pos}) = ${v.meaningVi}. Ví dụ: ${v.exampleA2B1}`,
          source: v.source || "Tự tạo từ danh sách hay sai",
        });
      }
    });

    return picked;
  }

  function startSession() {
    let title = "";
    let originLabel = "Đề tự soạn · Bài mẫu";
    let unitId = null;
    let examId = null;
    let durationMinutes = 20;
    let questions = [];

    if (ui.sourceMode === "exam") {
      const exams = getAllExams();
      const exam = exams.find((e) => e.id === ui.selectedExamId) || exams[0];
      if (!exam) {
        appBridge.showToast("Chưa có đề tổng hợp nào.");
        return;
      }
      title = exam.title;
      originLabel = exam.originLabel || (exam.origin === "sample" ? "Đề tự soạn · Bài mẫu" : "Đề bạn nhập");
      unitId = exam.unitId;
      examId = exam.id;
      durationMinutes = exam.durationMinutes || 20;
      questions = (exam.questions || []).filter(
        (q) => q.type !== "listening" || isValidAudioUrl(q.audioUrl)
      );
    } else if (ui.sourceMode === "unit") {
      const units = getAllUnits();
      const unit = units.find((u) => u.id === ui.selectedUnitId) || units[0];
      if (!unit) return;
      title = `Ôn theo ${unit.code}: ${unit.title}`;
      originLabel = unit.originLabel || (unit.isSample ? "Bài mẫu" : "Tài liệu bạn nhập");
      unitId = unit.id;
      questions = getAllQuestions().filter((q) => q.unitId === unit.id);
      if (!questions.length && (unit.vocab || []).length) {
        questions = unit.vocab.map((v) => ({
          id: `unit-dyn-${v.id}`,
          unitId: unit.id,
          lessonId: v.lessonId,
          relatedVocabIds: [v.id],
          type: "fill",
          prompt: `Điền cụm từ mang nghĩa "${v.meaningVi}":\n${v.clozeSentence || "___"}`,
          answer: v.clozeAnswer || v.term,
          acceptedAnswers: v.clozeAccepted || [v.term],
          explanationVi: `"${v.term}" = ${v.meaningVi}.`,
          source: v.source || unit.source,
        }));
      }
      durationMinutes = Math.max(10, questions.length * 2);
    } else {
      questions = buildDynamicWeakQuestions();
      if (!questions.length) {
        appBridge.showToast("Bạn chưa có lỗi sai nào cần ôn — tuyệt vời! Hãy thử Ôn theo Unit hoặc Làm đề tổng hợp.");
        return;
      }
      title = `Ôn lỗi hay sai (${questions.length} câu)`;
      originLabel = "Tổng hợp từ lỗi của bạn";
      durationMinutes = Math.max(10, questions.length * 2);
    }

    ui.activeAttempt = {
      id: `att-${Date.now()}`,
      title,
      originLabel,
      unitId,
      examId,
      mode: ui.runMode,
      questions,
      answers: {},
      checkedIds: {},
      remainingSec: durationMinutes * 60,
      submitted: false,
      queuedIds: {},
      startedAt: Date.now(),
    };

    if (ui.runMode === "timed") {
      saveActiveExamSession(ui.activeAttempt);
      startTimerIfNeeded();
    } else {
      clearActiveExamSession();
    }
    render();
  }

  function submitActiveAttempt(timedOut = false) {
    const att = ui.activeAttempt;
    if (!att || att.submitted) return;
    stopTimer();
    att.submitted = true;

    let totalObj = 0;
    let correctObj = 0;
    const wrongQuestionIds = [];

    att.questions.forEach((q) => {
      const res = evaluateQuestion(q, att.answers[q.id]);
      if (res.objective) {
        totalObj++;
        if (res.correct) {
          correctObj++;
          removeWeakQuestionId(q.id);
        } else {
          wrongQuestionIds.push(q.id);
        }
      }
    });

    const scorePct = totalObj ? Math.round((correctObj / totalObj) * 100) : 100;
    clearActiveExamSession();

    recordExamResult({
      id: att.id,
      examId: att.examId,
      unitId: att.unitId,
      title: att.title,
      mode: att.mode,
      scorePct,
      correctCount: correctObj,
      totalObjective: totalObj,
      wrongQuestionIds,
      completedAt: Date.now(),
    });

    if (timedOut) {
      appBridge.showToast("Hết giờ làm bài — hệ thống đã tự nộp và chấm điểm!");
    } else {
      appBridge.showToast(`Đã nộp bài: đúng ${correctObj}/${totalObj} câu khách quan (${scorePct}%).`);
    }
    render();
  }

  function renderQuestionCard(q, idx, att) {
    const ans = att.answers[q.id] || "";
    const showSolution = att.submitted || (att.mode === "practice" && Boolean(att.checkedIds[q.id]));
    const evalRes = showSolution ? evaluateQuestion(q, ans) : null;
    const disabled = att.submitted || (att.mode === "practice" && Boolean(att.checkedIds[q.id]));
    const isQueued = Boolean(att.queuedIds[q.id]);

    let bodyHtml = "";
    if (q.type === "reading" && q.passage) {
      bodyHtml += `
        <div class="sm-passage">
          ${q.passageTitle ? `<strong>${escHtml(q.passageTitle)}</strong>` : ""}
          <p>${escHtml(q.passage)}</p>
        </div>
      `;
    }

    if (q.type === "listening" && isValidAudioUrl(q.audioUrl)) {
      bodyHtml += `<audio controls preload="none" src="${escHtml(q.audioUrl)}" class="sm-audio-el"></audio>`;
    }

    if (q.type === "error_correction" && q.brokenSentence) {
      bodyHtml += `<div class="sm-broken-sent">Câu cần sửa: <strong>${escHtml(q.brokenSentence)}</strong></div>`;
    }

    if ((q.type === "mcq" || q.type === "reading" || q.type === "listening") && Array.isArray(q.options)) {
      bodyHtml += `
        <div class="vc-choices">
          ${q.options
            .map((opt, oIdx) => {
              const selected = ans === opt;
              let cls = "vc-choice";
              if (showSolution) {
                if (normAnswer(opt) === normAnswer(q.answer)) cls += " is-correct";
                else if (selected) cls += " is-wrong";
                else cls += " is-dimmed";
              } else if (selected) {
                cls += " sm-choice-selected";
              }
              return `
                <button type="button" class="${cls}" data-ex-pick="${escHtml(q.id)}" data-ex-opt="${escHtml(opt)}" ${disabled ? "disabled" : ""}>
                  <span class="vc-choice__num">${String.fromCharCode(65 + oIdx)}</span>
                  <span class="vc-choice__text">${escHtml(opt)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;
    } else if (q.type === "writing") {
      bodyHtml += `
        <textarea class="sm-textarea" rows="4" data-ex-input="${escHtml(q.id)}" placeholder="Viết câu trả lời tiếng Anh của bạn tại đây…" ${disabled ? "disabled" : ""}>${escHtml(ans)}</textarea>
      `;
    } else {
      bodyHtml += `
        <input type="text" class="vc-type-input sm-full-input" data-ex-input="${escHtml(q.id)}" value="${escHtml(ans)}" autocomplete="off" spellcheck="false" placeholder="${q.type === "error_correction" ? "Nhập câu đã sửa hoàn chỉnh…" : "Nhập đáp án của bạn…"}" ${disabled ? "disabled" : ""}>
      `;
    }

    return `
      <div class="sm-panel sm-q-card ${showSolution && evalRes?.objective ? (evalRes.correct ? "is-q-ok" : "is-q-err") : ""}">
        <div class="sm-vocab-mini__top">
          <div class="sm-kicker-row">
            <span class="sm-badge">Câu ${idx + 1} · ${escHtml(TYPE_LABELS[q.type] || q.type)}</span>
            <span class="sm-source-tag">${escHtml(q.source || "")}</span>
          </div>
          ${
            att.mode === "practice" && !showSolution
              ? `<button type="button" class="st-ctrl st-ctrl--accent" data-ex-check="${escHtml(q.id)}">Kiểm tra câu này</button>`
              : ""
          }
        </div>

        <p class="sm-q-prompt">${escHtml(q.prompt).replace(/\n/g, "<br>")}</p>
        ${bodyHtml}

        ${
          showSolution
            ? `
          <div class="sm-q-review ${evalRes?.objective && !evalRes.correct ? "is-err" : "is-ok"}">
            <div>
              ${
                q.type === "writing"
                  ? `<strong>Đáp án tham khảo:</strong> ${escHtml(q.referenceAnswer || "")}`
                  : evalRes.correct
                    ? `<strong>✓ Chính xác!</strong> Đáp án: <code>${escHtml(q.answer)}</code>`
                    : `<strong>✗ Chưa đúng.</strong> Đáp án của bạn: <em>${escHtml(ans || "(bỏ trống)")}</em> · Đáp án chuẩn: <code>${escHtml(q.answer)}</code>`
              }
              <div class="sm-body-sm"><strong>Giải thích:</strong> ${escHtml(q.explanationVi || "")}</div>
            </div>

            <div class="st-ribbon__group">
              ${
                q.unitId
                  ? `<button type="button" class="st-ctrl" data-ex-goto-unit="${escHtml(q.unitId)}">Xem bài học liên quan</button>`
                  : ""
              }
              ${
                (q.relatedVocabIds?.length || (evalRes?.objective && !evalRes.correct))
                  ? `<button type="button" class="st-ctrl ${isQueued ? "vc-ctrl-on" : "st-ctrl--accent"}" data-ex-requeue="${escHtml(q.id)}" ${isQueued ? "disabled" : ""}>${isQueued ? "✓ Đã đưa vào hàng đợi ôn" : "+ Đưa vào hàng đợi ôn"}</button>`
                  : ""
              }
            </div>
          </div>
        `
            : ""
        }
      </div>
    `;
  }

  function render() {
    const units = getAllUnits();
    const exams = getAllExams();
    const savedActive = !ui.activeAttempt ? getActiveExamSession() : null;
    const history = getExamHistory();
    const weakQs = buildDynamicWeakQuestions();
    const storageErr = getStorageError();

    if (!ui.selectedUnitId && units.length) ui.selectedUnitId = units[0].id;
    if (!ui.selectedExamId && exams.length) ui.selectedExamId = exams[0].id;

    // Active attempt view
    if (ui.activeAttempt) {
      const att = ui.activeAttempt;
      let totalObj = 0;
      let correctObj = 0;
      const wrongList = [];
      if (att.submitted) {
        att.questions.forEach((q, idx) => {
          const r = evaluateQuestion(q, att.answers[q.id]);
          if (r.objective) {
            totalObj++;
            if (r.correct) correctObj++;
            else wrongList.push({ q, idx });
          }
        });
      }
      const scorePct = totalObj ? Math.round((correctObj / totalObj) * 100) : 100;

      root.innerHTML = `
        <div class="st-ribbon">
          <div class="st-ribbon__group">
            <strong>${escHtml(att.title)}</strong>
            <span class="sm-badge">${escHtml(att.originLabel)}</span>
            <span class="sm-badge">${att.mode === "timed" ? "Chế độ thi" : "Chế độ luyện"}</span>
          </div>
          <div class="st-ribbon__group">
            ${
              att.mode === "timed" && !att.submitted
                ? `<span class="sm-clock-pill">⏱ <strong id="sm-exam-clock">${formatTimer(att.remainingSec)}</strong></span>`
                : ""
            }
            ${
              !att.submitted
                ? `<button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="submit">Nộp bài &amp; xem kết quả</button>`
                : `<button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="exit-attempt">← Quay về danh sách đề</button>`
            }
            ${
              !att.submitted
                ? `<button type="button" class="st-ctrl" data-ex-action="exit-attempt">Thoát</button>`
                : ""
            }
          </div>
        </div>

        <div class="sm-scroll">
          ${
            att.submitted
              ? `
            <div class="sm-panel sm-result-summary">
              <div class="sm-vocab-mini__top">
                <h4 class="sm-h4">Kết quả bài làm · ${scorePct}% (${correctObj}/${totalObj} câu khách quan)</h4>
                ${
                  wrongList.length
                    ? `<button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="requeue-all-wrong">+ Đưa tất cả câu sai vào hàng đợi ôn (${wrongList.length})</button>`
                    : `<span class="sm-badge sm-badge--ok">Không có câu sai!</span>`
                }
              </div>
              <p class="sm-muted-sm">Các câu làm sai hiển thị ngay bên dưới kèm giải thích tiếng Việt và nút quay về bài học hoặc đưa từ/cấu trúc vào hàng đợi ôn ngắt quãng.</p>
            </div>
          `
              : att.mode === "timed"
                ? `<div class="sm-banner sm-banner--info">Chế độ thi đang bật đồng hồ và <strong>tự lưu bài đang làm</strong>. Đáp án &amp; giải thích sẽ mở sau khi bạn bấm <strong>Nộp bài</strong>.</div>`
                : ""
          }

          <div class="sm-stack">
            ${att.questions.map((q, idx) => renderQuestionCard(q, idx, att)).join("")}
          </div>
        </div>
      `;
      return;
    }

    // Setup & Exam Catalog View
    root.innerHTML = `
      <div class="st-ribbon">
        <div class="st-ribbon__group">
          <div class="st-seg" role="group" aria-label="Nguồn câu hỏi ôn tập">
            <button type="button" class="${ui.sourceMode === "exam" ? "is-active" : ""}" data-ex-source="exam">Làm đề tổng hợp</button>
            <button type="button" class="${ui.sourceMode === "unit" ? "is-active" : ""}" data-ex-source="unit">Ôn theo Unit</button>
            <button type="button" class="${ui.sourceMode === "weak" ? "is-active" : ""}" data-ex-source="weak">Ôn lỗi hay sai (${weakQs.length})</button>
          </div>

          <div class="st-seg" role="group" aria-label="Chế độ làm bài">
            <button type="button" class="${ui.runMode === "practice" ? "is-active" : ""}" data-ex-mode="practice">Chế độ luyện</button>
            <button type="button" class="${ui.runMode === "timed" ? "is-active" : ""}" data-ex-mode="timed">Chế độ thi (Đồng hồ)</button>
          </div>
        </div>

        <div class="st-ribbon__group">
          <button type="button" class="st-ctrl" data-ex-action="toggle-import">
            ${ui.showExamImporter ? "Đóng nhập đề JSON" : "+ Nhập đề FE / JSON"}
          </button>
        </div>
      </div>

      <div class="sm-scroll">
        ${storageErr ? `<div class="sm-banner sm-banner--err">${escHtml(storageErr)}</div>` : ""}

        ${
          savedActive && !savedActive.submitted
            ? `
          <div class="sm-banner sm-banner--warn">
            <div>
              <strong>Bạn có bài thi đang làm dở:</strong> ${escHtml(savedActive.title)} · Còn lại <strong>${formatTimer(savedActive.remainingSec)}</strong>
            </div>
            <div class="st-ribbon__group">
              <button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="resume-saved">Làm tiếp bài đang dở</button>
              <button type="button" class="st-ctrl" data-ex-action="discard-saved">Hủy bài dở</button>
            </div>
          </div>
        `
            : ""
        }

        ${
          ui.showExamImporter
            ? `
          <div class="sm-panel sm-import-panel">
            <div class="sm-panel__head">
              <div>
                <strong>Nhập đề mẫu FE FPT hoặc đề tự soạn từ JSON</strong>
                <p class="sm-muted-sm">Đề nhập sẽ gắn nhãn <strong>Đề bạn nhập</strong>, cấu hình đúng dạng câu và thời lượng thi. Câu nghe chỉ hiển thị nếu có <code>audioUrl</code> hợp lệ.</p>
              </div>
              <div class="st-ribbon__group">
                <button type="button" class="st-ctrl" data-ex-action="load-exam-template">Điền JSON đề mẫu</button>
                <input type="file" id="sm-exam-file-input" accept=".json,application/json" hidden>
                <button type="button" class="st-ctrl" data-ex-action="upload-exam-file">Tải file .json</button>
              </div>
            </div>
            ${ui.importError ? `<div class="sm-banner sm-banner--err">${escHtml(ui.importError)}</div>` : ""}
            <textarea id="sm-exam-json-input" class="sm-textarea is-mono" rows="7" placeholder="Dán JSON đề thi (id, title, durationMinutes, questions...) vào đây…"></textarea>
            <div class="st-ribbon__group">
              <button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="submit-exam-json">Lưu đề luyện tập</button>
              <button type="button" class="st-ctrl" data-ex-action="toggle-import">Đóng</button>
            </div>
          </div>
        `
            : ""
        }

        <div class="sm-panel">
          ${
            ui.sourceMode === "exam"
              ? `
            <div class="sm-vocab-mini__top">
              <strong>Chọn đề tổng hợp</strong>
              <span class="sm-muted-sm">Gắn nhãn rõ Đề tự soạn · Bài mẫu và Đề bạn nhập</span>
            </div>
            <div class="sm-stack">
              ${exams
                .map(
                  (ex) => `
                <div class="sm-list-row ${ex.id === ui.selectedExamId ? "is-selected" : ""}">
                  <div class="sm-list-row__main">
                    <div class="sm-kicker-row">
                      <strong>${escHtml(ex.title)}</strong>
                      <span class="sm-badge ${ex.origin === "sample" ? "sm-badge--sample" : "sm-badge--custom"}">${escHtml(ex.originLabel || "Đề tự soạn")}</span>
                    </div>
                    <div class="sm-muted-sm">${(ex.questions || []).length} câu · Thời lượng thi ${ex.durationMinutes} phút · ${escHtml(ex.source || "")}</div>
                  </div>
                  <div class="st-ribbon__group">
                    <button type="button" class="st-ctrl st-ctrl--accent" data-ex-start-id="${escHtml(ex.id)}">
                      ${ui.runMode === "timed" ? "Bắt đầu thi →" : "Luyện ngay →"}
                    </button>
                    ${
                      ex.origin === "custom"
                        ? `<button type="button" class="st-ctrl st-ctrl--danger" data-ex-del-id="${escHtml(ex.id)}">Xóa</button>`
                        : ""
                    }
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          `
              : ui.sourceMode === "unit"
                ? `
            <div class="sm-vocab-mini__top">
              <strong>Ôn tập theo Unit</strong>
            </div>
            <div class="st-ribbon__group">
              <select id="sm-ex-unit-select" class="st-select sm-select-wide">
                ${units
                  .map(
                    (u) =>
                      `<option value="${escHtml(u.id)}" ${u.id === ui.selectedUnitId ? "selected" : ""}>${escHtml(u.code)}: ${escHtml(u.title)}</option>`
                  )
                  .join("")}
              </select>
              <button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="start-now">
                ${ui.runMode === "timed" ? "Thi theo Unit →" : "Luyện theo Unit →"}
              </button>
            </div>
          `
                : `
            <div class="sm-vocab-mini__top">
              <strong>Ôn lỗi hay sai (${weakQs.length} câu)</strong>
            </div>
            <p class="sm-muted-sm">Tự động tổng hợp các câu bạn từng làm sai trong đề trước và các từ đang nằm trong nhóm hay sai của Vocabulary Master.</p>
            <div>
              <button type="button" class="st-ctrl st-ctrl--accent" data-ex-action="start-now" ${!weakQs.length ? "disabled" : ""}>
                ${weakQs.length ? `Bắt đầu ôn ${weakQs.length} câu hay sai →` : "Chưa có lỗi sai nào"}
              </button>
            </div>
          `
          }
        </div>

        ${
          history.length
            ? `
          <div class="sm-panel">
            <strong>Lịch sử làm đề gần đây (${history.length})</strong>
            <div class="sm-stack">
              ${history
                .slice(0, 5)
                .map(
                  (h) => `
                <div class="sm-list-row">
                  <div class="sm-list-row__main">
                    <strong>${escHtml(h.title)}</strong>
                    <span class="sm-muted-sm">${h.mode === "timed" ? "Chế độ thi" : "Chế độ luyện"} · Đúng ${h.correctCount}/${h.totalObjective} (${h.scorePct}%)</span>
                  </div>
                  <span class="sm-badge ${h.scorePct >= 80 ? "sm-badge--ok" : "sm-badge--warn"}">${h.scorePct}%</span>
                </div>
              `
                )
                .join("")}
            </div>
          </div>
        `
            : ""
        }
      </div>
    `;
  }

  function requeueSingleQuestion(q, att) {
    addWeakQuestionId(q.id);
    const vocabIds = q.relatedVocabIds || [];
    vocabIds.forEach((vid) => {
      requeueVocabFromError(vid, `Làm sai trong: ${att.title}`);
    });
    att.queuedIds[q.id] = true;
    if (vocabIds.length) {
      appBridge.showToast(`Đã đưa ${vocabIds.length} từ liên quan vào hàng đợi ôn SRS ngay lập tức!`);
    } else {
      appBridge.showToast("Đã đưa câu hỏi này vào hàng đợi Ôn lỗi hay sai!");
    }
    render();
  }

  root.addEventListener("input", (e) => {
    const qId = e.target.dataset.exInput;
    if (!qId || !ui.activeAttempt) return;
    ui.activeAttempt.answers[qId] = e.target.value;
    if (ui.activeAttempt.mode === "timed" && !ui.activeAttempt.submitted) {
      saveActiveExamSession(ui.activeAttempt);
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "sm-ex-unit-select") {
      ui.selectedUnitId = e.target.value;
    } else if (e.target.id === "sm-exam-file-input") {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const ta = root.querySelector("#sm-exam-json-input");
        if (ta) ta.value = String(reader.result || "");
        appBridge.showToast(`Đã nạp tệp đề "${file.name}".`);
      };
      reader.readAsText(file, "utf-8");
      e.target.value = "";
    }
  });

  root.addEventListener("click", (e) => {
    const srcBtn = e.target.closest("[data-ex-source]");
    if (srcBtn) {
      ui.sourceMode = srcBtn.dataset.exSource;
      render();
      return;
    }

    const modeBtn = e.target.closest("[data-ex-mode]");
    if (modeBtn) {
      ui.runMode = modeBtn.dataset.exMode;
      render();
      return;
    }

    const startIdBtn = e.target.closest("[data-ex-start-id]");
    if (startIdBtn) {
      ui.selectedExamId = startIdBtn.dataset.exStartId;
      startSession();
      return;
    }

    const delExBtn = e.target.closest("[data-ex-del-id]");
    if (delExBtn) {
      deleteCustomExam(delExBtn.dataset.exDelId);
      appBridge.showToast("Đã xóa đề tự nhập.");
      return;
    }

    const pickBtn = e.target.closest("[data-ex-pick]");
    if (pickBtn && ui.activeAttempt && !ui.activeAttempt.submitted) {
      const qId = pickBtn.dataset.exPick;
      ui.activeAttempt.answers[qId] = pickBtn.dataset.exOpt;
      if (ui.activeAttempt.mode === "timed") {
        saveActiveExamSession(ui.activeAttempt);
      }
      render();
      return;
    }

    const checkBtn = e.target.closest("[data-ex-check]");
    if (checkBtn && ui.activeAttempt) {
      const qId = checkBtn.dataset.exCheck;
      ui.activeAttempt.checkedIds[qId] = true;
      const q = ui.activeAttempt.questions.find((item) => item.id === qId);
      if (q) {
        const ev = evaluateQuestion(q, ui.activeAttempt.answers[qId]);
        if (ev.objective && !ev.correct) {
          addWeakQuestionId(q.id);
        }
      }
      render();
      return;
    }

    const gotoUnitBtn = e.target.closest("[data-ex-goto-unit]");
    if (gotoUnitBtn) {
      appBridge.openUnitHub(gotoUnitBtn.dataset.exGotoUnit);
      return;
    }

    const reqBtn = e.target.closest("[data-ex-requeue]");
    if (reqBtn && ui.activeAttempt) {
      const q = ui.activeAttempt.questions.find((item) => item.id === reqBtn.dataset.exRequeue);
      if (q) requeueSingleQuestion(q, ui.activeAttempt);
      return;
    }

    const actBtn = e.target.closest("[data-ex-action]");
    if (!actBtn) return;
    const act = actBtn.dataset.exAction;

    if (act === "start-now") {
      startSession();
    } else if (act === "submit") {
      submitActiveAttempt(false);
    } else if (act === "exit-attempt") {
      stopTimer();
      ui.activeAttempt = null;
      render();
    } else if (act === "resume-saved") {
      const saved = getActiveExamSession();
      if (saved) {
        ui.activeAttempt = saved;
        startTimerIfNeeded();
        render();
      }
    } else if (act === "discard-saved") {
      clearActiveExamSession();
      appBridge.showToast("Đã hủy bài thi làm dở.");
      render();
    } else if (act === "requeue-all-wrong" && ui.activeAttempt) {
      let count = 0;
      ui.activeAttempt.questions.forEach((q) => {
        const ev = evaluateQuestion(q, ui.activeAttempt.answers[q.id]);
        if (ev.objective && !ev.correct) {
          addWeakQuestionId(q.id);
          (q.relatedVocabIds || []).forEach((vid) => {
            requeueVocabFromError(vid, `Làm sai trong: ${ui.activeAttempt.title}`);
          });
          ui.activeAttempt.queuedIds[q.id] = true;
          count++;
        }
      });
      appBridge.showToast(`Đã đưa ${count} câu sai và từ vựng liên quan vào hàng đợi ôn!`);
      render();
    } else if (act === "toggle-import") {
      ui.showExamImporter = !ui.showExamImporter;
      ui.importError = "";
      render();
    } else if (act === "load-exam-template") {
      const ta = root.querySelector("#sm-exam-json-input");
      if (ta) ta.value = JSON.stringify(SAMPLE_EXAM_JSON_TEMPLATE, null, 2);
    } else if (act === "upload-exam-file") {
      root.querySelector("#sm-exam-file-input")?.click();
    } else if (act === "submit-exam-json") {
      const ta = root.querySelector("#sm-exam-json-input");
      try {
        const { imported, skippedAudioLess } = importExamFromJson(ta?.value || "");
        ui.showExamImporter = false;
        ui.importError = "";
        ui.selectedExamId = imported[0].id;
        appBridge.showToast(
          skippedAudioLess > 0
            ? `Đã nhập ${imported.length} đề (bỏ qua ${skippedAudioLess} câu nghe thiếu tệp audio).`
            : `Đã nhập ${imported.length} đề luyện tập thành công!`
        );
        render();
      } catch (err) {
        ui.importError = `JSON đề chưa hợp lệ: ${err.message || "kiểm tra cấu trúc mảng questions."}`;
        render();
      }
    }
  });

  subscribeSummitStore(() => {
    if (!ui.activeAttempt) render();
  });
  render();

  return {
    openWithOptions(opts = {}) {
      if (opts.sourceMode) ui.sourceMode = opts.sourceMode;
      if (opts.unitId) ui.selectedUnitId = opts.unitId;
      if (opts.examId) {
        ui.sourceMode = "exam";
        ui.selectedExamId = opts.examId;
      }
      render();
    },
    render,
  };
}
