import React, { useState } from "react";
import { IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";

export function TestView({
  session,
  itemMap,
  maxCount,
  onUpdateAnswer,
  onSelectIndex,
  onSubmitTest,
  onReconfigure,
}) {
  const { speakText } = useAudio();
  const [countInput, setCountInput] = useState(String(session.questionCount));

  const qs = session.questions || [];
  const idx = Math.min(Math.max(0, session.currentIndex || 0), Math.max(0, qs.length - 1));
  const q = qs[idx];
  const item = q ? itemMap.get(q.itemId) : null;
  const answeredCount = qs.filter((x) => x.answered).length;
  const pct = qs.length ? Math.round((answeredCount / qs.length) * 100) : 0;

  const presetCounts = Array.from(
    new Set([5, 10, 20, maxCount].filter((n) => n >= 1 && n <= maxCount))
  ).sort((a, b) => a - b);

  if (!q || !item) return null;

  return (
    <div className="vq-stack">
      {/* Test Configuration Bar */}
      <div className="vq-test-config">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <label htmlFor="test-count-input" style={{ fontSize: 13.5, fontWeight: 600 }}>
            Số câu (1–{maxCount}):
          </label>
          <input
            id="test-count-input"
            type="number"
            min={1}
            max={maxCount}
            className="vq-input"
            style={{ width: 78 }}
            value={countInput}
            onChange={(e) => setCountInput(e.target.value)}
            onBlur={() => {
              const n = Math.max(1, Math.min(maxCount, Number(countInput) || 1));
              setCountInput(String(n));
              if (n !== session.questionCount) onReconfigure({ questionCount: n });
            }}
          />
          {presetCounts.map((n) => (
            <button
              key={n}
              type="button"
              className={`vq-btn vq-btn--sm ${session.questionCount === n ? "is-active" : ""}`}
              onClick={() => {
                setCountInput(String(n));
                onReconfigure({ questionCount: n });
              }}
            >
              {n === maxCount ? `Tất cả (${n})` : `${n} câu`}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {!session.forcedWritten ? (
            <select
              className="vq-select"
              style={{ width: "auto" }}
              aria-label="Dạng câu hỏi kiểm tra"
              value={session.format}
              onChange={(e) => onReconfigure({ format: e.target.value })}
            >
              <option value="auto">Kết hợp (Trắc nghiệm + Gõ từ)</option>
              <option value="mcq">Trắc nghiệm 4 lựa chọn</option>
              <option value="written">Tự gõ đáp án</option>
            </select>
          ) : null}
          <button
            type="button"
            className="vq-btn vq-btn--sm"
            onClick={() => onReconfigure({ regen: true })}
          >
            Tạo đề mới
          </button>
        </div>
      </div>

      {session.forcedWritten ? (
        <div className="vq-alert vq-alert--warn">
          Phạm vi hiện tại có <strong>{maxCount} mục từ</strong> (chưa đủ 4 nghĩa khác nhau cho trắc
          nghiệm), nên bài kiểm tra tự động dùng dạng <strong>tự gõ đáp án</strong>.
        </div>
      ) : null}

      {/* Progress & Question Number Navigator */}
      <div className="vq-study-progress-row">
        <span className="vq-badge vq-badge--accent">
          Câu {idx + 1} / {qs.length}
        </span>
        <div className="vq-progress">
          <div className="vq-progress__fill" style={{ width: `${pct}%` }} />
        </div>
        <span style={{ fontSize: 13, color: "var(--vq-muted)", whiteSpace: "nowrap" }}>
          Đã làm {answeredCount}/{qs.length}
        </span>
      </div>

      <div className="vq-q-pills" role="navigation" aria-label="Chọn câu hỏi">
        {qs.map((qq, i) => (
          <button
            key={qq.itemId + "-" + i}
            type="button"
            className={`vq-q-pill ${i === idx ? "is-current" : ""} ${qq.answered ? "is-answered" : ""}`}
            aria-current={i === idx ? "step" : undefined}
            onClick={() => onSelectIndex(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>

      {/* Focused Single Question Card */}
      <div className="vq-question-card">
        <div className="vq-question-card__head">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <span className="vq-kicker">
              Câu {idx + 1}/{qs.length} ·{" "}
              {q.qType === "mcq" ? "Chọn nghĩa đúng" : "Gõ từ tiếng Anh"}
            </span>
            {item.pos ? <span className="vq-term-row__pos">{item.pos}</span> : null}
          </div>

          {q.qType === "mcq" ? (
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              aria-label={`Nghe phát âm ${item.term}`}
              onClick={() => speakText(item.term)}
            >
              <IconSpeaker size={16} />
              <span>Nghe</span>
            </button>
          ) : null}
        </div>

        <div className="vq-question-card__prompt" lang={q.qType === "mcq" ? "en" : "vi"}>
          {q.qType === "mcq" ? item.term : item.meaning}
        </div>

        {q.qType === "mcq" ? (
          <div className="vq-options-grid">
            {q.options.map((opt, oIdx) => (
              <button
                key={opt.id}
                type="button"
                className={`vq-option-btn ${q.userAnswer === opt.id ? "is-selected" : ""}`}
                aria-pressed={q.userAnswer === opt.id}
                onClick={() => onUpdateAnswer(idx, opt.id)}
              >
                <span className="vq-option-btn__num">{oIdx + 1}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        ) : (
          <input
            type="text"
            className="vq-input"
            lang="en"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={q.userAnswer}
            onChange={(e) => onUpdateAnswer(idx, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && idx < qs.length - 1) {
                e.preventDefault();
                onSelectIndex(idx + 1);
              }
            }}
            placeholder="Gõ từ hoặc cụm tiếng Anh tương ứng…"
          />
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            paddingTop: 6,
            borderTop: "1px solid var(--vq-line)",
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="vq-btn"
              disabled={idx <= 0}
              onClick={() => onSelectIndex(idx - 1)}
            >
              ← Câu trước
            </button>
            {idx < qs.length - 1 ? (
              <button
                type="button"
                className="vq-btn vq-btn--soft"
                onClick={() => onSelectIndex(idx + 1)}
              >
                Câu sau →
              </button>
            ) : null}
          </div>

          <button
            type="button"
            className="vq-btn vq-btn--primary"
            onClick={onSubmitTest}
          >
            Nộp bài ({answeredCount}/{qs.length} câu)
          </button>
        </div>
      </div>
    </div>
  );
}
