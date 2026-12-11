import React, { useLayoutEffect, useRef, useState } from "react";
import { IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";

/**
 * Floating speaker toolbar positioned right next to selected English text.
 * Automatically flips below/above selection and clamps horizontally if near viewport edge!
 */
export function SelectionAudioBar({ selectionInfo, onClose }) {
  const { prefs, speakText, stopSpeech } = useAudio();
  const barRef = useRef(null);
  const [pos, setPos] = useState({ left: 16, top: 16 });

  useLayoutEffect(() => {
    if (!selectionInfo?.rect || !barRef.current) return;
    const { rect } = selectionInfo;
    const barW = barRef.current.offsetWidth || 300;
    const barH = barRef.current.offsetHeight || 72;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left + rect.width / 2 - barW / 2;
    left = Math.max(12, Math.min(vw - barW - 12, left));

    // Prefer placing above selection; automatically flip below if close to top edge
    let top = rect.top - barH - 10;
    if (top < 72) {
      top = rect.bottom + 10;
    }
    if (top + barH > vh - 12) {
      top = Math.max(12, vh - barH - 12);
    }

    setPos({ left: Math.round(left), top: Math.round(top) });
  }, [selectionInfo]);

  if (!selectionInfo) return null;

  const wordCount = selectionInfo.text.split(/\s+/).filter(Boolean).length;
  const previewText = selectionInfo.hasHiddenChar
    ? `Đang ẩn chữ · Nghe phát âm (${wordCount} từ)`
    : selectionInfo.text;

  return (
    <div
      ref={barRef}
      className="vq-sel-bar"
      role="toolbar"
      aria-label="Nghe đoạn tiếng Anh đã chọn"
      style={{ left: pos.left, top: pos.top }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="vq-sel-bar__preview">{previewText}</div>
      <button
        type="button"
        className="vq-btn vq-btn--sm vq-btn--primary"
        onClick={() => speakText(selectionInfo.text)}
      >
        <IconSpeaker size={15} />
        <span>Nghe đoạn chọn</span>
      </button>
      <button
        type="button"
        className="vq-btn vq-btn--sm"
        onClick={() => speakText(selectionInfo.text, { lang: prefs.locale, rate: 0.5 })}
      >
        Chậm 0.5x
      </button>
      <button type="button" className="vq-btn vq-btn--sm" onClick={stopSpeech}>
        Dừng
      </button>
      <button type="button" className="vq-btn vq-btn--sm" onClick={onClose}>
        Đóng
      </button>
    </div>
  );
}
