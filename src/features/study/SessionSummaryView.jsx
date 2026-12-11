import React from "react";
import { Link } from "react-router-dom";
import { IconCheck, IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";

export function SessionSummaryView({
  modeName,
  scopeTitle,
  totalStudied,
  masteredCount,
  wrongItems,
  accuracyPct,
  score10,
  onReviewWrong,
  onRestartAll,
  backToDeckUrl,
  switchToTestUrl,
}) {
  const { speakText } = useAudio();

  return (
    <div className="vq-stack vq-view-enter">
      <div className="vq-question-card">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="vq-badge vq-badge--ok">
            <IconCheck size={15} /> Hoàn thành · {modeName}
          </span>
        </div>

        <h1 style={{ fontSize: "clamp(21px, 2.6vw, 27px)" }}>
          {score10 !== undefined
            ? `Điểm kiểm tra: ${score10}/10 (${accuracyPct}%)`
            : `Đã hoàn thành phiên ${modeName}`}
        </h1>
        <p style={{ color: "var(--vq-muted)", fontSize: 14.5 }}>
          Phạm vi: <strong>{scopeTitle}</strong>
        </p>

        <div className="vq-summary-grid">
          <div className="vq-metric-box">
            <span>Số từ đã học</span>
            <strong>{totalStudied}</strong>
          </div>
          <div className="vq-metric-box">
            <span>Đã nhớ / Đúng</span>
            <strong style={{ color: "var(--vq-ok)" }}>{masteredCount}</strong>
          </div>
          <div className="vq-metric-box">
            <span>Cần ôn lại</span>
            <strong style={{ color: wrongItems.length ? "var(--vq-warn)" : "var(--vq-ok)" }}>
              {wrongItems.length}
            </strong>
          </div>
        </div>

        {/* Primary CTA */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {wrongItems.length > 0 ? (
            <button
              type="button"
              className="vq-btn vq-btn--primary"
              onClick={onReviewWrong}
            >
              Ôn lại {wrongItems.length} từ
            </button>
          ) : null}
          <button
            type="button"
            className={`vq-btn ${wrongItems.length === 0 ? "vq-btn--primary" : ""}`}
            onClick={onRestartAll}
          >
            Học lại toàn bộ
          </button>
          {switchToTestUrl ? (
            <Link to={switchToTestUrl} className="vq-btn vq-btn--soft">
              Làm bài Kiểm tra →
            </Link>
          ) : null}
          <Link to={backToDeckUrl} className="vq-btn">
            Về chi tiết bộ từ
          </Link>
        </div>
      </div>

      {/* Deduplicated Wrong Words Preview (View meaning & listen before retrying) */}
      {wrongItems.length > 0 ? (
        <section className="vq-question-card" aria-label="Danh sách từ cần ôn lại">
          <div>
            <span className="vq-kicker">Xem trước nghĩa &amp; phát âm trước khi ôn lại</span>
            <h2 style={{ fontSize: 18, marginTop: 4 }}>
              Danh sách từ cần ôn ({wrongItems.length} từ)
            </h2>
          </div>

          <div className="vq-wrong-review-list">
            {wrongItems.map((it) => (
              <div key={it.id} className="vq-wrong-item">
                <div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <span className="vq-wrong-item__term" lang="en">
                      {it.term}
                    </span>
                    {it.pos ? <span className="vq-term-row__pos">{it.pos}</span> : null}
                  </div>
                  <div className="vq-wrong-item__meaning">{it.meaning}</div>
                  {it.example ? (
                    <div className="vq-wrong-item__ex" lang="en">
                      “{it.example}”
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="vq-btn vq-btn--icon"
                  aria-label={`Nghe phát âm ${it.term}`}
                  onClick={() => speakText(it.term)}
                >
                  <IconSpeaker />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="vq-alert vq-alert--ok">
          <IconCheck />
          <span>Tuyệt vời! Bạn đã nắm chắc toàn bộ {totalStudied} mục từ trong lượt này.</span>
        </div>
      )}
    </div>
  );
}
