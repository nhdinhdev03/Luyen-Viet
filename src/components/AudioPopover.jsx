import React from "react";
import { Modal } from "./Modal.jsx";
import { useAudio } from "../context/AudioContext.jsx";
import { useHighlightTranslate } from "../context/HighlightTranslateContext.jsx";
import {
  ACCENT_PRESETS,
  PITCH_PRESETS,
  SPEECH_RATES,
  formatRateLabel,
  formatVoiceDisplayName,
  getAccentShortFromLang,
  getVoiceGenderTag,
  isHighQualityVoice,
  normalizeLangTag,
} from "../lib/speech.js";

export function AudioPopover({ open, onClose }) {
  const {
    prefs,
    accentFilter,
    setAccentFilter,
    englishVoices,
    updatePrefs,
    speakText,
  } = useAudio();
  const { htPrefs, updateHtPrefs } = useHighlightTranslate();

  const availableLocales = new Set(englishVoices.map((v) => normalizeLangTag(v.lang)));
  const visiblePresets = ACCENT_PRESETS.filter((p) => {
    const keepAlways =
      p.code === "ALL" || p.code === "en-US" || p.code === "en-GB" || p.code === "en-AU";
    return keepAlways || availableLocales.size === 0 || availableLocales.has(p.code);
  });

  const filteredVoices =
    accentFilter === "ALL"
      ? englishVoices
      : englishVoices.filter((v) => normalizeLangTag(v.lang) === accentFilter);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Giọng đọc & tốc độ âm thanh"
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="vq-btn vq-btn--soft"
            onClick={() =>
              speakText(
                "Clear pronunciation helps you remember every word naturally."
              )
            }
          >
            Nghe thử giọng đang chọn
          </button>
          <button type="button" className="vq-btn vq-btn--primary" onClick={onClose}>
            Xong
          </button>
        </>
      }
    >
      <div>
        <div className="vq-kicker" style={{ marginBottom: 8 }}>
          Tốc độ đọc (0.5x – 2.0x)
        </div>
        <div className="vq-audio-chips" role="group" aria-label="Tốc độ đọc">
          {SPEECH_RATES.map((rate) => (
            <button
              key={rate}
              type="button"
              className={`vq-audio-chip ${prefs.rate === rate ? "is-active" : ""}`}
              aria-pressed={prefs.rate === rate}
              onClick={() => updatePrefs({ rate })}
            >
              {formatRateLabel(rate)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="vq-kicker" style={{ marginBottom: 8 }}>
          Vùng giọng tiếng Anh
        </div>
        <div className="vq-audio-chips" role="group" aria-label="Vùng giọng">
          {visiblePresets.map((preset) => (
            <button
              key={preset.code}
              type="button"
              className={`vq-audio-chip ${accentFilter === preset.code ? "is-active" : ""}`}
              aria-pressed={accentFilter === preset.code}
              onClick={() => {
                setAccentFilter(preset.code);
                if (preset.code !== "ALL") {
                  const curVoice = englishVoices.find((v) => v.voiceURI === prefs.voiceURI);
                  const keepVoice =
                    curVoice && normalizeLangTag(curVoice.lang) === preset.locale
                      ? prefs.voiceURI
                      : "";
                  updatePrefs({ locale: preset.locale, voiceURI: keepVoice });
                }
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          <span className="vq-kicker">Danh sách giọng đọc</span>
          <span style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
            {filteredVoices.length
              ? `${filteredVoices.length} giọng khả dụng`
              : "Dùng giọng mặc định hệ thống"}
          </span>
        </div>

        <div className="vq-voice-list" role="listbox" aria-label="Chọn giọng đọc">
          <div className={`vq-voice-row ${!prefs.voiceURI ? "is-active" : ""}`}>
            <button
              type="button"
              className="vq-voice-row__pick"
              onClick={() => updatePrefs({ voiceURI: "" })}
            >
              <span>Tự động chọn giọng hay nhất ({getAccentShortFromLang(prefs.locale)})</span>
              <span className="vq-badge vq-badge--accent">Đề xuất</span>
            </button>
          </div>

          {filteredVoices.slice(0, 28).map((voice) => {
            const active = prefs.voiceURI === voice.voiceURI;
            const gender = getVoiceGenderTag(voice);
            return (
              <div
                key={voice.voiceURI}
                className={`vq-voice-row ${active ? "is-active" : ""}`}
              >
                <button
                  type="button"
                  className="vq-voice-row__pick"
                  onClick={() => {
                    updatePrefs({
                      voiceURI: voice.voiceURI,
                      locale: normalizeLangTag(voice.lang),
                    });
                    speakText("Practice makes perfect.", { voice, lang: voice.lang });
                  }}
                >
                  <span>{formatVoiceDisplayName(voice)}</span>
                  <span className="vq-badge">{getAccentShortFromLang(voice.lang)}</span>
                  {gender ? <span className="vq-badge">{gender}</span> : null}
                  {isHighQualityVoice(voice) ? (
                    <span className="vq-badge vq-badge--ok">Tự nhiên</span>
                  ) : null}
                </button>
                <button
                  type="button"
                  className="vq-btn vq-btn--sm"
                  aria-label={`Nghe thử ${formatVoiceDisplayName(voice)}`}
                  onClick={() =>
                    speakText("Listen carefully to the natural rhythm.", {
                      voice,
                      lang: voice.lang,
                    })
                  }
                >
                  Thử
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div className="vq-kicker" style={{ marginBottom: 6 }}>
            Âm sắc
          </div>
          <div className="vq-audio-chips" role="group" aria-label="Âm sắc">
            {PITCH_PRESETS.map((p) => {
              const active = Math.abs(prefs.pitch - p.value) < 0.02;
              return (
                <button
                  key={p.value}
                  type="button"
                  className={`vq-audio-chip ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => updatePrefs({ pitch: p.value })}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, justifyContent: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={prefs.autoSpeakDone}
              onChange={(e) => updatePrefs({ autoSpeakDone: e.target.checked })}
            />
            <span>Tự đọc khi xong câu (Essay)</span>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={prefs.vocabAutoRead}
              onChange={(e) => updatePrefs({ vocabAutoRead: e.target.checked })}
            />
            <span>Tự đọc từ sau khi trả lời (Học)</span>
          </label>
        </div>
      </div>

      <div style={{ borderTop: "1px solid var(--vq-line)", paddingTop: 12 }}>
        <div className="vq-kicker" style={{ marginBottom: 8 }}>
          Dịch khi bôi đen (toàn trang)
        </div>
        <div className="vq-ht-settings" role="group" aria-label="Tùy chọn dịch khi bôi đen trên toàn trang">
          <label className="vq-ht-switch">
            <input
              type="checkbox"
              checked={htPrefs.enabled}
              onChange={(e) => updateHtPrefs({ enabled: e.target.checked })}
            />
            <span>Dịch khi bôi đen</span>
          </label>

          <label className={`vq-ht-switch ${!htPrefs.enabled ? "is-disabled" : ""}`}>
            <input
              type="checkbox"
              checked={htPrefs.showPhonetics}
              disabled={!htPrefs.enabled}
              onChange={(e) => updateHtPrefs({ showPhonetics: e.target.checked })}
            />
            <span>Hiển thị phiên âm</span>
          </label>

          <label className={`vq-ht-switch ${!htPrefs.enabled ? "is-disabled" : ""}`}>
            <input
              type="checkbox"
              checked={htPrefs.showContext}
              disabled={!htPrefs.enabled}
              onChange={(e) => updateHtPrefs({ showContext: e.target.checked })}
            />
            <span>Hiển thị nghĩa theo ngữ cảnh</span>
          </label>
        </div>
      </div>
    </Modal>
  );
}
