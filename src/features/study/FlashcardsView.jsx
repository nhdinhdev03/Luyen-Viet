import React, { useEffect, useRef, useState } from "react";
import { IconCheck, IconCross, IconFlip, IconShuffle, IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { useHighlightTranslate } from "../../context/HighlightTranslateContext.jsx";

export function FlashcardsView({
  session,
  itemMap,
  onMarkCard,
  onNavigateIndex,
  onToggleShuffle,
  onReset,
}) {
  const { speakText } = useAudio();
  const { htPrefs, selection, shouldSuppressClick } = useHighlightTranslate();
  const [flipped, setFlipped] = useState(false);
  const flipTimerRef = useRef(null);

  const total = session.orderIds.length;
  const idx = Math.min(Math.max(0, session.currentIndex), Math.max(0, total - 1));
  const currentId = session.orderIds[idx];
  const card = itemMap.get(currentId);
  const doneCount = Object.keys(session.results || {}).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  // Reset flip when moving to a different card
  useEffect(() => {
    setFlipped(false);
  }, [currentId, idx]);

  // Keyboard shortcuts: Space flips card, ArrowLeft/Right moves
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === " ") {
        // Don't hijack Space when a button already has focus
        if (tag === "BUTTON") return;
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (e.key === "ArrowLeft" && idx > 0) {
        e.preventDefault();
        onNavigateIndex(idx - 1);
      } else if (e.key === "ArrowRight" && idx < total - 1) {
        e.preventDefault();
        onNavigateIndex(idx + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [idx, total, onNavigateIndex]);

  // Cancel pending card flip when a highlight translation opens or on unmount
  useEffect(() => {
    if (selection) {
      clearTimeout(flipTimerRef.current);
    }
  }, [selection]);

  useEffect(() => {
    return () => clearTimeout(flipTimerRef.current);
  }, []);

  if (!card) return null;

  const existingVerdict = session.results?.[card.id];

  return (
    <div className="vq-stack">
      {/* Progress */}
      <div className="vq-study-progress-row">
        <span className="vq-badge vq-badge--accent">
          Thẻ {idx + 1} / {total}
        </span>
        <div className="vq-progress">
          <div className="vq-progress__fill" style={{ width: `${pct}%` }} />
        </div>
        <span style={{ fontSize: 13, color: "var(--vq-muted)", whiteSpace: "nowrap" }}>
          {doneCount}/{total} đã đánh dấu
        </span>
      </div>

      {/* Main Flashcard: independent Flip and Audio controls; scrollable body for long terms */}
      <div className="vq-flashcard">
        <div className="vq-flashcard__head">
          <span className="vq-kicker">
            {flipped ? "Mặt sau" : "Mặt trước"}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              aria-label={`Nghe phát âm ${card.term}`}
              onClick={() => speakText(card.term)}
            >
              <IconSpeaker size={16} />
              <span>Nghe từ</span>
            </button>
            <button
              type="button"
              className="vq-btn vq-btn--sm vq-btn--soft"
              aria-pressed={flipped}
              onClick={() => setFlipped((v) => !v)}
            >
              <IconFlip size={16} />
              <span>Lật thẻ</span>
            </button>
          </div>
        </div>

        <div
          key={`${card.id}-${flipped ? "back" : "front"}`}
          className="vq-flashcard__body"
          role="region"
          aria-live="polite"
          onClick={(e) => {
            clearTimeout(flipTimerRef.current);
            if (e.target.closest("button") || e.detail >= 2 || shouldSuppressClick()) return;
            if (!htPrefs.enabled) {
              setFlipped((v) => !v);
              return;
            }
            flipTimerRef.current = setTimeout(() => {
              if (!shouldSuppressClick()) {
                setFlipped((v) => !v);
              }
            }, 220);
          }}
          onDoubleClick={() => {
            clearTimeout(flipTimerRef.current);
          }}
        >
          {!flipped ? (
            <>
              <div className="vq-flashcard__term" lang="en">
                {card.term}
              </div>
              {card.pos ? <span className="vq-term-row__pos">{card.pos}</span> : null}
              <p style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
                Chạm vào thẻ hoặc bấm «Lật thẻ» (Space) để xem nghĩa tiếng Việt
              </p>
            </>
          ) : (
            <>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--vq-muted)" }} lang="en">
                {card.term}
              </div>
              {card.pos ? <span className="vq-term-row__pos">{card.pos}</span> : null}
              <div className="vq-flashcard__meaning">{card.meaning}</div>
              {card.example ? (
                <div className="vq-flashcard__example" lang="en">
                  <span>“{card.example}”</span>
                  <button
                    type="button"
                    className="vq-btn vq-btn--sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakText(card.example);
                    }}
                  >
                    <IconSpeaker size={15} />
                    <span>Nghe ví dụ</span>
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="vq-flashcard__foot">
          <span style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
            {existingVerdict === "known"
              ? "Đã đánh dấu: Đã nhớ"
              : existingVerdict === "review"
                ? "Đã đánh dấu: Cần ôn"
                : "Đánh dấu mức độ nhớ bên dưới"}
          </span>
          <span className="vq-flashcard__kb-hint" style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
            Phím ← / → chuyển thẻ
          </span>
        </div>
      </div>

      {/* STABLE bottom verdict buttons — position never shifts when card flips! */}
      <div className="vq-fc-verdict-row">
        <button
          type="button"
          className={`vq-btn ${existingVerdict === "review" ? "vq-btn--danger is-armed" : "vq-btn--danger"}`}
          onClick={() => onMarkCard(card.id, "review")}
        >
          <IconCross size={17} />
          <span>Cần ôn</span>
        </button>

        <button
          type="button"
          className="vq-btn vq-btn--primary"
          onClick={() => onMarkCard(card.id, "known")}
        >
          <IconCheck size={17} />
          <span>Đã nhớ</span>
        </button>
      </div>

      {/* Secondary navigation & shuffle row */}
      <div className="vq-fc-nav-row">
        <button
          type="button"
          className={`vq-btn vq-btn--sm ${session.shuffled ? "is-active" : ""}`}
          aria-pressed={session.shuffled}
          onClick={onToggleShuffle}
        >
          <IconShuffle size={15} />
          <span>{session.shuffled ? "Đang trộn thẻ" : "Trộn thẻ"}</span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="vq-btn vq-btn--sm"
            disabled={idx <= 0}
            onClick={() => onNavigateIndex(idx - 1)}
          >
            ← Trước
          </button>
          <button
            type="button"
            className="vq-btn vq-btn--sm"
            disabled={idx >= total - 1}
            onClick={() => onNavigateIndex(idx + 1)}
          >
            Sau →
          </button>
        </div>

        <button type="button" className="vq-btn vq-btn--sm" onClick={onReset}>
          Học lại từ đầu
        </button>
      </div>
    </div>
  );
}
