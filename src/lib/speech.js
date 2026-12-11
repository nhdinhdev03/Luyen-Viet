/**
 * Web Speech API helpers (preserved voice scoring, multi-region presets, rate/pitch)
 */

export const SPEECH_RATES = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2];

export const ACCENT_PRESETS = [
  { code: "ALL", locale: "en-US", short: "Tất cả", label: "Tất cả" },
  { code: "en-US", locale: "en-US", short: "US", label: "Anh-Mỹ (US)" },
  { code: "en-GB", locale: "en-GB", short: "UK", label: "Anh-Anh (UK)" },
  { code: "en-AU", locale: "en-AU", short: "AU", label: "Anh-Úc (AU)" },
  { code: "en-CA", locale: "en-CA", short: "CA", label: "Canada (CA)" },
  { code: "en-IE", locale: "en-IE", short: "IE", label: "Ireland (IE)" },
  { code: "en-IN", locale: "en-IN", short: "IN", label: "Ấn Độ (IN)" },
];

export const PITCH_PRESETS = [
  { value: 0.92, label: "Trầm" },
  { value: 1, label: "Chuẩn" },
  { value: 1.08, label: "Sáng" },
];

export function formatRateLabel(rate) {
  return Number.isInteger(rate) ? `${rate}.0x` : `${rate}x`;
}

export function normalizeLangTag(lang) {
  const parts = String(lang || "en-US").replace("_", "-").split("-");
  if (parts.length >= 2) {
    return `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`;
  }
  return parts[0].toLowerCase();
}

export function getAccentShortFromLang(lang) {
  const norm = String(lang || "en-US").replace("_", "-").toLowerCase();
  if (norm.startsWith("en-gb") || norm.startsWith("en-uk")) return "UK";
  if (norm.startsWith("en-us")) return "US";
  if (norm.startsWith("en-au")) return "AU";
  if (norm.startsWith("en-ca")) return "CA";
  if (norm.startsWith("en-ie")) return "IE";
  if (norm.startsWith("en-in")) return "IN";
  if (norm.startsWith("en-nz")) return "NZ";
  if (norm.startsWith("en-za")) return "ZA";
  if (norm.startsWith("en-sg")) return "SG";
  const parts = norm.split("-");
  return (parts[1] || "EN").toUpperCase();
}

export function scoreVoiceQuality(voice, preferredLang) {
  const name = String(voice.name || "");
  const lang = normalizeLangTag(voice.lang);
  let score = 0;

  if (/natural|neural/i.test(name)) score += 120;
  else if (/google/i.test(name)) score += 95;
  else if (
    /enhanced|premium|samantha|daniel|karen|moira|tessa|serena|oliver|allison|ava|aria|guy|sonia|ryan|jenny|natasha|hoaimy|namminh/i.test(
      name
    )
  ) {
    score += 78;
  }

  if (voice.localService === false) score += 32;
  if (voice.default) score += 8;
  if (/espeak|compact|eloquence/i.test(name)) score -= 40;

  if (preferredLang) {
    const target = normalizeLangTag(preferredLang);
    if (lang === target) score += 45;
    else if (lang.split("-")[0] === target.split("-")[0]) score += 10;
  }

  return score;
}

export function isHighQualityVoice(voice) {
  const name = String(voice.name || "");
  return /natural|neural|google|enhanced|premium/i.test(name) || voice.localService === false;
}

export function formatVoiceDisplayName(voice) {
  let name = String(voice.name || "Giọng hệ thống").trim();
  name = name
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+Online\s*\(Natural\)/i, "")
    .replace(/\s*\(Natural\)/i, "")
    .replace(/\s*Desktop\b/i, "")
    .replace(/\s*-\s*English\s*\([^)]+\)\s*$/i, "")
    .replace(/\s*\(English[^)]*\)\s*$/i, "")
    .trim();
  return name || voice.name;
}

export function getVoiceGenderTag(voice) {
  const name = String(voice.name || "");
  if (
    /\bfemale\b|zira|aria|jenny|sonia|hazel|libby|maisie|natasha|clara|emily|neerja|samantha|karen|moira|tessa|serena|allison|ava|victoria|kate|susan|ana|michelle|emma/i.test(
      name
    )
  ) {
    return "Nữ";
  }
  if (
    /\bmale\b|david|mark|guy|ryan|george|andrew|brian|christopher|eric|roger|steffan|william|liam|connor|prabhat|daniel|oliver|alex|fred|tom|richard|james/i.test(
      name
    )
  ) {
    return "Nam";
  }
  return "";
}

export function resolveBestVoice(voices, lang, pinnedVoiceURI) {
  if (!voices || !voices.length) return null;
  if (/^vi\b/i.test(lang)) {
    const vi = voices
      .filter((v) => /^vi([-_]|$)/i.test(String(v.lang || "")))
      .sort((a, b) => scoreVoiceQuality(b, "vi-VN") - scoreVoiceQuality(a, "vi-VN"));
    return vi[0] || null;
  }
  if (pinnedVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === pinnedVoiceURI);
    if (exact) return exact;
  }
  const target = normalizeLangTag(lang);
  const enVoices = voices.filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")));
  if (!enVoices.length) return null;
  const sameLocale = enVoices
    .filter((v) => normalizeLangTag(v.lang) === target)
    .sort((a, b) => scoreVoiceQuality(b, target) - scoreVoiceQuality(a, target));
  if (sameLocale.length) return sameLocale[0];
  if (target !== "en-US") return null;
  return enVoices.sort((a, b) => scoreVoiceQuality(b, target) - scoreVoiceQuality(a, target))[0];
}
