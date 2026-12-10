/**
 * 3. WRITING STUDIO (5-Step Guided Essay Workflow + Local 3-Priority Feedback + Version Diff)
 * - Steps: 1. Phân tích đề -> 2. Lên ý -> 3. Viết nháp -> 4. Xem góp ý -> 5. Viết lại
 * - Word target selector: 150-200 or 250 words with live meter
 * - Structured outlines for Opinion, Pros & Cons, and Experience
 * - Sample essay unlocked after trying a draft (>=40 words) or explicit user click
 * - Honest non-AI mode: clear banner + deterministic local 3-priority sentence suggestions + 4-criteria checklist
 * - Auto-save drafts + named version snapshots + visual word diff
 */

import {
  getAllWritingPrompts,
  getWritingPromptById,
  getVocabById,
  getAllVocabItems,
  getSrsRecord,
  getWritingRecord,
  saveWritingRecord,
  saveWritingVersionSnapshot,
  countEnglishWords,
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

const DEFAULT_OUTLINES = {
  opinion: [
    { key: "thesis", label: "Mở bài & Quan điểm (Thesis)", placeholder: "Giới thiệu chủ đề + nêu rõ đồng ý hay không đồng ý…" },
    { key: "reason1", label: "Luận điểm 1 + Ví dụ", placeholder: "Lý do 1 + ví dụ thực tế ngắn…" },
    { key: "reason2", label: "Luận điểm 2 + Ví dụ", placeholder: "Lý do 2 + ví dụ thực tế ngắn…" },
    { key: "conclusion", label: "Kết bài", placeholder: "Khẳng định lại quan điểm ngắn gọn…" },
  ],
  pros_cons: [
    { key: "intro", label: "Mở bài (Giới thiệu 2 mặt)", placeholder: "Nêu bối cảnh và mục tiêu phân tích cả ưu & nhược điểm…" },
    { key: "pros", label: "Ưu điểm (Advantages)", placeholder: "Lợi ích 1–2 kèm ví dụ…" },
    { key: "cons", label: "Nhược điểm (Disadvantages)", placeholder: "Bất lợi 1–2 kèm hệ quả…" },
    { key: "conclusion", label: "Kết bài tổng hợp", placeholder: "Đưa ra góc nhìn cân bằng…" },
  ],
  experience: [
    { key: "context", label: "Bối cảnh (Khi nào, ở đâu)", placeholder: "Sự việc diễn ra khi nào, liên quan đến môn/dự án gì…" },
    { key: "challenge", label: "Khó khăn phát sinh", placeholder: "Vấn đề bạn gặp phải…" },
    { key: "action", label: "Cách xử lý & Kết quả", placeholder: "Bạn đã làm gì (thì Quá khứ đơn) và kết quả ra sao…" },
    { key: "lesson", label: "Bài học rút ra", placeholder: "Điều bạn rút ra cho hiện tại…" },
  ],
};

const STEPS = [
  { num: 1, label: "1. Phân tích đề" },
  { num: 2, label: "2. Lên ý" },
  { num: 3, label: "3. Viết nháp" },
  { num: 4, label: "4. Xem góp ý" },
  { num: 5, label: "5. Viết lại" },
];

/**
 * Deterministic rule-based local feedback (honest non-AI helper).
 * Quotes exact original sentence, proposes concrete rewrite, explains briefly in Vietnamese,
 * and returns at most 3 highest-priority actionable issues so the learner focuses on fixing them.
 */
function analyzeLocalPriorityErrors(text, wordTarget) {
  const clean = String(text || "").trim();
  if (!clean) return [];

  const sentences = clean
    .replace(/\n+/g, " ")
    .match(/[^.!?]+(?:[.!?]+|$)/g)
    ?.map((s) => s.trim())
    .filter(Boolean) || [clean];

  const findings = [];

  const patternRules = [
    {
      re: /\b(although|even though|though)\b([^.!?]*),\s*\bbut\b/i,
      fix: (s) => s.replace(/\b(although|even though|though)\b([^.!?]*),\s*\bbut\b\s*/i, "$1$2, "),
      explain: "Không dùng đồng thời 'Although / Even though' và 'but' trong cùng một câu. Chỉ giữ lại một liên từ.",
      area: "Ngữ pháp",
    },
    {
      re: /\bbecause\b([^.!?]*),\s*\bso\b/i,
      fix: (s) => s.replace(/\bbecause\b([^.!?]*),\s*\bso\b\s*/i, "Because$1, "),
      explain: "Không dùng cả 'Because' và 'so' trong một câu ghép. Bỏ 'so' hoặc tách thành hai câu dùng 'Therefore,'.",
      area: "Ngữ pháp",
    },
    {
      re: /\bvery\s+(like|love|enjoy|hate)\b/i,
      fix: (s) => s.replace(/\bvery\s+(like|love|enjoy|hate)\b/i, "really $1"),
      explain: "Không đặt 'very' trước động từ thường như like/love/enjoy. Hãy dùng 'really' hoặc 'greatly'.",
      area: "Từ vựng",
    },
    {
      re: /\b(informations|advices|homeworks|equipments)\b/i,
      fix: (s) =>
        s.replace(/\b(information|advice|homework|equipment)s\b/gi, "$1"),
      explain: "Danh từ không đếm được (information, advice, homework, equipment) không thêm '-s'.",
      area: "Ngữ pháp",
    },
    {
      re: /\bpeople\s+is\b/i,
      fix: (s) => s.replace(/\bpeople\s+is\b/gi, "people are"),
      explain: "'People' là danh từ số nhiều nên động từ đi kèm phải là 'are'.",
      area: "Ngữ pháp",
    },
    {
      re: /\bmore\s+(better|easier|faster|harder|cheaper)\b/i,
      fix: (s) => s.replace(/\bmore\s+(better|easier|faster|harder|cheaper)\b/gi, "$1"),
      explain: "Lỗi so sánh hơn kép ('more better/easier'). Chỉ giữ dạng so sánh hơn ngắn gọn.",
      area: "Ngữ pháp",
    },
    {
      re: /\bdiscuss\s+about\b/i,
      fix: (s) => s.replace(/\bdiscuss\s+about\b/gi, "discuss"),
      explain: "Động từ 'discuss' đi trực tiếp với tân ngữ, không cần giới từ 'about'.",
      area: "Từ vựng",
    },
    {
      re: /\bdepend\s+in\b/i,
      fix: (s) => s.replace(/\bdepend\s+in\b/gi, "depend on"),
      explain: "Cụm giới từ đúng là 'depend on' (phụ thuộc vào), không dùng 'depend in'.",
      area: "Từ vựng",
    },
    {
      re: /\bmake\s+(my\s+|their\s+)?homework\b/i,
      fix: (s) => s.replace(/\bmake\s+(my\s+|their\s+)?homework\b/gi, "do $1homework"),
      explain: "Cụm từ tự nhiên là 'do homework', không dùng 'make homework'.",
      area: "Từ vựng",
    },
    {
      re: /\bcatch\s+(a|the)\s+deadline\b/i,
      fix: (s) => s.replace(/\bcatch\s+(a|the)\s+deadline\b/gi, "meet $1 deadline"),
      explain: "Collocation chuẩn trong tiếng Anh là 'meet a/the deadline' (hoàn thành đúng hạn).",
      area: "Từ vựng",
    },
    {
      re: /(^|\s)i(\s|'|,|\.)/,
      fix: (s) => s.replace(/(^|\s)i(?=\s|'|,|\.)/g, "$1I"),
      explain: "Đại từ nhân xưng 'I' luôn phải viết hoa ở mọi vị trí trong câu.",
      area: "Chính tả",
    },
  ];

  for (const sent of sentences) {
    if (findings.length >= 3) break;
    for (const rule of patternRules) {
      if (rule.re.test(sent)) {
        const suggestion = rule.fix(sent);
        if (suggestion !== sent) {
          findings.push({
            area: rule.area,
            original: sent,
            suggested: suggestion,
            explanationVi: rule.explain,
          });
          break;
        }
      }
    }
  }

  // Structural / sentence mechanics fallback checks if fewer than 3 priority errors found
  if (findings.length < 3) {
    const lowerStart = sentences.find((s) => /^[a-z]/.test(s));
    if (lowerStart) {
      findings.push({
        area: "Chính tả",
        original: lowerStart,
        suggested: lowerStart[0].toUpperCase() + lowerStart.slice(1),
        explanationVi: "Chữ cái đầu câu cần được viết hoa để câu mạch lạc và đúng chuẩn bài thi viết.",
      });
    }
  }

  if (findings.length < 3) {
    const runOn = sentences.find((s) => countEnglishWords(s) > 36);
    if (runOn) {
      const words = runOn.split(/\s+/);
      const mid = Math.floor(words.length / 2);
      findings.push({
        area: "Bố cục câu",
        original: runOn,
        suggested: `${words.slice(0, mid).join(" ")}. Furthermore, ${words.slice(mid).join(" ")}`,
        explanationVi: `Câu này dài ${words.length} từ, dễ bị lỗi câu chạy (run-on). Nên tách thành 2 câu ngắn và nối bằng 'However,' / 'Therefore,' / 'Furthermore,'.`,
      });
    }
  }

  if (findings.length < 3) {
    const wc = countEnglishWords(clean);
    const minW = wordTarget === "250" ? 220 : 140;
    if (wc < minW) {
      const lastSent = sentences[sentences.length - 1];
      findings.push({
        area: "Độ dài & Triển khai ý",
        original: lastSent,
        suggested: `${lastSent.replace(/[.!?]*$/, "")}. For example, [thêm 1 ví dụ thực tế từ việc học đại học của bạn].`,
        explanationVi: `Bài hiện có ${wc} từ, còn thiếu so với mốc ${wordTarget} từ. Hãy thêm 1 ví dụ cụ thể hoặc giải thích hệ quả ('As a result, ...').`,
      });
    }
  }

  return findings.slice(0, 3);
}

/**
 * Simple word-level LCS diff between two saved draft versions so learner sees exact edits.
 */
function buildWordDiffHtml(oldText, newText) {
  const a = String(oldText || "").trim().split(/\s+/).filter(Boolean);
  const b = String(newText || "").trim().split(/\s+/).filter(Boolean);
  if (!a.length && !b.length) return '<span class="sm-muted-sm">Chưa có nội dung để so sánh.</span>';

  // Cap very long drafts safely for O(n*m) LCS
  if (a.length > 450 || b.length > 450) {
    return `<div class="sm-diff-fallback"><div><strong>Bản cũ (${a.length} từ):</strong> ${escHtml(oldText)}</div><div><strong>Bản mới (${b.length} từ):</strong> ${escHtml(newText)}</div></div>`;
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push(`<span>${escHtml(a[i])}</span>`);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push(`<del class="sm-diff-del">${escHtml(a[i])}</del>`);
      i++;
    } else {
      out.push(`<ins class="sm-diff-ins">${escHtml(b[j])}</ins>`);
      j++;
    }
  }
  while (i < m) out.push(`<del class="sm-diff-del">${escHtml(a[i++])}</del>`);
  while (j < n) out.push(`<ins class="sm-diff-ins">${escHtml(b[j++])}</ins>`);

  return out.join(" ");
}

export function initSummitWriting(appBridge) {
  const root = document.getElementById("panel-summit-writing");
  if (!root) return null;

  let selectedPromptId = null;
  let autosaveTimer = null;
  let diffLeftIdx = 0;
  let diffRightIdx = -1;

  function ensurePrompt() {
    const prompts = getAllWritingPrompts();
    if (!prompts.length) {
      selectedPromptId = null;
      return null;
    }
    const found = prompts.find((p) => p.id === selectedPromptId) || prompts[0];
    selectedPromptId = found.id;
    return found;
  }

  function getSuggestedVocabForPrompt(prompt) {
    const ids = prompt.suggestedVocabIds || [];
    const matched = ids.map((id) => getVocabById(id)).filter(Boolean);
    if (matched.length) return matched;
    return getAllVocabItems().filter((v) => v.unitId === prompt.unitId).slice(0, 6);
  }

  function getUsedVocabCount(text, vocabList) {
    const low = String(text || "").toLowerCase();
    return vocabList.filter((v) => {
      const term = v.term.toLowerCase();
      return low.includes(term) || low.includes(term.split(" ")[0]);
    });
  }

  function buildOutlineDraftSeed(prompt, outline) {
    const fields = prompt.outlineFields || DEFAULT_OUTLINES[prompt.type] || DEFAULT_OUTLINES.opinion;
    return fields
      .map((f) => (outline?.[f.key] || "").trim())
      .filter(Boolean)
      .join("\n\n");
  }

  function renderWordMeter(wordCount, target) {
    const [minW, maxW] = target === "250" ? [230, 280] : [150, 200];
    const inRange = wordCount >= minW && wordCount <= maxW;
    const statusText =
      wordCount === 0
        ? `Mục tiêu: ${target} từ`
        : wordCount < minW
          ? `Còn thiếu ~${minW - wordCount} từ để đạt mốc ${target}`
          : inRange
            ? `✓ Đạt đúng mốc ${target} từ`
            : `Vượt mốc ${maxW} từ (+${wordCount - maxW})`;
    return `
      <div class="sm-word-meter ${inRange ? "is-ok" : ""}">
        <strong>${wordCount} từ</strong>
        <span>${statusText}</span>
      </div>
    `;
  }

  function renderStepBody(prompt, rec, suggestedVocab) {
    const activeText = rec.step === 5 ? rec.revisionText || rec.draftText : rec.draftText;
    const wc = countEnglishWords(activeText);
    const fields = prompt.outlineFields || DEFAULT_OUTLINES[prompt.type] || DEFAULT_OUTLINES.opinion;

    // STEP 1: Phân tích đề
    if (rec.step === 1) {
      const qs = prompt.analysisQuestionsVi?.length
        ? prompt.analysisQuestionsVi
        : [
            "Xác định rõ dạng bài và yêu cầu chính của đề.",
            "Chọn 2 ý chính sát đề nhất để tránh lan man.",
            "Chuẩn bị 2–3 cụm từ đã học sẽ đưa vào bài.",
          ];
      return `
        <div class="sm-panel">
          <div class="sm-kicker-row">
            <span class="sm-badge">${escHtml(prompt.typeLabel)}</span>
            <span class="sm-source-tag">${escHtml(prompt.source || "")}</span>
          </div>
          <h4 class="sm-h4">${escHtml(prompt.titleVi)}</h4>
          <blockquote class="sm-prompt-quote">${escHtml(prompt.promptEn)}</blockquote>
          ${prompt.promptVi ? `<p class="sm-muted-sm">Dịch gợi ý: ${escHtml(prompt.promptVi)}</p>` : ""}

          <div class="sm-vm-block">
            <span class="sm-label-xs">Chọn mốc độ dài phù hợp với đề</span>
            <div class="st-seg" role="group" aria-label="Mốc số từ mục tiêu">
              <button type="button" class="${rec.wordTarget === "150-200" ? "is-active" : ""}" data-wr-target="150-200">150–200 từ (Đoạn / Bài ngắn)</button>
              <button type="button" class="${rec.wordTarget === "250" ? "is-active" : ""}" data-wr-target="250">250 từ (Bài luận chuẩn)</button>
            </div>
          </div>

          <div class="sm-vm-block">
            <span class="sm-label-xs">Checklist phân tích đề trước khi viết</span>
            <div class="sm-check-list">
              ${qs
                .map(
                  (q, idx) => `
                <label class="sm-check-item">
                  <input type="checkbox" data-wr-analysis="${idx}" ${rec.analysisChecked?.[idx] ? "checked" : ""}>
                  <span>${escHtml(q)}</span>
                </label>
              `
                )
                .join("")}
            </div>
          </div>

          <div class="sm-vm-meta-foot">
            <span class="sm-muted-sm">Mẹo: Dành 2 phút đọc kỹ đề sẽ giảm tối đa lỗi lạc đề.</span>
            <button type="button" class="st-ctrl st-ctrl--accent" data-wr-step="2">Sang bước 2: Lên ý →</button>
          </div>
        </div>
      `;
    }

    // STEP 2: Lên ý (Structured Outline for Opinion / Pros-Cons / Experience)
    if (rec.step === 2) {
      return `
        <div class="sm-panel">
          <div class="sm-vocab-mini__top">
            <div>
              <strong>Khung lên ý cho dạng ${escHtml(prompt.typeLabel)}</strong>
              <p class="sm-muted-sm">Ghi ngắn gọn ý chính (tiếng Việt hoặc cụm tiếng Anh) — tự động lưu khi gõ.</p>
            </div>
            <span class="sm-badge">Mục tiêu ${escHtml(rec.wordTarget)} từ</span>
          </div>

          <div class="sm-outline-grid">
            ${fields
              .map(
                (f) => `
              <div class="st-field">
                <label for="wr-ol-${escHtml(f.key)}">${escHtml(f.label)}</label>
                <textarea id="wr-ol-${escHtml(f.key)}" class="sm-textarea" rows="3" data-wr-outline="${escHtml(f.key)}" placeholder="${escHtml(f.placeholder)}">${escHtml(rec.outline?.[f.key] || "")}</textarea>
              </div>
            `
              )
              .join("")}
          </div>

          <div class="sm-vm-meta-foot">
            <button type="button" class="st-ctrl" data-wr-step="1">‹ Quay lại Phân tích đề</button>
            <div class="st-ribbon__group">
              <button type="button" class="st-ctrl" data-wr-action="copy-outline-to-draft">Chép dàn ý sang bản nháp</button>
              <button type="button" class="st-ctrl st-ctrl--accent" data-wr-step="3">Sang bước 3: Viết nháp →</button>
            </div>
          </div>
        </div>
      `;
    }

    // STEP 3: Viết nháp (Auto-save + Live Word Count + Learned Vocab Sidebar + Version Snapshot)
    if (rec.step === 3) {
      const usedVocab = getUsedVocabCount(rec.draftText, suggestedVocab);
      const usedIds = new Set(usedVocab.map((v) => v.id));
      return `
        <div class="sm-writing-split">
          <div class="sm-panel sm-writing-editor">
            <div class="sm-vocab-mini__top">
              <div>
                <strong>Bước 3 · Viết nháp tiếng Anh</strong>
                <span class="sm-muted-sm">Tự động lưu cục bộ · Đã lưu ${rec.versions.length} phiên bản</span>
              </div>
              ${renderWordMeter(countEnglishWords(rec.draftText), rec.wordTarget)}
            </div>

            <textarea id="sm-wr-draft" class="sm-textarea sm-textarea--draft" rows="11" placeholder="Bắt đầu viết bài tiếng Anh của bạn tại đây…">${escHtml(rec.draftText)}</textarea>

            <div class="sm-vm-meta-foot">
              <button type="button" class="st-ctrl" data-wr-step="2">‹ Xem lại dàn ý</button>
              <div class="st-ribbon__group">
                <button type="button" class="st-ctrl" data-wr-action="save-draft-version">Lưu phiên bản nháp</button>
                <button type="button" class="st-ctrl st-ctrl--accent" data-wr-step="4">Sang bước 4: Xem góp ý →</button>
              </div>
            </div>
          </div>

          <aside class="sm-panel sm-writing-aside">
            <span class="sm-label-xs">Cụm từ đã học phù hợp chủ đề (${usedVocab.length}/${suggestedVocab.length} đã dùng)</span>
            <p class="sm-muted-sm">Bấm vào cụm từ để chèn vào bài nháp, hoặc bấm Nghe để kiểm tra phát âm.</p>
            <div class="sm-stack">
              ${suggestedVocab
                .map((v) => {
                  const srs = getSrsRecord(v.id);
                  const isUsed = usedIds.has(v.id);
                  return `
                    <div class="sm-vocab-suggest ${isUsed ? "is-used" : ""}">
                      <div>
                        <strong class="sm-term">${isUsed ? "✓ " : ""}${escHtml(v.term)}</strong>
                        <div class="sm-muted-sm">${escHtml(v.meaningVi)} ${srs.status === "mastered" ? "· Đã nắm" : ""}</div>
                      </div>
                      <div class="st-ribbon__group">
                        <button type="button" class="vc-preview-row__play" data-wr-speak="${escHtml(v.term)}">Nghe</button>
                        <button type="button" class="vc-preview-row__play" data-wr-insert="${escHtml(v.term)}">+ Chèn</button>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </aside>
        </div>
      `;
    }

    // STEP 4: Xem góp ý (Honest Non-AI Local Analysis + Max 3 Priority Errors + 4-Criteria Rubric + Gated Sample)
    if (rec.step === 4) {
      const textToReview = rec.revisionText?.trim() || rec.draftText || "";
      const reviewWc = countEnglishWords(textToReview);
      const priorityErrors = analyzeLocalPriorityErrors(textToReview, rec.wordTarget);
      const usedVocab = getUsedVocabCount(textToReview, suggestedVocab);
      const paraCount = textToReview
        ? textToReview.split(/\n\s*\n/).filter((p) => p.trim()).length
        : 0;
      const canSeeSample = rec.sampleUnlocked || reviewWc >= 40;
      const checklist = prompt.checklist?.length
        ? prompt.checklist
        : [
            "Trả lời trực tiếp và đủ ý câu hỏi của đề",
            "Bố cục rõ mở bài – thân bài – kết bài",
            "Dùng ít nhất 2 cụm từ đã học trong Unit",
            "Kiểm tra chia thì, số ít/nhiều và dấu câu",
          ];

      const criteriaMeta = [
        { key: "task", label: "1. Trả lời đúng đề (Task)", hint: `Độ dài hiện tại: ${reviewWc} từ (mốc ${rec.wordTarget})` },
        { key: "structure", label: "2. Bố cục & liên kết", hint: `Số đoạn: ${paraCount} đoạn` },
        { key: "vocab", label: "3. Từ vựng chủ đề", hint: `Đã dùng ${usedVocab.length}/${suggestedVocab.length} cụm gợi ý` },
        { key: "grammar", label: "4. Ngữ pháp & câu", hint: `Phát hiện cục bộ: ${priorityErrors.length} lỗi ưu tiên` },
      ];

      return `
        <div class="sm-stack">
          <!-- Honest Non-AI Status Notice -->
          <div class="sm-banner sm-banner--info">
            <strong>Trạng thái AI: Chưa cấu hình dịch vụ AI.</strong>
            Đang sử dụng <em>phân tích câu cục bộ</em> + <em>checklist tự chấm &amp; bài mẫu tham khảo</em> (chỉ bật chấm tự động bằng AI khi bạn kết nối dịch vụ AI thật).
          </div>

          <!-- Top 3 Priority Local Suggestions -->
          <div class="sm-panel">
            <div class="sm-vocab-mini__top">
              <strong>Tối đa 3 lỗi ưu tiên để bạn tự sửa trước</strong>
              <span class="sm-badge">${priorityErrors.length}/3 mục ưu tiên</span>
            </div>
            ${
              !textToReview.trim()
                ? `<p class="sm-muted-sm">Bạn chưa viết nháp ở Bước 3. Hãy viết thử một đoạn ngắn để nhận phân tích từng câu.</p>`
                : priorityErrors.length === 0
                  ? `<div class="vc-feedback is-ok"><div class="vc-feedback__text">Không phát hiện lỗi mẫu phổ biến nào bằng bộ kiểm tra cục bộ! Hãy tự rà kỹ bằng 4 tiêu chí và checklist bên dưới.</div></div>`
                  : `
              <div class="sm-stack">
                ${priorityErrors
                  .map(
                    (err, idx) => `
                  <div class="sm-feedback-card">
                    <div class="sm-kicker-row">
                      <span class="sm-badge sm-badge--err">Ưu tiên ${idx + 1} · ${escHtml(err.area)}</span>
                    </div>
                    <div class="sm-err-txt"><strong>Câu gốc:</strong> "${escHtml(err.original)}"</div>
                    <div class="sm-ok-txt"><strong>Gợi ý sửa:</strong> "${escHtml(err.suggested)}"</div>
                    <div class="sm-body-sm"><strong>Giải thích:</strong> ${escHtml(err.explanationVi)}</div>
                  </div>
                `
                  )
                  .join("")}
              </div>
            `
            }
          </div>

          <!-- 4-Criteria Self-Assessment + Checklist -->
          <div class="sm-two-col">
            <div class="sm-panel">
              <strong>Tự đánh giá 4 tiêu chí (1–5)</strong>
              <div class="sm-stack">
                ${criteriaMeta
                  .map((c) => {
                    const score = rec.rubricScores?.[c.key] || 0;
                    return `
                      <div class="sm-rubric-row">
                        <div>
                          <strong>${escHtml(c.label)}</strong>
                          <div class="sm-muted-sm">${escHtml(c.hint)}</div>
                        </div>
                        <div class="st-audio-chips">
                          ${[1, 2, 3, 4, 5]
                            .map(
                              (n) =>
                                `<button type="button" class="st-audio-chip ${score === n ? "is-active" : ""}" data-wr-rubric="${c.key}:${n}">${n}</button>`
                            )
                            .join("")}
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>

            <div class="sm-panel">
              <strong>Checklist tự chấm</strong>
              <div class="sm-check-list">
                ${checklist
                  .map(
                    (item, idx) => `
                  <label class="sm-check-item">
                    <input type="checkbox" data-wr-check="${idx}" ${rec.checklistChecked?.[idx] ? "checked" : ""}>
                    <span>${escHtml(item)}</span>
                  </label>
                `
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <!-- Reference Sample Essay (Gated until attempted OR explicit click) -->
          <div class="sm-panel">
            <div class="sm-vocab-mini__top">
              <strong>Bài mẫu tham khảo (${escHtml(prompt.typeLabel)})</strong>
              ${
                !canSeeSample
                  ? `<button type="button" class="st-ctrl" data-wr-action="unlock-sample">Chủ động xem bài mẫu</button>`
                  : `<button type="button" class="st-ctrl" data-wr-speak="${escHtml(prompt.sampleEssay || "")}">🔊 Nghe bài mẫu</button>`
              }
            </div>
            ${
              canSeeSample
                ? `
              <div class="sm-sample-essay">${escHtml(prompt.sampleEssay || "Chưa có bài mẫu cho đề này.").replace(/\n\n/g, "<br><br>")}</div>
              ${
                (prompt.sampleNotesVi || []).length
                  ? `<ul class="sm-notes-list">${prompt.sampleNotesVi.map((n) => `<li>${escHtml(n)}</li>`).join("")}</ul>`
                  : ""
              }
            `
                : `<p class="sm-muted-sm">Bài mẫu sẽ tự mở sau khi bạn thử viết ít nhất 40 từ (hiện có ${reviewWc} từ), hoặc bạn có thể bấm <strong>"Chủ động xem bài mẫu"</strong> nếu muốn tham khảo trước.</p>`
            }
          </div>

          <div class="sm-vm-meta-foot">
            <button type="button" class="st-ctrl" data-wr-step="3">‹ Quay lại bản nháp</button>
            <button type="button" class="st-ctrl st-ctrl--accent" data-wr-step="5">Sang bước 5: Viết lại &amp; So sánh phiên bản →</button>
          </div>
        </div>
      `;
    }

    // STEP 5: Viết lại + Version Snapshots & Diff
    const revText = rec.revisionText || rec.draftText || "";
    const versions = rec.versions || [];
    const safeRight =
      versions.length >= 2
        ? diffRightIdx >= 0 && diffRightIdx < versions.length
          ? diffRightIdx
          : versions.length - 1
        : 0;
    const safeLeft =
      versions.length >= 2
        ? diffLeftIdx >= 0 && diffLeftIdx < versions.length
          ? diffLeftIdx
          : Math.max(0, safeRight - 1)
        : 0;

    return `
      <div class="sm-stack">
        <div class="sm-panel">
          <div class="sm-vocab-mini__top">
            <div>
              <strong>Bước 5 · Viết lại hoàn chỉnh sau góp ý</strong>
              <span class="sm-muted-sm">Sửa lại các lỗi ưu tiên rồi bấm "Lưu phiên bản mới" để đối chiếu sự tiến bộ.</span>
            </div>
            ${renderWordMeter(countEnglishWords(revText), rec.wordTarget)}
          </div>

          <textarea id="sm-wr-revision" class="sm-textarea sm-textarea--draft" rows="10" placeholder="Chỉnh sửa và nâng cấp bản nháp tại đây…">${escHtml(revText)}</textarea>

          <div class="sm-vm-meta-foot">
            <button type="button" class="st-ctrl" data-wr-step="4">‹ Xem lại góp ý</button>
            <div class="st-ribbon__group">
              <button type="button" class="st-ctrl" data-wr-speak="${escHtml(revText)}">🔊 Nghe bài viết của tôi</button>
              <button type="button" class="st-ctrl st-ctrl--accent" data-wr-action="save-revision-version">Lưu phiên bản mới</button>
            </div>
          </div>
        </div>

        <!-- Version History & Diff -->
        <div class="sm-panel">
          <div class="sm-vocab-mini__top">
            <strong>Lịch sử phiên bản &amp; So sánh thay đổi (${versions.length} bản)</strong>
            ${
              versions.length >= 2
                ? `
              <div class="st-ribbon__group">
                <select id="sm-diff-left" class="st-select" aria-label="Phiên bản cũ">
                  ${versions
                    .map(
                      (v, i) =>
                        `<option value="${i}" ${i === safeLeft ? "selected" : ""}>${escHtml(v.label)} (${v.wordCount} từ)</option>`
                    )
                    .join("")}
                </select>
                <span>→</span>
                <select id="sm-diff-right" class="st-select" aria-label="Phiên bản mới">
                  ${versions
                    .map(
                      (v, i) =>
                        `<option value="${i}" ${i === safeRight ? "selected" : ""}>${escHtml(v.label)} (${v.wordCount} từ)</option>`
                    )
                    .join("")}
                </select>
              </div>
            `
                : ""
            }
          </div>

          ${
            versions.length === 0
              ? `<p class="sm-muted-sm">Chưa có phiên bản nào được lưu. Bấm <strong>"Lưu phiên bản nháp"</strong> hoặc <strong>"Lưu phiên bản mới"</strong> để ghi lại mốc chỉnh sửa.</p>`
              : versions.length === 1
                ? `<p class="sm-muted-sm">Đã lưu <strong>${escHtml(versions[0].label)}</strong> (${versions[0].wordCount} từ). Lưu thêm 1 phiên bản sau khi sửa để xem đối chiếu thay đổi từng từ.</p>`
                : `
              <div class="sm-diff-box">
                ${buildWordDiffHtml(versions[safeLeft].text, versions[safeRight].text)}
              </div>
              <div class="sm-muted-sm">Màu xanh lá là từ mới thêm, màu đỏ gạch ngang là từ đã xóa hoặc sửa.</div>
            `
          }
        </div>
      </div>
    `;
  }

  function render() {
    const prompts = getAllWritingPrompts();
    const prompt = ensurePrompt();
    const storageErr = getStorageError();

    if (!prompt) {
      root.innerHTML = `<div class="sm-scroll"><div class="sm-empty-state"><h4>Chưa có đề viết nào</h4><p class="sm-muted-sm">Hãy nhập Unit có bài viết tại tab Tổng quan &amp; Unit.</p></div></div>`;
      return;
    }

    const rec = getWritingRecord(prompt.id);
    const suggestedVocab = getSuggestedVocabForPrompt(prompt);

    root.innerHTML = `
      <div class="st-ribbon">
        <div class="st-ribbon__group">
          <select id="sm-wr-prompt-select" class="st-select sm-select-wide" aria-label="Chọn đề viết">
            ${prompts
              .map(
                (p) =>
                  `<option value="${escHtml(p.id)}" ${p.id === prompt.id ? "selected" : ""}>[${escHtml(p.typeLabel)}] ${escHtml(p.titleVi)}</option>`
              )
              .join("")}
          </select>
          <span class="sm-badge">${escHtml(rec.wordTarget)} từ</span>
        </div>
        <div class="st-ribbon__group">
          <span class="sm-muted-sm" id="sm-wr-autosave-status">${rec.updatedAt ? "✓ Đã tự lưu nháp" : "Sẵn sàng viết"}</span>
        </div>
      </div>

      <div class="sm-scroll">
        ${storageErr ? `<div class="sm-banner sm-banner--err">${escHtml(storageErr)}</div>` : ""}

        <div class="sm-stepper-bar" role="tablist" aria-label="5 bước luyện viết">
          ${STEPS.map(
            (st) => `
            <button type="button" class="sm-step-btn ${rec.step === st.num ? "is-active" : ""}" data-wr-step="${st.num}">
              ${st.label}
            </button>
          `
          ).join("")}
        </div>

        ${renderStepBody(prompt, rec, suggestedVocab)}
      </div>
    `;
  }

  function scheduleAutosave(promptId, patch) {
    const statusEl = root.querySelector("#sm-wr-autosave-status");
    if (statusEl) statusEl.textContent = "Đang lưu nháp…";
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      saveWritingRecord(promptId, patch);
    }, 320);
  }

  root.addEventListener("input", (e) => {
    const prompt = ensurePrompt();
    if (!prompt) return;

    if (e.target.dataset.wrOutline) {
      const key = e.target.dataset.wrOutline;
      const rec = getWritingRecord(prompt.id);
      const nextOutline = { ...(rec.outline || {}), [key]: e.target.value };
      scheduleAutosave(prompt.id, { outline: nextOutline });
      return;
    }

    if (e.target.id === "sm-wr-draft") {
      const val = e.target.value;
      const meter = root.querySelector(".sm-word-meter");
      if (meter) {
        const rec = getWritingRecord(prompt.id);
        meter.outerHTML = renderWordMeter(countEnglishWords(val), rec.wordTarget);
      }
      scheduleAutosave(prompt.id, { draftText: val });
      return;
    }

    if (e.target.id === "sm-wr-revision") {
      const val = e.target.value;
      const meter = root.querySelector(".sm-word-meter");
      if (meter) {
        const rec = getWritingRecord(prompt.id);
        meter.outerHTML = renderWordMeter(countEnglishWords(val), rec.wordTarget);
      }
      scheduleAutosave(prompt.id, { revisionText: val });
    }
  });

  root.addEventListener("change", (e) => {
    const prompt = ensurePrompt();
    if (!prompt) return;

    if (e.target.id === "sm-wr-prompt-select") {
      selectedPromptId = e.target.value;
      diffLeftIdx = 0;
      diffRightIdx = -1;
      render();
      return;
    }

    if (e.target.id === "sm-diff-left") {
      diffLeftIdx = Number(e.target.value);
      render();
      return;
    }

    if (e.target.id === "sm-diff-right") {
      diffRightIdx = Number(e.target.value);
      render();
      return;
    }

    if (e.target.dataset.wrAnalysis !== undefined) {
      const rec = getWritingRecord(prompt.id);
      const next = { ...(rec.analysisChecked || {}), [e.target.dataset.wrAnalysis]: e.target.checked };
      saveWritingRecord(prompt.id, { analysisChecked: next });
      return;
    }

    if (e.target.dataset.wrCheck !== undefined) {
      const rec = getWritingRecord(prompt.id);
      const next = { ...(rec.checklistChecked || {}), [e.target.dataset.wrCheck]: e.target.checked };
      saveWritingRecord(prompt.id, { checklistChecked: next });
    }
  });

  root.addEventListener("click", (e) => {
    const prompt = ensurePrompt();
    if (!prompt) return;

    const speakBtn = e.target.closest("[data-wr-speak]");
    if (speakBtn) {
      appBridge.speakText(speakBtn.dataset.wrSpeak);
      return;
    }

    const insertBtn = e.target.closest("[data-wr-insert]");
    if (insertBtn) {
      const ta = root.querySelector("#sm-wr-draft");
      if (ta) {
        const phrase = insertBtn.dataset.wrInsert;
        const start = ta.selectionStart ?? ta.value.length;
        const end = ta.selectionEnd ?? ta.value.length;
        const prefix = start > 0 && !/\s$/.test(ta.value.slice(0, start)) ? " " : "";
        ta.value = ta.value.slice(0, start) + prefix + phrase + " " + ta.value.slice(end);
        ta.focus();
        saveWritingRecord(prompt.id, { draftText: ta.value });
      }
      return;
    }

    const stepBtn = e.target.closest("[data-wr-step]");
    if (stepBtn) {
      const nextStep = Number(stepBtn.dataset.wrStep);
      const rec = getWritingRecord(prompt.id);
      const patch = { step: nextStep };
      if (nextStep === 5 && !rec.revisionText?.trim() && rec.draftText?.trim()) {
        patch.revisionText = rec.draftText;
      }
      saveWritingRecord(prompt.id, patch);
      return;
    }

    const targetBtn = e.target.closest("[data-wr-target]");
    if (targetBtn) {
      saveWritingRecord(prompt.id, { wordTarget: targetBtn.dataset.wrTarget });
      return;
    }

    const rubricBtn = e.target.closest("[data-wr-rubric]");
    if (rubricBtn) {
      const [key, val] = rubricBtn.dataset.wrRubric.split(":");
      const rec = getWritingRecord(prompt.id);
      saveWritingRecord(prompt.id, {
        rubricScores: { ...(rec.rubricScores || {}), [key]: Number(val) },
      });
      return;
    }

    const actBtn = e.target.closest("[data-wr-action]");
    if (!actBtn) return;
    const act = actBtn.dataset.wrAction;

    if (act === "copy-outline-to-draft") {
      const rec = getWritingRecord(prompt.id);
      const seed = buildOutlineDraftSeed(prompt, rec.outline);
      if (!seed) {
        appBridge.showToast("Hãy điền ít nhất một ô dàn ý trước khi chép sang bản nháp.");
        return;
      }
      saveWritingRecord(prompt.id, { draftText: seed, step: 3 });
      appBridge.showToast("Đã chuyển dàn ý sang bản nháp.");
    } else if (act === "save-draft-version") {
      const ta = root.querySelector("#sm-wr-draft");
      const text = ta ? ta.value : getWritingRecord(prompt.id).draftText;
      if (!text.trim()) {
        appBridge.showToast("Hãy viết nội dung trước khi lưu phiên bản.");
        return;
      }
      saveWritingRecord(prompt.id, { draftText: text });
      saveWritingVersionSnapshot(prompt.id, text, `Nháp v${getWritingRecord(prompt.id).versions.length + 1}`);
      appBridge.showToast("Đã lưu phiên bản nháp!");
    } else if (act === "save-revision-version") {
      const ta = root.querySelector("#sm-wr-revision");
      const text = ta ? ta.value : getWritingRecord(prompt.id).revisionText;
      if (!text.trim()) {
        appBridge.showToast("Hãy nhập nội dung bản sửa trước khi lưu phiên bản.");
        return;
      }
      saveWritingRecord(prompt.id, { revisionText: text });
      saveWritingVersionSnapshot(prompt.id, text, `Bản sửa v${getWritingRecord(prompt.id).versions.length + 1}`);
      diffRightIdx = -1;
      appBridge.showToast("Đã lưu phiên bản sửa mới — xem đối chiếu thay đổi bên dưới!");
    } else if (act === "unlock-sample") {
      saveWritingRecord(prompt.id, { sampleUnlocked: true });
    }
  });

  subscribeSummitStore(() => {
    // Avoid clobbering active textarea focus while user is actively typing
    const activeId = document.activeElement?.id;
    if (
      activeId === "sm-wr-draft" ||
      activeId === "sm-wr-revision" ||
      activeId?.startsWith("wr-ol-")
    ) {
      const statusEl = root.querySelector("#sm-wr-autosave-status");
      if (statusEl) statusEl.textContent = "✓ Đã tự lưu nháp";
      return;
    }
    render();
  });

  render();

  return {
    openPrompt(promptId) {
      if (promptId && getWritingPromptById(promptId)) {
        selectedPromptId = promptId;
      }
      render();
    },
    render,
  };
}
