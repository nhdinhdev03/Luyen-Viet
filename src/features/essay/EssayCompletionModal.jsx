import React from "react";
import { Modal } from "../../components/Modal.jsx";
import { IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { lookupLocalMeaning } from "../../lib/essay-engine.js";

export function EssayCompletionModal({ open, onClose, metrics, weakWords, wordDictCache, onRestart }) {
  const { speakText } = useAudio();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Đã hoàn thành toàn bộ bài essay"
      footer={
        <>
          <button type="button" className="vq-btn" onClick={onClose}>
            Xem lại khung gõ
          </button>
          <button type="button" className="vq-btn vq-btn--primary" onClick={onRestart}>
            Gõ lại bài essay này
          </button>
        </>
      }
    >
      <div className="vq-summary-grid">
        <div className="vq-metric-box">
          <span>Tốc độ gõ</span>
          <strong>{metrics.wpm} WPM</strong>
        </div>
        <div className="vq-metric-box">
          <span>Tỷ lệ chính xác</span>
          <strong style={{ color: "var(--vq-ok)" }}>{metrics.accuracy}%</strong>
        </div>
        <div className="vq-metric-box">
          <span>Số lần mở gợi ý</span>
          <strong>{metrics.hints}</strong>
        </div>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span className="vq-kicker">Danh sách từ cần ôn lại</span>
          <span className="vq-badge">{weakWords.length} từ</span>
        </div>

        {!weakWords.length ? (
          <div className="vq-alert vq-alert--ok">
            Bạn đã hoàn thành toàn bộ bài viết mà không mắc lỗi hay mở gợi ý nào.
          </div>
        ) : (
          <div className="vq-chips-wrap">
            {weakWords.map((word) => (
              <button
                key={word}
                type="button"
                className="vq-word-chip"
                onClick={() => speakText(word)}
              >
                <span className="vq-word-chip__en" lang="en" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  {word} <IconSpeaker size={13} />
                </span>
                <span className="vq-word-chip__vn">
                  {lookupLocalMeaning(word, wordDictCache) || "từ vựng ngữ cảnh"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
