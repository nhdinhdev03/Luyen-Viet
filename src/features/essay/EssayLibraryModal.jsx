import React, { useEffect, useRef, useState } from "react";
import { Modal } from "../../components/Modal.jsx";
import { useApp } from "../../context/AppContext.jsx";
import { ENT503_UNITS } from "../../data/summit-ent503.js";
import {
  loadResumeActivity,
  loadWritingDrafts,
  saveResumeActivity,
  saveWritingDrafts,
} from "../../lib/storage.js";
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
  initialUnitId = "",
  currentEssayId,
  onSelectEssay,
  onSaveEssay,
  onDeleteEssay,
  onClearAllEssays,
}) {
  const { essays, showToast } = useApp();
  const [editingId, setEditingId] = useState(null);
  const [unitId, setUnitId] = useState(initialUnitId || "");
  const [title, setTitle] = useState("");
  const [enText, setEnText] = useState("");
  const [vnText, setVnText] = useState("");
  const [translating, setTranslating] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);

  const enRef = useRef(null);
  const clearArmedTimerRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(clearArmedTimerRef.current);
  }, []);

  // Reset edit mode on close & hydrate unsaved writing draft cleanly when modal opens (survives F5!)
  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setClearArmed(false);
      return;
    }
    const targetUnit = initialUnitId || "";
    setUnitId(targetUnit);
    const drafts = loadWritingDrafts();
    const savedDraft = drafts[targetUnit || "general"];
    if (savedDraft) {
      setTitle(savedDraft.title || "");
      setEnText(savedDraft.en || "");
      setVnText(savedDraft.vn || "");
    } else {
      setTitle("");
      setEnText("");
      setVnText("");
    }
  }, [open, initialUnitId]);

  const persistDraftNow = (nextUnit, nextTitle, nextEn, nextVn) => {
    if (editingId) return;
    const key = nextUnit || "general";
    const drafts = loadWritingDrafts();
    const hasText = Boolean(
      String(nextTitle || "").trim() ||
        String(nextEn || "").trim() ||
        String(nextVn || "").trim()
    );
    const now = Date.now();
    if (hasText) {
      drafts[key] = {
        unitId: nextUnit || "",
        title: nextTitle,
        en: nextEn,
        vn: nextVn,
        updatedAt: now,
      };
      saveWritingDrafts(drafts);
      saveResumeActivity({
        skill: "writing",
        isDraftOnly: true,
        unitId: nextUnit || "",
        updatedAt: now,
      });
    } else {
      delete drafts[key];
      saveWritingDrafts(drafts);
      const curResume = loadResumeActivity();
      if (
        curResume?.skill === "writing" &&
        curResume.isDraftOnly &&
        (curResume.unitId || "") === (nextUnit || "")
      ) {
        saveResumeActivity(null);
      }
    }
  };

  const resetForm = (clearDraft = false) => {
    setEditingId(null);
    setTitle("");
    setEnText("");
    setVnText("");
    if (clearDraft) {
      persistDraftNow(unitId, "", "", "");
    }
  };

  const handleStartEdit = (essay) => {
    setEditingId(essay.id);
    setUnitId(essay.unitId || "");
    setTitle(essay.title || "");
    setEnText(essay.en || "");
    setVnText(Array.isArray(essay.vn) ? essay.vn.join("\n") : "");
    enRef.current?.focus();
  };

  const handleUnitSelectChange = (nextUnit) => {
    setUnitId(nextUnit);
    if (!editingId) {
      const drafts = loadWritingDrafts();
      const savedDraft = drafts[nextUnit || "general"];
      if (savedDraft) {
        setTitle(savedDraft.title || "");
        setEnText(savedDraft.en || "");
        setVnText(savedDraft.vn || "");
      } else {
        setTitle("");
        setEnText("");
        setVnText("");
      }
    }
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
      const joined = results.join("\n");
      setVnText(joined);
      persistDraftNow(unitId, title, enText, joined);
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
      unitId: unitId || "",
    });
    resetForm(false);
    onClose();
  };

  const handleClearAll = () => {
    if (!clearArmed) {
      setClearArmed(true);
      clearTimeout(clearArmedTimerRef.current);
      clearArmedTimerRef.current = setTimeout(() => setClearArmed(false), 3500);
      return;
    }
    clearTimeout(clearArmedTimerRef.current);
    setClearArmed(false);
    onClearAllEssays();
    resetForm(true);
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
              resetForm(true);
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
        <div className="vq-sync-grid">
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
            <span>Tiêu đề bài essay (không bắt buộc)</span>
            <input
              type="text"
              className="vq-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                persistDraftNow(unitId, e.target.value, enText, vnText);
              }}
              placeholder="Để trống sẽ tự lấy theo câu đầu tiên…"
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
            <span>Gắn với Unit Summit 2 (không bắt buộc)</span>
            <select
              className="vq-select"
              value={unitId}
              onChange={(e) => handleUnitSelectChange(e.target.value)}
            >
              <option value="">Bài cá nhân (không gắn Unit)</option>
              {ENT503_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayTitle}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="vq-sync-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 36, gap: 6 }}>
              <label htmlFor="vq-essay-en" style={{ fontSize: 13.5, fontWeight: 600 }}>
                Văn bản tiếng Anh
              </label>
              {!editingId && (title.trim() || enText.trim() || vnText.trim()) ? (
                <span className="vq-badge vq-badge--accent">Đã tự lưu nháp</span>
              ) : null}
            </div>
            <textarea
              id="vq-essay-en"
              ref={enRef}
              className="vq-textarea is-mono"
              rows={6}
              lang="en"
              value={enText}
              onChange={(e) => {
                setEnText(e.target.value);
                persistDraftNow(unitId, title, e.target.value, vnText);
              }}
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
              onChange={(e) => {
                setVnText(e.target.value);
                persistDraftNow(unitId, title, enText, e.target.value);
              }}
              placeholder="Mỗi dòng ứng với bản dịch 1 câu (hoặc nhấn Tự tách câu & dịch)…"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
