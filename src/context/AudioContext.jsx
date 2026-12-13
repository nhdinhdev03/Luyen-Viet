import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { STORAGE_KEYS, readRaw, writeRaw } from "../lib/storage.js";
import {
  SPEECH_RATES,
  formatRateLabel,
  formatVoiceDisplayName,
  getAccentShortFromLang,
  getVoiceGenderTag,
  normalizeLangTag,
  resolveBestVoice,
  scoreVoiceQuality,
} from "../lib/speech.js";

const AudioContext = createContext(null);

function pickVoiceForSpeaker(enVoices, profile, defaultLocale, fallbackVoice, usedVoiceURIs = null) {
  if (!enVoices.length) return fallbackVoice;
  const wantGenderTag =
    profile?.gender === "female" ? "Nữ" : profile?.gender === "male" ? "Nam" : "";
  const wantAccent = profile?.accent ? normalizeLangTag(profile.accent) : defaultLocale;
  const candidates = enVoices.slice().sort((a, b) => {
    let sa = scoreVoiceQuality(a, wantAccent);
    let sb = scoreVoiceQuality(b, wantAccent);
    if (wantGenderTag) {
      if (getVoiceGenderTag(a) === wantGenderTag) sa += 65;
      if (getVoiceGenderTag(b) === wantGenderTag) sb += 65;
    }
    if (usedVoiceURIs?.has(a.voiceURI)) sa -= 55;
    if (usedVoiceURIs?.has(b.voiceURI)) sb -= 55;
    return sb - sa;
  });
  return candidates[0] || fallbackVoice;
}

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
  const [sequenceState, setSequenceState] = useState({ playing: false, index: -1 });

  const tokenRef = useRef(0);
  const timerRef = useRef(null);
  const activeOnEndRef = useRef(null);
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
    const prevEnd = activeOnEndRef.current;
    activeOnEndRef.current = null;
    if (typeof prevEnd === "function") prevEnd();
    setIsSpeakingSentence(false);
    setSequenceState({ playing: false, index: -1 });
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => {
      tokenRef.current++;
      clearTimeout(timerRef.current);
      activeOnEndRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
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
      const defaultVoice = resolveBestVoice(available, lang, cur.voiceURI);
      let chosenVoice = opts.voice || defaultVoice;
      if (!opts.voice && !isVi && opts.speakerProfile) {
        const enList = available
          .filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")))
          .sort((a, b) => scoreVoiceQuality(b, cur.locale) - scoreVoiceQuality(a, cur.locale));
        chosenVoice = pickVoiceForSpeaker(enList, opts.speakerProfile, cur.locale, defaultVoice);
      }

      const synth = window.speechSynthesis;
      const needsCancel = synth.speaking || synth.pending;
      const myToken = ++tokenRef.current;
      clearTimeout(timerRef.current);
      const prevEnd = activeOnEndRef.current;
      activeOnEndRef.current = null;
      if (typeof prevEnd === "function") prevEnd();
      setSequenceState({ playing: false, index: -1 });
      setIsSpeakingSentence(false);
      if (needsCancel) synth.cancel();

      const onEndCallback = typeof opts.onEnd === "function" ? opts.onEnd : null;
      activeOnEndRef.current = onEndCallback;

      const startSpeak = () => {
        if (myToken !== tokenRef.current) return;
        const utt = new SpeechSynthesisUtterance(clean);
        utt.lang = chosenVoice ? normalizeLangTag(chosenVoice.lang) : lang;
        utt.rate = Math.min(2, Math.max(0.5, rate));
        utt.pitch = Math.min(1.4, Math.max(0.7, pitch));
        if (chosenVoice) utt.voice = chosenVoice;

        if (opts.isSentenceButton) setIsSpeakingSentence(true);
        if (typeof opts.onStart === "function") opts.onStart();
        const cleanup = () => {
          if (myToken !== tokenRef.current) return;
          if (opts.isSentenceButton) setIsSpeakingSentence(false);
          if (activeOnEndRef.current === onEndCallback) {
            activeOnEndRef.current = null;
          }
          if (onEndCallback) onEndCallback();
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

  /**
   * Speak an array of listening lines sequentially with natural inter-sentence pauses
   * and multi-speaker voice/gender/accent differentiation (supports 2–4+ speakers & startIndex).
   */
  const speakSequence = useCallback(
    (
      lines,
      {
        rateOverride = null,
        pauseMs = 340,
        onLineStart = null,
        onDone = null,
        speakers = null,
        startIndex = 0,
      } = {}
    ) => {
      if (!Array.isArray(lines) || !lines.length) return;
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        !("SpeechSynthesisUtterance" in window)
      ) {
        onToast?.("Trình duyệt này chưa hỗ trợ đọc giọng nói.");
        return;
      }

      const cur = prefsRef.current;
      const synth = window.speechSynthesis;
      const myToken = ++tokenRef.current;
      clearTimeout(timerRef.current);
      const prevEnd = activeOnEndRef.current;
      activeOnEndRef.current = null;
      if (typeof prevEnd === "function") prevEnd();
      setIsSpeakingSentence(false);
      if (synth.speaking || synth.pending) synth.cancel();

      const available = voicesRef.current.length ? voicesRef.current : synth.getVoices();
      const primaryVoice = resolveBestVoice(available, cur.locale, cur.voiceURI);

      const speakerNames = [];
      lines.forEach((ln) => {
        const sp = String(ln?.speaker || "Narrator").trim();
        if (!speakerNames.includes(sp)) speakerNames.push(sp);
      });

      const speakerProfileMap = new Map();
      if (Array.isArray(speakers)) {
        speakers.forEach((prof) => {
          if (prof?.name) speakerProfileMap.set(String(prof.name).trim(), prof);
        });
      }

      const enVoices = available
        .filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")))
        .sort((a, b) => scoreVoiceQuality(b, cur.locale) - scoreVoiceQuality(a, cur.locale));

      const usedVoiceURIs = new Set();
      const speakerVoiceMap = new Map();
      const pitchOffsets = [-0.05, 0.06, -0.01, 0.1];

      speakerNames.forEach((name, idx) => {
        const prof = speakerProfileMap.get(name);
        const picked = pickVoiceForSpeaker(enVoices, prof, cur.locale, primaryVoice, usedVoiceURIs);
        if (picked?.voiceURI) usedVoiceURIs.add(picked.voiceURI);
        speakerVoiceMap.set(name, {
          voice: picked,
          pitchOffset: speakerNames.length > 1 ? pitchOffsets[idx % pitchOffsets.length] : 0,
        });
      });

      const baseRate = Number.isFinite(rateOverride) ? rateOverride : cur.rate;
      const rate = Math.min(2, Math.max(0.5, baseRate));
      const safeStart = Math.min(lines.length - 1, Math.max(0, Number(startIndex) || 0));

      const playAt = (i) => {
        if (myToken !== tokenRef.current) return;
        if (i >= lines.length) {
          setSequenceState({ playing: false, index: -1 });
          onDone?.();
          return;
        }
        const entry = lines[i];
        const text = String(typeof entry === "string" ? entry : entry?.text || "")
          .replace(/\s+/g, " ")
          .trim();
        if (!text) {
          playAt(i + 1);
          return;
        }

        const sp = String(entry?.speaker || "Narrator").trim();
        const assigned = speakerVoiceMap.get(sp) || { voice: primaryVoice, pitchOffset: 0 };
        const chosenVoice = assigned.voice || primaryVoice;

        setSequenceState({ playing: true, index: i });
        onLineStart?.(i);

        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = chosenVoice ? normalizeLangTag(chosenVoice.lang) : cur.locale;
        utt.rate = rate;
        utt.pitch = Math.min(1.3, Math.max(0.75, cur.pitch + assigned.pitchOffset));
        if (chosenVoice) utt.voice = chosenVoice;

        let advanced = false;
        const nextStep = () => {
          if (advanced || myToken !== tokenRef.current) return;
          advanced = true;
          timerRef.current = setTimeout(() => playAt(i + 1), pauseMs);
        };
        utt.onend = nextStep;
        utt.onerror = nextStep;
        synth.speak(utt);
      };

      timerRef.current = setTimeout(() => playAt(safeStart), 30);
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
      sequenceState,
      updatePrefs,
      reloadPrefsFromStorage,
      speakText,
      speakSequence,
      stopSpeech,
    }),
    [
      prefs,
      accentFilter,
      voices,
      englishVoices,
      badgeLabel,
      isSpeakingSentence,
      sequenceState,
      updatePrefs,
      reloadPrefsFromStorage,
      speakText,
      speakSequence,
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
