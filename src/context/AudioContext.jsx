import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { STORAGE_KEYS, readRaw, writeRaw } from "../lib/storage.js";
import {
  SPEECH_RATES,
  formatRateLabel,
  formatVoiceDisplayName,
  getAccentShortFromLang,
  normalizeLangTag,
  resolveBestVoice,
  scoreVoiceQuality,
} from "../lib/speech.js";

const AudioContext = createContext(null);

function loadInitialAudioPrefs() {
  const savedLocale = readRaw(STORAGE_KEYS.SPEECH_LOCALE);
  const locale = savedLocale && /^en-[A-Z]{2}$/i.test(savedLocale) ? savedLocale : "en-US";
  const parsedRate = parseFloat(readRaw(STORAGE_KEYS.SPEECH_RATE) || "1");
  const rate = Number.isFinite(parsedRate) && SPEECH_RATES.includes(parsedRate) ? parsedRate : 1;
  const voiceURI = readRaw(STORAGE_KEYS.SPEECH_VOICE_URI) || "";
  const parsedPitch = parseFloat(readRaw(STORAGE_KEYS.SPEECH_PITCH) || "1");
  const pitch =
    Number.isFinite(parsedPitch) && parsedPitch >= 0.8 && parsedPitch <= 1.25 ? parsedPitch : 1;
  const autoSpeakDone = readRaw(STORAGE_KEYS.AUTO_SPEAK_DONE) !== "0";
  const vocabAutoRead = readRaw(STORAGE_KEYS.VOCAB_AUTOREAD) !== "0";
  return { locale, rate, voiceURI, pitch, autoSpeakDone, vocabAutoRead };
}

export function AudioProvider({ onToast, children }) {
  const [prefs, setPrefs] = useState(loadInitialAudioPrefs);
  const [accentFilter, setAccentFilter] = useState("ALL");
  const [voices, setVoices] = useState([]);
  const [isSpeakingSentence, setIsSpeakingSentence] = useState(false);

  const tokenRef = useRef(0);
  const timerRef = useRef(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;

  const refreshVoices = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (Array.isArray(list)) setVoices(list);
  }, []);

  useEffect(() => {
    refreshVoices();
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", refreshVoices);
      return () => synth.removeEventListener("voiceschanged", refreshVoices);
    }
    synth.onvoiceschanged = refreshVoices;
    return undefined;
  }, [refreshVoices]);

  const reloadPrefsFromStorage = useCallback(() => {
    setPrefs(loadInitialAudioPrefs());
  }, []);

  const persistPrefs = useCallback((next) => {
    writeRaw(STORAGE_KEYS.SPEECH_LOCALE, next.locale);
    writeRaw(STORAGE_KEYS.SPEECH_RATE, String(next.rate));
    writeRaw(STORAGE_KEYS.SPEECH_VOICE_URI, next.voiceURI);
    writeRaw(STORAGE_KEYS.SPEECH_PITCH, String(next.pitch));
    writeRaw(STORAGE_KEYS.AUTO_SPEAK_DONE, next.autoSpeakDone ? "1" : "0");
    writeRaw(STORAGE_KEYS.VOCAB_AUTOREAD, next.vocabAutoRead ? "1" : "0");
  }, []);

  const updatePrefs = useCallback(
    (patch) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const stopSpeech = useCallback(() => {
    tokenRef.current++;
    clearTimeout(timerRef.current);
    setIsSpeakingSentence(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakText = useCallback(
    (text, langOrOpts = null, rateOverride = null) => {
      const clean = String(text || "").replace(/\s+/g, " ").trim();
      if (!clean) return;
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        !("SpeechSynthesisUtterance" in window)
      ) {
        onToast?.("Trình duyệt này chưa hỗ trợ đọc giọng nói.");
        return;
      }

      const cur = prefsRef.current;
      const opts =
        typeof langOrOpts === "object" && langOrOpts !== null
          ? langOrOpts
          : { lang: langOrOpts || cur.locale, rate: rateOverride };

      const lang = opts.lang || cur.locale;
      const isVi = /^vi\b/i.test(lang);
      const rate = Number.isFinite(opts.rate)
        ? opts.rate
        : isVi
          ? Math.min(1.5, Math.max(0.75, cur.rate))
          : cur.rate;
      const pitch = Number.isFinite(opts.pitch) ? opts.pitch : isVi ? 1 : cur.pitch;

      const available = voicesRef.current.length
        ? voicesRef.current
        : window.speechSynthesis.getVoices();
      const chosenVoice = opts.voice || resolveBestVoice(available, lang, cur.voiceURI);

      const synth = window.speechSynthesis;
      const needsCancel = synth.speaking || synth.pending;
      const myToken = ++tokenRef.current;
      clearTimeout(timerRef.current);
      if (needsCancel) synth.cancel();

      const startSpeak = () => {
        if (myToken !== tokenRef.current) return;
        const utt = new SpeechSynthesisUtterance(clean);
        utt.lang = chosenVoice ? normalizeLangTag(chosenVoice.lang) : lang;
        utt.rate = Math.min(2, Math.max(0.5, rate));
        utt.pitch = Math.min(1.4, Math.max(0.7, pitch));
        if (chosenVoice) utt.voice = chosenVoice;

        if (opts.isSentenceButton) setIsSpeakingSentence(true);
        const cleanup = () => {
          if (myToken !== tokenRef.current) return;
          if (opts.isSentenceButton) setIsSpeakingSentence(false);
        };
        utt.onend = cleanup;
        utt.onerror = cleanup;
        synth.speak(utt);
      };

      if (needsCancel) {
        timerRef.current = setTimeout(startSpeak, 24);
      } else {
        startSpeak();
      }
    },
    [onToast]
  );

  const englishVoices = useMemo(() => {
    return voices
      .filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")))
      .slice()
      .sort((a, b) => scoreVoiceQuality(b, prefs.locale) - scoreVoiceQuality(a, prefs.locale));
  }, [voices, prefs.locale]);

  const badgeLabel = useMemo(() => {
    const pinned = prefs.voiceURI
      ? voices.find((v) => v.voiceURI === prefs.voiceURI) || null
      : null;
    const short = pinned
      ? getAccentShortFromLang(pinned.lang)
      : getAccentShortFromLang(prefs.locale);
    return {
      short,
      full: `${short} · ${formatRateLabel(prefs.rate)}`,
      accentWithVoice: pinned
        ? `${short} · ${formatVoiceDisplayName(pinned).split(/\s+/)[0]}`
        : short,
    };
  }, [prefs.voiceURI, prefs.locale, prefs.rate, voices]);

  const value = useMemo(
    () => ({
      prefs,
      accentFilter,
      setAccentFilter,
      voices,
      englishVoices,
      badgeLabel,
      isSpeakingSentence,
      updatePrefs,
      reloadPrefsFromStorage,
      speakText,
      stopSpeech,
    }),
    [
      prefs,
      accentFilter,
      voices,
      englishVoices,
      badgeLabel,
      isSpeakingSentence,
      updatePrefs,
      reloadPrefsFromStorage,
      speakText,
      stopSpeech,
    ]
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error("useAudio must be used within AudioProvider");
  return ctx;
}
