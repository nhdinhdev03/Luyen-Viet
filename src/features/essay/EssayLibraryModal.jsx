import React, { useRef, useState } from "react";
import { Modal } from "../../components/Modal.jsx";
import { useApp } from "../../context/AppContext.jsx";
import {
  buildAutoTitle,
  normalizeEnglishText,
  splitIntoSentences,
  translateSentenceMyMemory,
  translateTextGtx,
} from "../../lib/essay-engine.js";

export function EssayLibraryModal({
  open,
  onClose,
  currentEssayId,
  onSelectEssay,
  onSaveEssay,
  onDeleteEssay,
  onClearAllEssays,
}) {
  const { essays, showToast } = useApp();
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [enText, setEnText] = useState("");
  const [vnText, setVnText] = useState("");
  const [translating, setTranslating] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);

  const enRef = useRef(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setEnText("");
    setVnText("");
  };

  const handleStartEdit = (essay) => {
    setEditingId(essay.id);
    setTitle(essay.title || "");
    setEnText(essay.en || "");
    setVnText(Array.isArray(essay.vn) ? essay.vn.join("\n") : "");
    enRef.current?.focus();
  };

  const handleAutoTranslate = async () => {
    const sentences = splitIntoSentences(enText);
    if (!sentences.length) {
      enRef.current?.focus();
      showToast("Hãy nhập văn bản tiếng Anh để tách câu và dịch.");
      return;
    }
    setTranslating(true);
    try {
      const results = await Promise.all(
        sentences.map(async (trimmed) => {
          const gtx = await translateTextGtx(trimmed);
          if (gtx) return gtx.replace(/\s+/g, " ").trim();
          const mm = await translateSentenceMyMemory(trimmed);
          return mm || trimmed;
        })
      );
      setVnText(results.join("\n"));
      showToast(`Đã tách và dịch ${sentences.length} câu.`);
    } finally {
      setTranslating(false);
    }
  };

  const handleSave = () => {
    const cleanEn = normalizeEnglishText(enText);
    if (!cleanEn || !splitIntoSentences(cleanEn).length) {
      enRef.current?.focus();
      showToast("Hãy dán đoạn văn tiếng Anh hợp lệ trước khi lưu.");
      return;
    }
    const finalTitle = title.trim() || buildAutoTitle(cleanEn);
    const vnArray = vnText
      .trim()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    onSaveEssay({
      editingId,
      title: finalTitle,
      en: cleanEn,
      vn: vnArray,
    });
    resetForm();
    onClose();
  };

  const handleClearAll = () => {
    if (!clearArmed) {
      setClearArmed(true);
      setTimeout(() => setClearArmed(false), 3500);
      return;
    }
    setClearArmed(false);
    onClearAllEssays();
    resetForm();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Thư viện bài essay của bạn"
      footer={
        <>
          {editingId ? (
            <button type="button" className="vq-btn" onClick={resetForm}>
              Hủy sửa
            </button>
          ) : null}
          <button
            type="button"
            className="vq-btn"
            onClick={() => {
              resetForm();
              enRef.current?.focus();
            }}
          >
            Xóa ô nhập
          </button>
          <button type="button" className="vq-btn vq-btn--primary" onClick={handleSave}>
            {editingId ? "Cập nhật và luyện bài này" : "Lưu và luyện bài này"}
          </button>
        </>
      }
    >
      {/* Saved essays */}
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 8,
            gap: 8,
          }}
        >
          <span className="vq-kicker">Bài đã lưu ({essays.length})</span>
          {essays.length >= 2 ? (
            <button
              type="button"
              className={`vq-btn vq-btn--sm vq-btn--danger ${clearArmed ? "is-armed" : ""}`}
              onClick={handleClearAll}
            >
              {clearArmed ? "Nhấn lại để xóa hết" : "Xóa tất cả"}
            </button>
          ) : null}
        </div>

        {!essays.length ? (
          <div style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
            Chưa có bài viết nào được lưu. Dán đoạn văn tiếng Anh bên dưới để tạo bài đầu tiên.
          </div>
        ) : (
          <div className="vq-saved-list">
            {essays.map((essay) => (
              <div
                key={essay.id}
                className="vq-saved-row"
                style={
                  essay.id === currentEssayId
                    ? { borderColor: "var(--vq-accent)", background: "var(--vq-accent-soft)" }
                    : undefined
                }
              >
                <button
                  type="button"
                  className="vq-saved-row__open"
                  onClick={() => {
                    onSelectEssay(essay);
                    onClose();
                  }}
                >
                  {essay.title}
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  onClick={() => handleStartEdit(essay)}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm vq-btn--danger"
                  aria-label={`Xóa ${essay.title}`}
                  onClick={() => {
                    if (editingId === essay.id) resetForm();
                    onDeleteEssay(essay);
                  }}
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit form */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
          <span>Tiêu đề bài essay (không bắt buộc)</span>
          <input
            type="text"
            className="vq-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Để trống sẽ tự lấy theo câu đầu tiên…"
          />
        </label>

        <div className="vq-sync-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 36, gap: 6 }}>
              <label htmlFor="vq-essay-en" style={{ fontSize: 13.5, fontWeight: 600 }}>
                Văn bản tiếng Anh
              </label>
            </div>
            <textarea
              id="vq-essay-en"
              ref={enRef}
              className="vq-textarea is-mono"
              rows={6}
              lang="en"
              value={enText}
              onChange={(e) => setEnText(e.target.value)}
              placeholder="Dán đoạn văn tiếng Anh bạn muốn luyện gõ vào đây…"
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 36, gap: 6 }}>
              <label htmlFor="vq-essay-vn" style={{ fontSize: 13.5, fontWeight: 600 }}>
                Bản dịch tiếng Việt
              </label>
              <button
                type="button"
                className="vq-btn vq-btn--sm vq-btn--soft"
                disabled={translating}
                onClick={handleAutoTranslate}
              >
                {translating ? "Đang dịch…" : "Tự tách câu & dịch"}
              </button>
            </div>
            <textarea
              id="vq-essay-vn"
              className="vq-textarea"
              rows={6}
              value={vnText}
              onChange={(e) => setVnText(e.target.value)}
              placeholder="Mỗi dòng ứng với bản dịch 1 câu (hoặc nhấn Tự tách câu & dịch)…"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
