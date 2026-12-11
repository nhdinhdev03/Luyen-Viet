import React, { useEffect, useRef, useState } from "react";
import { IconCheck, IconCross, IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { buildMaskedHint, gradeTypedAnswer } from "../../lib/study-engine.js";

export function LearnView({
  session,
  itemMap,
  pendingFeedback,
  onSubmitAnswer,
  onContinueAfterFeedback,
  onChangeStyle,
  onRestart,
}) {
  const { speakText } = useAudio();
  const [typedValue, setTypedValue] = useState("");
  const [hintChars, setHintChars] = useState(0);
  const inputRef = useRef(null);
  const nextBtnRef = useRef(null);

  // Active step is either the one we just answered (showing feedback) or current queue[0]
  const activeStep = pendingFeedback ? pendingFeedback.step : session.queue[0];
  const currentItem = activeStep ? itemMap.get(activeStep.itemId) : null;

  const total = session.orderIds.length;
  const mastered = session.masteredIds.length;
  const pct = total ? Math.min(100, Math.round((mastered / total) * 100)) : 0;

  // Reset local input when moving to next step, and auto-advance smoothly on correct answers
  useEffect(() => {
    if (!pendingFeedback) {
      setTypedValue("");
      setHintChars(0);
      if (activeStep?.task === "type") {
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      }
      return undefined;
    }

    requestAnimationFrame(() => nextBtnRef.current?.focus({ preventScroll: true }));
    if (pendingFeedback.isCorrect) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const timer = setTimeout(() => {
        onContinueAfterFeedback();
      }, reduced ? 280 : 680);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeStep?.stepId, pendingFeedback, onContinueAfterFeedback]);

  // Keyboard shortcuts: 1-4 for MCQ, Enter/Space for Continue
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (pendingFeedback && !inInput) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onContinueAfterFeedback();
        }
        return;
      }
      if (
        !pendingFeedback &&
        !inInput &&
        activeStep?.task === "mcq" &&
        ["1", "2", "3", "4"].includes(e.key)
      ) {
        const opt = activeStep.options?.[Number(e.key) - 1];
        if (opt && currentItem) {
          e.preventDefault();
          onSubmitAnswer({
            isCorrect: opt.id === currentItem.id,
            userAnswerId: opt.id,
            userAnswerLabel: opt.label,
          });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingFeedback, activeStep, currentItem, onSubmitAnswer, onContinueAfterFeedback]);

  if (!activeStep || !currentItem) return null;

  const handleTypeSubmit = (e) => {
    e?.preventDefault();
    if (pendingFeedback) return;
    const clean = typedValue.trim();
    if (!clean) {
      inputRef.current?.focus();
      return;
    }
    const ok = gradeTypedAnswer(clean, currentItem.term);
    onSubmitAnswer({ isCorrect: ok, userAnswerId: clean, userAnswerLabel: clean });
  };

  const handleRequestHint = () => {
    const letters = (currentItem.term.match(/[a-zA-Z0-9]/g) || []).length;
    const maxHints = Math.max(1, letters - 1);
    setHintChars((prev) => Math.min(maxHints, prev + 1));
    inputRef.current?.focus();
  };

  return (
    <div className="vq-stack">
      {/* Mode sub-controls & Progress */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div className="vq-seg" role="group" aria-label="Dạng câu hỏi Học">
          {[
            ["mixed", "Kết hợp"],
            ["mcq", "Chọn nghĩa"],
            ["type", "Gõ từ"],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={session.style === val ? "is-active" : ""}
              aria-pressed={session.style === val}
              onClick={() => onChangeStyle(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" className="vq-btn vq-btn--sm" onClick={onRestart}>
          Học lại
        </button>
      </div>

      <div className="vq-study-progress-row">
        <span className="vq-badge vq-badge--accent">
          {mastered} / {total} đã thuộc
        </span>
        <div className="vq-progress">
          <div className="vq-progress__fill" style={{ width: `${pct}%` }} />
        </div>
        <span style={{ fontSize: 13, color: "var(--vq-muted)", whiteSpace: "nowrap" }}>
          Còn {session.queue.length} lượt
        </span>
      </div>

      {/* Focused Single Question Card */}
      <div className="vq-question-card">
        <div className="vq-question-card__head">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <span className="vq-kicker">
              {activeStep.task === "mcq"
                ? "Chọn nghĩa tiếng Việt đúng"
                : "Gõ từ hoặc cụm tiếng Anh"}
            </span>
            {currentItem.pos ? <span className="vq-term-row__pos">{currentItem.pos}</span> : null}
            {activeStep.isRetry ? (
              <span className="vq-badge vq-badge--warn">Lặp lại từ sai</span>
            ) : null}
          </div>

          <button
            type="button"
            className="vq-btn vq-btn--sm"
            aria-label={`Nghe phát âm ${currentItem.term}`}
            onClick={() => speakText(currentItem.term)}
          >
            <IconSpeaker size={16} />
            <span>Nghe</span>
          </button>
        </div>

        <div
          className="vq-question-card__prompt"
          lang={activeStep.task === "mcq" ? "en" : "vi"}
        >
          {activeStep.task === "mcq" ? currentItem.term : currentItem.meaning}
        </div>

        {/* Answer Zone */}
        {activeStep.task === "mcq" ? (
          <div className="vq-options-grid">
            {(activeStep.options || []).map((opt, idx) => {
              let cls = "vq-option-btn";
              if (pendingFeedback) {
                if (opt.id === currentItem.id) cls += " is-correct";
                else if (pendingFeedback.userAnswerId === opt.id) cls += " is-wrong";
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cls}
                  disabled={Boolean(pendingFeedback)}
                  onClick={() =>
                    onSubmitAnswer({
                      isCorrect: opt.id === currentItem.id,
                      userAnswerId: opt.id,
                      userAnswerLabel: opt.label,
                    })
                  }
                >
                  <span className="vq-option-btn__num">{idx + 1}</span>
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleTypeSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {hintChars > 0 ? (
              <div
                className="vq-alert vq-alert--warn"
                style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.06em" }}
              >
                Gợi ý: {buildMaskedHint(currentItem.term, hintChars)}
              </div>
            ) : null}

            <div className="vq-type-row">
              <input
                ref={inputRef}
                type="text"
                className="vq-input"
                lang="en"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={Boolean(pendingFeedback)}
                value={pendingFeedback ? pendingFeedback.userAnswerLabel : typedValue}
                onChange={(e) => setTypedValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Tab" && !pendingFeedback) {
                    e.preventDefault();
                    handleRequestHint();
                  }
                }}
                placeholder="Gõ từ hoặc cụm tiếng Anh rồi nhấn Enter…"
              />
              <button
                type="button"
                className="vq-btn"
                disabled={Boolean(pendingFeedback)}
                onClick={handleRequestHint}
              >
                Gợi ý 1 chữ
              </button>
              <button
                type="submit"
                className="vq-btn vq-btn--primary"
                disabled={Boolean(pendingFeedback)}
              >
                Kiểm tra
              </button>
            </div>
          </form>
        )}

        {/* Answer Feedback (Icon + Text + Primary Continue Action) */}
        {pendingFeedback ? (
          <div
            className={`vq-feedback-box ${pendingFeedback.isCorrect ? "is-ok" : "is-err"}`}
            role="status"
            aria-live="polite"
          >
            <div style={{ flex: "1 1 260px" }}>
              <div
                className="vq-feedback-box__title"
                style={{ color: pendingFeedback.isCorrect ? "var(--vq-ok)" : "var(--vq-err)" }}
              >
                {pendingFeedback.isCorrect ? <IconCheck /> : <IconCross />}
                <span>
                  {pendingFeedback.isCorrect
                    ? "Chính xác!"
                    : "Chưa đúng — từ này sẽ lặp lại trong lượt ôn"}
                </span>
              </div>
              <div style={{ marginTop: 4, fontSize: 14.5 }}>
                <strong lang="en">{currentItem.term}</strong>
                {currentItem.pos ? ` (${currentItem.pos})` : ""} — {currentItem.meaning}
              </div>
              {currentItem.example ? (
                <div style={{ marginTop: 3, fontSize: 13.5, fontStyle: "italic", color: "var(--vq-muted)" }} lang="en">
                  Ví dụ: {currentItem.example}
                </div>
              ) : null}
            </div>

            <button
              ref={nextBtnRef}
              type="button"
              className="vq-btn vq-btn--primary"
              onClick={onContinueAfterFeedback}
            >
              {session.completed ? "Xem kết quả →" : "Tiếp tục →"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
