import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal } from "../../components/Modal.jsx";
import { IconSpeaker } from "../../components/Icons.jsx";
import { useApp } from "../../context/AppContext.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import {
  ENT503_DECK_ID,
  ENT503_DECK_TITLE,
  ENT503_EXPECTED_TOTAL,
  extractDocumentXmlFromDocxBuffer,
  parseEnt503DocumentXml,
} from "../../data/summit-ent503.js";
import { parseImportText } from "../../lib/import-parser.js";
import { countSummitTotal } from "../../lib/search.js";

export function ImportDeckModal({ open, onClose, initialEditDeck = null }) {
  const navigate = useNavigate();
  const {
    personalDecks,
    savePersonalDecks,
    ent503Units,
    isCustomEnt503,
    setCustomEnt503Units,
    showToast,
  } = useApp();
  const { speakText } = useAudio();

  const [editingDeckId, setEditingDeckId] = useState(initialEditDeck?.id || null);
  const [titleInput, setTitleInput] = useState(initialEditDeck?.title || "");
  const [rawText, setRawText] = useState(() =>
    initialEditDeck
      ? initialEditDeck.items.map((it) => `${it.term}\t${it.meaning}`).join("\n")
      : ""
  );
  const [termMode, setTermMode] = useState(initialEditDeck ? "tab" : "auto");
  const [cardMode, setCardMode] = useState("newline");
  const [customTermSep, setCustomTermSep] = useState("|");
  const [customCardSep, setCustomCardSep] = useState("\\n\\n");
  const [swapCols, setSwapCols] = useState(false);
  const [clearAllArmed, setClearAllArmed] = useState(false);
  const [submitAttemptedWithErrors, setSubmitAttemptedWithErrors] = useState(false);

  const fileInputRef = useRef(null);
  const docxInputRef = useRef(null);
  const textareaRef = useRef(null);

  const parsed = useMemo(
    () =>
      parseImportText(rawText, {
        termMode,
        cardMode,
        customTermSep,
        customCardSep,
        swapCols,
      }),
    [rawText, termMode, cardMode, customTermSep, customCardSep, swapCols]
  );

  const entTotal = countSummitTotal(ent503Units);

  const resetForm = () => {
    setEditingDeckId(null);
    setTitleInput("");
    setRawText("");
    setTermMode("auto");
    setCardMode("newline");
    setSwapCols(false);
    setSubmitAttemptedWithErrors(false);
  };

  const handleEditDeck = (deck) => {
    setEditingDeckId(deck.id);
    setTitleInput(deck.title);
    setTermMode("tab");
    setCardMode("newline");
    setSwapCols(false);
    setSubmitAttemptedWithErrors(false);
    setRawText(deck.items.map((it) => `${it.term}\t${it.meaning}`).join("\n"));
    textareaRef.current?.focus();
  };

  const handleDeleteDeck = (deck) => {
    const next = personalDecks.filter((d) => d.id !== deck.id);
    savePersonalDecks(next);
    if (editingDeckId === deck.id) resetForm();
    showToast(`Đã xóa bộ từ "${deck.title}".`);
  };

  const handleClearAll = () => {
    if (!clearAllArmed) {
      setClearAllArmed(true);
      setTimeout(() => setClearAllArmed(false), 3500);
      return;
    }
    setClearAllArmed(false);
    savePersonalDecks([]);
    resetForm();
    showToast("Đã xóa tất cả bộ từ cá nhân (giữ nguyên Summit 2 – ENT503).");
  };

  const handleTextFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".csv")) {
      setTermMode("comma");
    } else if (file.name.toLowerCase().endsWith(".tsv")) {
      setTermMode("tab");
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ""));
      if (!titleInput.trim()) {
        setTitleInput(file.name.replace(/\.[^.]+$/, ""));
      }
      setSubmitAttemptedWithErrors(false);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleDocxFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const xml = await extractDocumentXmlFromDocxBuffer(buf);
      const res = parseEnt503DocumentXml(xml);
      setCustomEnt503Units(res.units);
      showToast(
        `Đã nhập "${file.name}": ${res.units.length} Unit · ${res.totalItems} mục từ.`
      );
    } catch (err) {
      showToast(err?.message || "Không đọc được bảng từ vựng từ file .docx.");
    }
  };

  const handleSaveDeck = (allowSkipErrors = false) => {
    // Keep pasted text untouched if there are errors or no valid items!
    if (!parsed.items.length) {
      setSubmitAttemptedWithErrors(true);
      textareaRef.current?.focus();
      showToast("Chưa có cặp Từ – Nghĩa hợp lệ. Hãy kiểm tra các dòng báo lỗi bên dưới.");
      return;
    }
    if (parsed.errors.length > 0 && !allowSkipErrors) {
      setSubmitAttemptedWithErrors(true);
      showToast(`Có ${parsed.errors.length} dòng lỗi cần kiểm tra trước khi lưu.`);
      return;
    }

    const customTitle = titleInput.trim();
    const autoTitle =
      parsed.items.length === 1
        ? parsed.items[0].term
        : `${parsed.items[0].term} & ${parsed.items.length - 1} từ khác`;
    const finalTitle = customTitle || autoTitle;

    let updatedDecks = personalDecks.slice();
    let targetDeck = null;

    if (editingDeckId) {
      const idx = updatedDecks.findIndex((d) => d.id === editingDeckId);
      if (idx >= 0) {
        targetDeck = { ...updatedDecks[idx], title: finalTitle, items: parsed.items };
        updatedDecks[idx] = targetDeck;
      }
    }
    if (!targetDeck && customTitle) {
      const idx = updatedDecks.findIndex(
        (d) => d.title.trim().toLowerCase() === customTitle.toLowerCase()
      );
      if (idx >= 0) {
        targetDeck = { ...updatedDecks[idx], title: finalTitle, items: parsed.items };
        updatedDecks[idx] = targetDeck;
      }
    }
    if (!targetDeck) {
      targetDeck = {
        id: `vdeck-${Date.now()}`,
        title: finalTitle,
        items: parsed.items,
      };
      updatedDecks.unshift(targetDeck);
    }

    savePersonalDecks(updatedDecks);
    resetForm();
    onClose();
    showToast(`Đã lưu bộ từ "${targetDeck.title}" (${targetDeck.items.length} mục).`);
    navigate(`/vocab/${encodeURIComponent(targetDeck.id)}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quản lý & nhập bộ từ riêng"
      footer={
        <>
          {editingDeckId ? (
            <button type="button" className="vq-btn" onClick={resetForm}>
              Hủy sửa
            </button>
          ) : null}
          <button
            type="button"
            className="vq-btn"
            onClick={() => {
              resetForm();
              textareaRef.current?.focus();
            }}
          >
            Xóa ô nhập
          </button>
          {parsed.errors.length > 0 && parsed.items.length > 0 ? (
            <button
              type="button"
              className="vq-btn vq-btn--soft"
              onClick={() => handleSaveDeck(true)}
            >
              Bỏ qua {parsed.errors.length} dòng lỗi &amp; lưu ({parsed.items.length} thẻ)
            </button>
          ) : null}
          <button
            type="button"
            className="vq-btn vq-btn--primary"
            onClick={() => handleSaveDeck(false)}
          >
            {editingDeckId ? "Cập nhật bộ từ này" : "Lưu và mở bộ từ này"}
          </button>
        </>
      }
    >
      {/* Summit .docx section */}
      <div className="vq-alert" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <strong>{ENT503_DECK_TITLE}</strong>
          <div style={{ fontSize: 13, color: "var(--vq-muted)", marginTop: 2 }}>
            Đang nạp {ent503Units.length} Unit · {entTotal}/{ENT503_EXPECTED_TOTAL} mục từ (Preview, Lesson 1–4, Review).
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            ref={docxInputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            onChange={handleDocxFile}
          />
          <button
            type="button"
            className="vq-btn vq-btn--sm"
            onClick={() => docxInputRef.current?.click()}
          >
            Nhập file .docx ENT503
          </button>
          {isCustomEnt503 ? (
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              onClick={() => {
                setCustomEnt503Units(null);
                showToast(`Đã khôi phục bộ "${ENT503_DECK_TITLE}" gốc (${ENT503_EXPECTED_TOTAL} mục).`);
              }}
            >
              Khôi phục gốc ({ENT503_EXPECTED_TOTAL})
            </button>
          ) : null}
        </div>
      </div>

      {/* Existing personal decks */}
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
          <span className="vq-kicker">Các bộ từ cá nhân đã tạo ({personalDecks.length})</span>
          {personalDecks.length >= 2 ? (
            <button
              type="button"
              className={`vq-btn vq-btn--sm vq-btn--danger ${clearAllArmed ? "is-armed" : ""}`}
              onClick={handleClearAll}
            >
              {clearAllArmed ? "Nhấn lại để xóa hết" : "Xóa tất cả bộ cá nhân"}
            </button>
          ) : null}
        </div>

        {!personalDecks.length ? (
          <div style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
            Chưa có bộ từ cá nhân nào. Tạo bộ đầu tiên bằng cách dán từ vựng hoặc tải tệp bên dưới.
          </div>
        ) : (
          <div className="vq-saved-list">
            {personalDecks.map((deck) => (
              <div key={deck.id} className="vq-saved-row">
                <button
                  type="button"
                  className="vq-saved-row__open"
                  onClick={() => {
                    onClose();
                    navigate(`/vocab/${encodeURIComponent(deck.id)}`);
                  }}
                >
                  {deck.title} ({deck.items.length} mục)
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  onClick={() => handleEditDeck(deck)}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm vq-btn--danger"
                  aria-label={`Xóa bộ ${deck.title}`}
                  onClick={() => handleDeleteDeck(deck)}
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bulk import form */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div>
            <strong>{editingDeckId ? "Sửa bộ từ cá nhân" : "Tạo / nhập bộ từ mới"}</strong>
            <div style={{ fontSize: 13, color: "var(--vq-muted)" }}>
              Chép và dán từ Word, Excel, Google Docs hoặc tải tệp .txt / .csv / .tsv
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.tsv"
              hidden
              onChange={handleTextFile}
            />
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              onClick={() => fileInputRef.current?.click()}
            >
              Tải .txt / .csv
            </button>
            <button
              type="button"
              className={`vq-btn vq-btn--sm ${swapCols ? "is-active" : ""}`}
              aria-pressed={swapCols}
              onClick={() => setSwapCols((v) => !v)}
            >
              Đảo cột (Từ ↔ Nghĩa)
            </button>
          </div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
          <span>Tên bộ từ cá nhân (không bắt buộc)</span>
          <input
            type="text"
            className="vq-input"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Ví dụ: Từ vựng bài viết cá nhân…"
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
          <span>Danh sách từ và nghĩa</span>
          <textarea
            ref={textareaRef}
            className="vq-textarea is-mono"
            rows={5}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setSubmitAttemptedWithErrors(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const ta = e.currentTarget;
                const s = ta.selectionStart;
                const end = ta.selectionEnd;
                const next = rawText.slice(0, s) + "\t" + rawText.slice(end);
                setRawText(next);
                requestAnimationFrame(() => {
                  ta.selectionStart = ta.selectionEnd = s + 1;
                });
              }
            }}
            placeholder={"job application\tđơn xin việc\nkeep up - theo kịp tiến độ\ntraining,đào tạo"}
          />
        </label>

        {/* Delimiters */}
        <div className="vq-delim-grid">
          <fieldset className="vq-delim-group">
            <legend>Giữa thuật ngữ và định nghĩa</legend>
            {[
              ["auto", "Tự động"],
              ["tab", "Tab"],
              ["comma", "Phẩy (,)"],
              ["colon", "Hai chấm (:)"],
              ["dash", "Gạch ngang ( - )"],
            ].map(([val, label]) => (
              <label key={val} className="vq-radio">
                <input
                  type="radio"
                  name="vq-term-sep"
                  value={val}
                  checked={termMode === val}
                  onChange={() => setTermMode(val)}
                />
                <span>{label}</span>
              </label>
            ))}
            <label className="vq-radio">
              <input
                type="radio"
                name="vq-term-sep"
                value="custom"
                checked={termMode === "custom"}
                onChange={() => setTermMode("custom")}
              />
              <span>Tùy chỉnh</span>
              <input
                type="text"
                className="vq-input"
                aria-label="Ký tự tùy chỉnh giữa từ và nghĩa"
                value={customTermSep}
                onChange={(e) => {
                  setCustomTermSep(e.target.value);
                  setTermMode("custom");
                }}
              />
            </label>
          </fieldset>

          <fieldset className="vq-delim-group">
            <legend>Giữa các thẻ</legend>
            {[
              ["newline", "Dòng mới"],
              ["semicolon", "Chấm phẩy (;)"],
            ].map(([val, label]) => (
              <label key={val} className="vq-radio">
                <input
                  type="radio"
                  name="vq-card-sep"
                  value={val}
                  checked={cardMode === val}
                  onChange={() => setCardMode(val)}
                />
                <span>{label}</span>
              </label>
            ))}
            <label className="vq-radio">
              <input
                type="radio"
                name="vq-card-sep"
                value="custom"
                checked={cardMode === "custom"}
                onChange={() => setCardMode("custom")}
              />
              <span>Tùy chỉnh</span>
              <input
                type="text"
                className="vq-input"
                aria-label="Ký tự tùy chỉnh giữa các thẻ"
                value={customCardSep}
                onChange={(e) => {
                  setCustomCardSep(e.target.value);
                  setCardMode("custom");
                }}
              />
            </label>
          </fieldset>
        </div>

        {/* Exact Line-by-line Error Report (keeps pasted text intact!) */}
        {parsed.errors.length > 0 ? (
          <div className="vq-import-errors" role="alert">
            <strong>
              Phát hiện {parsed.errors.length} dòng chưa đúng định dạng
              {submitAttemptedWithErrors ? " — hãy sửa các dòng sau hoặc bấm nút Bỏ qua dòng lỗi:" : ":"}
            </strong>
            <ul>
              {parsed.errors.slice(0, 12).map((err, idx) => (
                <li key={`${err.lineNumber}-${idx}`}>
                  <strong>Dòng {err.lineNumber}:</strong> {err.reason}{" "}
                  <code>{err.raw}</code>
                </li>
              ))}
              {parsed.errors.length > 12 ? (
                <li>… và còn {parsed.errors.length - 12} dòng lỗi khác.</li>
              ) : null}
            </ul>
          </div>
        ) : null}

        {/* Live Preview */}
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 6,
            }}
          >
            <strong style={{ fontSize: 14 }}>Xem trước</strong>
            <span className="vq-badge vq-badge--accent">
              {parsed.items.length} thẻ hợp lệ
              {parsed.errors.length ? ` · ${parsed.errors.length} dòng lỗi` : ""}
            </span>
          </div>

          {!parsed.items.length ? (
            <div style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
              {rawText.trim()
                ? "Chưa tách được cặp nào. Hãy sửa các dòng lỗi hoặc chuyển dấu phân cách sang «Tự động»."
                : "Dán danh sách từ vựng ở trên để xem trước ngay."}
            </div>
          ) : (
            <div className="vq-preview-list">
              {parsed.items.slice(0, 40).map((it, idx) => (
                <div key={it.id} className="vq-preview-row">
                  <span className="vq-preview-row__idx">{idx + 1}</span>
                  <strong>{it.term}</strong>
                  <span>{it.meaning}</span>
                  <button
                    type="button"
                    className="vq-btn vq-btn--sm vq-btn--icon"
                    aria-label={`Nghe ${it.term}`}
                    onClick={() => speakText(it.term)}
                  >
                    <IconSpeaker size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
