import React, { useRef, useState } from "react";
import { Modal } from "../../components/Modal.jsx";
import { useApp } from "../../context/AppContext.jsx";
import {
  applySyncPayload,
  collectSyncPayload,
  decodeSyncPayload,
  encodeSyncCode,
} from "../../lib/backup.js";

export function SyncModal({ open, onClose }) {
  const { stats, reloadAllFromStorage, showToast } = useApp();
  const [syncText, setSyncText] = useState("");
  const [replaceMode, setReplaceMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const fileInputRef = useRef(null);

  const handleExportJson = () => {
    const payload = collectSyncPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vocaquill-sync-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Đã tải tệp sao lưu Vocaquill (.json).");
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = decodeSyncPayload(String(reader.result || ""));
        const res = applySyncPayload(parsed, replaceMode);
        reloadAllFromStorage();
        setErrorMsg("");
        onClose();
        showToast(
          `Đã đồng bộ thành công (${res.essaysCount} bài essay · ${res.decksCount} bộ từ cá nhân).`
        );
      } catch {
        setErrorMsg("Tệp không đúng định dạng sao lưu Vocaquill (.json hoặc mã VQ1).");
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const handleGenerateCode = async () => {
    try {
      const code = encodeSyncCode(collectSyncPayload());
      setSyncText(code);
      setErrorMsg("");
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        showToast("Đã tạo & sao chép mã đồng bộ VQ1!");
      } else {
        showToast("Đã tạo mã VQ1 trong ô bên dưới — hãy sao chép thủ công.");
      }
    } catch {
      showToast("Đã tạo mã VQ1 trong ô bên dưới — hãy sao chép thủ công.");
    }
  };

  const handleApplyCode = () => {
    try {
      const parsed = decodeSyncPayload(syncText);
      const res = applySyncPayload(parsed, replaceMode);
      reloadAllFromStorage();
      setSyncText("");
      setErrorMsg("");
      onClose();
      showToast(
        `Đã nhập dữ liệu (${res.essaysCount} bài essay · ${res.decksCount} bộ từ cá nhân).`
      );
    } catch {
      setErrorMsg("Mã đồng bộ không hợp lệ — hãy kiểm tra lại mã VQ1:… hoặc nội dung JSON.");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Đồng bộ & sao lưu dữ liệu">
      <div className="vq-alert">
        <span>
          Hiện có: <strong>{stats.essaysCount}</strong> bài essay · Summit 2 – ENT503 (
          <strong>{stats.ent503WordCount}</strong> mục) ·{" "}
          <strong>{stats.personalDeckCount}</strong> bộ từ cá nhân ({stats.personalWordCount} mục)
        </span>
      </div>

      <div className="vq-sync-grid">
        <div className="vq-sync-card">
          <h3>Cách 1: Tệp sao lưu (.json)</h3>
          <p>
            Tải toàn bộ bài essay, tiến độ gõ, bộ từ cá nhân, từ cần ôn và phạm vi Summit 2 – ENT503
            ra tệp để chuyển thiết bị.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="vq-btn vq-btn--primary" onClick={handleExportJson}>
              Tải tệp (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="vq-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Nhập từ tệp (.json)
            </button>
          </div>
        </div>

        <div className="vq-sync-card">
          <h3>Cách 2: Mã đồng bộ nhanh (VQ1)</h3>
          <p>
            Sao chép mã VQ1 tương thích hoàn toàn với bản Vocaquill cũ để gộp hoặc chuyển dữ liệu
            giữa điện thoại và máy tính.
          </p>
          <div>
            <button type="button" className="vq-btn vq-btn--primary" onClick={handleGenerateCode}>
              Tạo &amp; sao chép mã VQ1
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <label htmlFor="vq-sync-input" style={{ fontSize: 13.5, fontWeight: 600 }}>
            Dán mã đồng bộ (VQ1:…) hoặc nội dung JSON
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={replaceMode}
              onChange={(e) => setReplaceMode(e.target.checked)}
            />
            <span>Ghi đè thay vì gộp</span>
          </label>
        </div>

        <textarea
          id="vq-sync-input"
          className="vq-textarea is-mono"
          rows={4}
          value={syncText}
          onChange={(e) => {
            setSyncText(e.target.value);
            setErrorMsg("");
          }}
          placeholder="Dán mã VQ1:… hoặc JSON sao lưu vào đây rồi nhấn Đồng bộ ngay…"
        />

        {errorMsg ? (
          <div className="vq-alert vq-alert--err" role="alert">
            {errorMsg}
          </div>
        ) : null}

        <div>
          <button type="button" className="vq-btn vq-btn--primary" onClick={handleApplyCode}>
            Đồng bộ ngay
          </button>
        </div>
      </div>
    </Modal>
  );
}
