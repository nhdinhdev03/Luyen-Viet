import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENT503_UNITS } from "../src/data/summit-ent503.js";
import { READING_U01_U05 } from "../src/data/reading/u01-u05.js";
import { READING_U06_U10 } from "../src/data/reading/u06-u10.js";
import { LISTENING_U01_U05 } from "../src/data/listening/u01-u05.js";
import { LISTENING_U06_U10 } from "../src/data/listening/u06-u10.js";
import {
  segmentSentenceWithPhrases,
  splitLineByBlank,
} from "../src/lib/comprehension-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
let targetUnit = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--unit" && args[i + 1]) {
    targetUnit = args[i + 1];
    i++;
  }
}

const UNIT_IDS = targetUnit ? [targetUnit] : ENT503_UNITS.map((u) => u.id);

// Build lookup tables for ENT503 vocabulary and section IDs
const validVocabById = new Map();
const validSectionIdsByUnit = new Map();
for (const u of ENT503_UNITS) {
  const secSet = new Set([`${u.id}-exam`]);
  for (const sec of u.sections) {
    secSet.add(sec.id);
    for (const item of sec.items) {
      validVocabById.set(item.id, { ...item, unitId: u.id, sectionId: sec.id });
    }
  }
  validSectionIdsByUnit.set(u.id, secSet);
}

const PLACEHOLDER_RE = /\b(lorem|ipsum|todo|tbd|fixme|placeholder)\b|\[insert\b|example\.com\/fake/i;

function normalizeText(str) {
  return String(str || "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function wordCount(str) {
  return String(str || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

const errors = [];
const warnings = [];

function err(scope, msg) {
  errors.push(`[${scope}] ${msg}`);
}

function warn(scope, msg) {
  warnings.push(`[${scope}] ${msg}`);
}

function checkPlaceholders(scope, obj) {
  const serialized = JSON.stringify(obj);
  const m = serialized.match(PLACEHOLDER_RE);
  if (m) {
    err(scope, `Contains forbidden placeholder text: "${m[0]}"`);
  }
}

async function loadBank(skill, unitId) {
  const indexPath = path.join(ROOT, "src", "data", skill, "bank", unitId, "index.js");
  if (!fs.existsSync(indexPath)) return null;
  const mod = await import(`${pathToFileURL(indexPath).href}?t=${Date.now()}`);
  const key = `${skill.toUpperCase()}_BANK_${unitId.toUpperCase()}`;
  return Array.isArray(mod[key]) ? mod[key] : Array.isArray(mod.default) ? mod.default : null;
}

const seenExerciseIds = new Set();
const seenQuestionIds = new Set();
const seenTitles = new Map();
const seenOpeningSentences = new Map();
const seenQuestionPrompts = new Map();

// Pre-seed legacy IDs so no new exercise collides with them
for (const p of [...READING_U01_U05, ...READING_U06_U10]) {
  seenExerciseIds.add(p.id);
}
for (const l of [...LISTENING_U01_U05, ...LISTENING_U06_U10]) {
  seenExerciseIds.add(l.id);
}

const stats = {
  unitsChecked: 0,
  readingDeepCount: 0,
  listeningDeepCount: 0,
  readingQuestions: 0,
  listeningQuestions: 0,
  uniqueVocabIdsUsed: new Set(),
  globalReadingDist: [0, 0, 0, 0],
  globalListeningDist: [0, 0, 0, 0],
};

function validateQuestionCommon(scope, q, skillDist) {
  if (!q || typeof q !== "object") {
    err(scope, "Question is not an object");
    return;
  }
  if (!q.id || typeof q.id !== "string") {
    err(scope, "Missing question id");
  } else if (seenQuestionIds.has(q.id)) {
    err(scope, `Duplicate question id: ${q.id}`);
  } else {
    seenQuestionIds.add(q.id);
  }

  if (!q.type || typeof q.type !== "string") {
    err(scope, `${q.id}: missing question type`);
  }
  if (!q.prompt || String(q.prompt).trim().length < 10) {
    err(scope, `${q.id}: prompt missing or too short`);
  } else {
    const normP = normalizeText(q.prompt);
    // Allow generic prompts like "What is the main idea of the passage?" only if paired with options,
    // so check prompt + sorted options signature for duplicate question detection
    const sig = `${normP} || ${(q.options || []).map(normalizeText).sort().join(" | ")}`;
    if (seenQuestionPrompts.has(sig)) {
      err(scope, `${q.id}: duplicate question matching ${seenQuestionPrompts.get(sig)}`);
    } else {
      seenQuestionPrompts.set(sig, q.id);
    }
  }

  if (!Array.isArray(q.options) || q.options.length !== 4) {
    err(scope, `${q.id}: must have exactly 4 options (A, B, C, D)`);
  } else {
    const normOpts = q.options.map(normalizeText);
    if (normOpts.some((o) => !o)) {
      err(scope, `${q.id}: contains empty option`);
    }
    if (new Set(normOpts).size !== 4) {
      err(scope, `${q.id}: contains duplicate option text`);
    }
  }

  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) {
    err(scope, `${q.id}: invalid correctIndex (${q.correctIndex})`);
  } else {
    skillDist[q.correctIndex]++;
  }

  if (!q.explanationVi || String(q.explanationVi).trim().length < 25) {
    err(scope, `${q.id}: explanationVi missing or too short (< 25 chars)`);
  }

  if (!Array.isArray(q.distractorAnalysis) || q.distractorAnalysis.length !== 4) {
    err(scope, `${q.id}: distractorAnalysis must be an array of 4 Vietnamese strings`);
  } else {
    q.distractorAnalysis.forEach((d, idx) => {
      if (!d || String(d).trim().length < 10) {
        err(scope, `${q.id}: distractorAnalysis[${idx}] missing or too short`);
      }
    });
  }

  if (!Array.isArray(q.keywords) || q.keywords.length < 1) {
    err(scope, `${q.id}: must include at least 1 keyword/paraphrase item`);
  } else {
    q.keywords.forEach((kw, idx) => {
      if (!kw?.text || !kw?.meaningVi) {
        err(scope, `${q.id}: keywords[${idx}] missing text or meaningVi`);
      }
    });
  }
}

function validateVocabIds(scope, unitId, vocabIds, extras = []) {
  if (!Array.isArray(vocabIds) || vocabIds.length < 5) {
    err(scope, `Must reference at least 5 valid vocabIds (found ${vocabIds?.length || 0})`);
    return;
  }
  const uniqueUnitVocab = new Set();
  for (const vid of vocabIds) {
    const rec = validVocabById.get(vid);
    if (!rec) {
      err(scope, `Invalid vocabId "${vid}" (not found in summit-ent503.js)`);
    } else {
      stats.uniqueVocabIdsUsed.add(vid);
      if (rec.unitId === unitId) uniqueUnitVocab.add(vid);
    }
  }
  if (uniqueUnitVocab.size < 5) {
    err(scope, `Must include at least 5 distinct vocabIds from unit ${unitId} (found ${uniqueUnitVocab.size})`);
  }
  for (const vid of extras) {
    if (vid && !validVocabById.has(vid)) {
      err(scope, `Invalid phrase/keyVocab vocabId "${vid}"`);
    }
  }
}

function checkDistribution(scope, dist) {
  const total = dist.reduce((a, b) => a + b, 0);
  if (!total) return;
  const labels = ["A", "B", "C", "D"];
  dist.forEach((cnt, idx) => {
    const pct = (cnt / total) * 100;
    if (pct < 18 || pct > 33) {
      err(
        scope,
        `Answer distribution skew: option ${labels[idx]} is ${cnt}/${total} (${pct.toFixed(1)}%), expected 18%–33%`
      );
    }
  });
}

for (const unitId of UNIT_IDS) {
  if (!validSectionIdsByUnit.has(unitId)) {
    err(unitId, "Unknown unitId");
    continue;
  }
  stats.unitsChecked++;
  const validSections = validSectionIdsByUnit.get(unitId);

  // ---------- 1. READING BANK ----------
  const rBank = await loadBank("reading", unitId);
  if (!rBank) {
    err(`${unitId}:reading`, `Missing bank module src/data/reading/bank/${unitId}/index.js`);
  } else {
    const expectedIds = [
      `${unitId}-l1-r1`, `${unitId}-l1-r2`, `${unitId}-l1-r3`,
      `${unitId}-l2-r1`, `${unitId}-l2-r2`, `${unitId}-l2-r3`,
      `${unitId}-l3-r1`, `${unitId}-l3-r2`, `${unitId}-l3-r3`,
      `${unitId}-l4-r1`, `${unitId}-l4-r2`, `${unitId}-l4-r3`,
      `${unitId}-rev-r1`,
      `${unitId}-exam-r1`,
    ];
    if (rBank.length !== 14) {
      err(`${unitId}:reading`, `Expected 14 deep Reading exercises, found ${rBank.length}`);
    }
    const presentIds = new Set(rBank.map((p) => p.id));
    for (const eid of expectedIds) {
      if (!presentIds.has(eid)) {
        err(`${unitId}:reading`, `Missing expected Reading ID "${eid}"`);
      }
    }

    const unitRDist = [0, 0, 0, 0];

    for (const p of rBank) {
      const scope = `reading:${p.id}`;
      stats.readingDeepCount++;
      checkPlaceholders(scope, p);

      if (seenExerciseIds.has(p.id)) {
        err(scope, `Duplicate exercise id: ${p.id}`);
      } else {
        seenExerciseIds.add(p.id);
      }

      if (p.unitId !== unitId) err(scope, `unitId mismatch: got "${p.unitId}", expected "${unitId}"`);
      if (!validSections.has(p.sectionId)) err(scope, `Invalid sectionId "${p.sectionId}"`);
      if (!p.title || !p.lessonTag || !p.genre || !p.sourceNote) {
        err(scope, "Missing required metadata (title, lessonTag, genre, or sourceNote)");
      } else {
        const nt = normalizeText(p.title);
        if (seenTitles.has(`r:${nt}`)) {
          err(scope, `Duplicate Reading title matching ${seenTitles.get(`r:${nt}`)}`);
        } else {
          seenTitles.set(`r:${nt}`, p.id);
        }
      }

      if (!Array.isArray(p.paragraphs) || !p.paragraphs.length) {
        err(scope, "Missing paragraphs array");
        continue;
      }

      const flatSentences = p.paragraphs.flatMap((par) => par.sentences || []);
      if (flatSentences.some((s) => !s || !String(s).trim())) {
        err(scope, "Contains empty sentence in paragraphs");
      }
      if (flatSentences[0]) {
        const openKey = normalizeText(flatSentences[0]);
        if (seenOpeningSentences.has(openKey)) {
          err(scope, `Duplicate opening sentence matching ${seenOpeningSentences.get(openKey)}`);
        } else {
          seenOpeningSentences.set(openKey, p.id);
        }
      }

      const wc = wordCount(flatSentences.join(" "));
      const cat = p.category || "lesson";
      const lvl = p.level || "intermediate";

      if (cat === "review") {
        if (wc < 320 || wc > 520) err(scope, `Review word count ${wc} outside 320–520`);
        if (p.paragraphs.length < 3) err(scope, `Review needs >= 3 paragraphs (found ${p.paragraphs.length})`);
      } else if (cat === "unit-exam" || lvl === "exam") {
        if (wc < 450 || wc > 680) err(scope, `Exam word count ${wc} outside 450–680`);
        if (p.paragraphs.length < 4) err(scope, `Exam needs >= 4 paragraphs (found ${p.paragraphs.length})`);
      } else if (lvl === "foundation") {
        if (wc < 200 || wc > 310) err(scope, `Foundation word count ${wc} outside 200–310`);
        if (p.paragraphs.length < 2) err(scope, `Foundation needs >= 2 paragraphs (found ${p.paragraphs.length})`);
      } else {
        if (wc < 300 || wc > 470) err(scope, `Intermediate word count ${wc} outside 300–470`);
        if (p.paragraphs.length < 3) err(scope, `Intermediate needs >= 3 paragraphs (found ${p.paragraphs.length})`);
      }

      if (!Array.isArray(p.translationVi) || p.translationVi.length !== p.paragraphs.length) {
        err(scope, `translationVi must be an array matching paragraphs.length (${p.paragraphs.length})`);
      } else if (p.translationVi.some((t) => !t || String(t).trim().length < 20)) {
        err(scope, "translationVi contains empty or too-short paragraph translation");
      }

      if (!Array.isArray(p.phrases) || p.phrases.length < 4) {
        err(scope, `Needs at least 4 contextual phrases (found ${p.phrases?.length || 0})`);
      } else {
        for (const ph of p.phrases) {
          if (!ph?.phrase || !ph?.meaning || !ph?.contextNote) {
            err(scope, `Incomplete phrase entry: ${JSON.stringify(ph)}`);
            continue;
          }
          const matched = flatSentences.some((s) =>
            segmentSentenceWithPhrases(s, [ph]).some((seg) => seg.type === "phrase")
          );
          if (!matched) {
            err(scope, `Phrase "${ph.phrase}" not found with word boundaries in passage`);
          }
        }
      }

      validateVocabIds(
        scope,
        unitId,
        p.vocabIds,
        (p.phrases || []).map((ph) => ph.vocabId).filter(Boolean)
      );

      if (!Array.isArray(p.questions)) {
        err(scope, "Missing questions array");
        continue;
      }
      const qCount = p.questions.length;
      if (cat === "unit-exam" && qCount !== 10) err(scope, `Unit Exam must have 10 questions (found ${qCount})`);
      else if (cat === "review" && qCount !== 8) err(scope, `Review must have 8 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "foundation" && qCount !== 5) err(scope, `Foundation must have 5 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "intermediate" && (qCount < 7 || qCount > 8)) err(scope, `Intermediate must have 7–8 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "exam" && (qCount < 8 || qCount > 10)) err(scope, `Exam lesson must have 8–10 questions (found ${qCount})`);

      for (const q of p.questions) {
        stats.readingQuestions++;
        validateQuestionCommon(scope, q, unitRDist);
        if (!Number.isInteger(q.paragraphIndex) || q.paragraphIndex < 0 || q.paragraphIndex >= p.paragraphs.length) {
          err(scope, `${q.id}: invalid paragraphIndex (${q.paragraphIndex})`);
        } else {
          const parText = normalizeText((p.paragraphs[q.paragraphIndex].sentences || []).join(" "));
          const quote = normalizeText(q.evidenceQuote);
          if (!quote || quote.length < 12) {
            err(scope, `${q.id}: evidenceQuote missing or too short`);
          } else if (!parText.includes(quote)) {
            err(scope, `${q.id}: evidenceQuote "${q.evidenceQuote}" not found verbatim in paragraph ${q.paragraphIndex}`);
          }
        }
      }
    }

    unitRDist.forEach((c, i) => (stats.globalReadingDist[i] += c));
    checkDistribution(`${unitId}:reading`, unitRDist);
  }

  // ---------- 2. LISTENING BANK ----------
  const lBank = await loadBank("listening", unitId);
  if (!lBank) {
    err(`${unitId}:listening`, `Missing bank module src/data/listening/bank/${unitId}/index.js`);
  } else {
    const expectedIds = [
      `${unitId}-l1-l1`, `${unitId}-l1-l2`, `${unitId}-l1-l3`,
      `${unitId}-l2-l1`, `${unitId}-l2-l2`, `${unitId}-l2-l3`,
      `${unitId}-l3-l1`, `${unitId}-l3-l2`, `${unitId}-l3-l3`,
      `${unitId}-l4-l1`, `${unitId}-l4-l2`, `${unitId}-l4-l3`,
      `${unitId}-rev-l1`,
      `${unitId}-exam-l1`,
    ];
    if (lBank.length !== 14) {
      err(`${unitId}:listening`, `Expected 14 deep Listening exercises, found ${lBank.length}`);
    }
    const presentIds = new Set(lBank.map((ex) => ex.id));
    for (const eid of expectedIds) {
      if (!presentIds.has(eid)) {
        err(`${unitId}:listening`, `Missing expected Listening ID "${eid}"`);
      }
    }

    const unitLDist = [0, 0, 0, 0];

    for (const ex of lBank) {
      const scope = `listening:${ex.id}`;
      stats.listeningDeepCount++;
      checkPlaceholders(scope, ex);

      if (seenExerciseIds.has(ex.id)) {
        err(scope, `Duplicate exercise id: ${ex.id}`);
      } else {
        seenExerciseIds.add(ex.id);
      }

      if (ex.unitId !== unitId) err(scope, `unitId mismatch: got "${ex.unitId}", expected "${unitId}"`);
      if (!validSections.has(ex.sectionId)) err(scope, `Invalid sectionId "${ex.sectionId}"`);
      if (!ex.title || !ex.lessonTag || !ex.context || !ex.format || !ex.sourceNote) {
        err(scope, "Missing required metadata (title, lessonTag, context, format, or sourceNote)");
      } else {
        const nt = normalizeText(ex.title);
        if (seenTitles.has(`l:${nt}`)) {
          err(scope, `Duplicate Listening title matching ${seenTitles.get(`l:${nt}`)}`);
        } else {
          seenTitles.set(`l:${nt}`, ex.id);
        }
      }

      if (ex.audioMode !== "tts" && ex.audioMode !== "url") {
        err(scope, `Invalid audioMode "${ex.audioMode}" (must be "tts" or "url")`);
      }
      if (ex.audioMode === "url") {
        if (!ex.audioUrl || !/^https?:\/\/|^\/audio\//i.test(ex.audioUrl)) {
          err(scope, `Invalid audioUrl "${ex.audioUrl}"`);
        }
      }

      if (!Array.isArray(ex.speakers) || ex.speakers.length < 1) {
        err(scope, "Missing speakers metadata array");
      } else {
        for (const sp of ex.speakers) {
          if (!sp?.name || !sp?.role || !["male", "female"].includes(sp?.gender) || !sp?.accent) {
            err(scope, `Incomplete speaker profile: ${JSON.stringify(sp)}`);
          }
        }
      }

      if (!Array.isArray(ex.lines) || !ex.lines.length) {
        err(scope, "Missing lines transcript array");
        continue;
      }

      const speakerNames = new Set((ex.speakers || []).map((s) => s.name));
      let prevTime = -1;
      for (let li = 0; li < ex.lines.length; li++) {
        const ln = ex.lines[li];
        if (!ln?.speaker || !ln?.text || !ln?.vi) {
          err(scope, `Line ${li} missing speaker, text, or vi`);
        } else if (speakerNames.size && !speakerNames.has(ln.speaker)) {
          err(scope, `Line ${li} speaker "${ln.speaker}" not declared in speakers[]`);
        }
        if (typeof ln?.timeSec !== "number" || ln.timeSec < prevTime) {
          err(scope, `Line ${li} has invalid/decreasing timeSec (${ln?.timeSec}, prev ${prevTime})`);
        } else {
          prevTime = ln.timeSec;
        }
      }

      if (ex.lines[0]?.text) {
        const openKey = `l:${normalizeText(ex.lines[0].text)}`;
        if (seenOpeningSentences.has(openKey)) {
          err(scope, `Duplicate opening line matching ${seenOpeningSentences.get(openKey)}`);
        } else {
          seenOpeningSentences.set(openKey, ex.id);
        }
      }

      const wc = wordCount(ex.lines.map((l) => l.text).join(" "));
      const cat = ex.category || "lesson";
      const lvl = ex.level || "intermediate";

      if (cat === "review") {
        if (wc < 280 || wc > 470) err(scope, `Review word count ${wc} outside 280–470`);
        if (ex.lines.length < 10) err(scope, `Review needs >= 10 lines (found ${ex.lines.length})`);
      } else if (cat === "unit-exam" || lvl === "exam") {
        if (wc < 380 || wc > 640) err(scope, `Exam word count ${wc} outside 380–640`);
        if (ex.lines.length < 12) err(scope, `Exam needs >= 12 lines (found ${ex.lines.length})`);
      } else if (lvl === "foundation") {
        if (wc < 150 || wc > 270) err(scope, `Foundation word count ${wc} outside 150–270`);
        if (ex.lines.length < 6) err(scope, `Foundation needs >= 6 lines (found ${ex.lines.length})`);
      } else {
        if (wc < 260 || wc > 450) err(scope, `Intermediate word count ${wc} outside 260–450`);
        if (ex.lines.length < 10) err(scope, `Intermediate needs >= 10 lines (found ${ex.lines.length})`);
      }

      if (!Array.isArray(ex.keyVocab) || ex.keyVocab.length < 4) {
        err(scope, `Needs at least 4 keyVocab items (found ${ex.keyVocab?.length || 0})`);
      } else {
        for (const kv of ex.keyVocab) {
          if (!kv?.phrase || !kv?.meaning) {
            err(scope, `Incomplete keyVocab entry: ${JSON.stringify(kv)}`);
          }
        }
      }

      validateVocabIds(
        scope,
        unitId,
        ex.vocabIds,
        (ex.keyVocab || []).map((kv) => kv.vocabId).filter(Boolean)
      );

      if (!Array.isArray(ex.questions)) {
        err(scope, "Missing questions array");
        continue;
      }
      const qCount = ex.questions.length;
      if (cat === "unit-exam" && qCount !== 10) err(scope, `Unit Exam must have 10 questions (found ${qCount})`);
      else if (cat === "review" && qCount !== 8) err(scope, `Review must have 8 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "foundation" && qCount !== 5) err(scope, `Foundation must have 5 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "intermediate" && (qCount < 7 || qCount > 8)) err(scope, `Intermediate must have 7–8 questions (found ${qCount})`);
      else if (cat === "lesson" && lvl === "exam" && (qCount < 8 || qCount > 10)) err(scope, `Exam lesson must have 8–10 questions (found ${qCount})`);

      for (const q of ex.questions) {
        stats.listeningQuestions++;
        validateQuestionCommon(scope, q, unitLDist);
        if (!Number.isInteger(q.evidenceLineIndex) || q.evidenceLineIndex < 0 || q.evidenceLineIndex >= ex.lines.length) {
          err(scope, `${q.id}: invalid evidenceLineIndex (${q.evidenceLineIndex})`);
        } else {
          const lineText = normalizeText(ex.lines[q.evidenceLineIndex].text);
          const quote = normalizeText(q.evidenceQuote);
          if (!quote || quote.length < 10) {
            err(scope, `${q.id}: evidenceQuote missing or too short`);
          } else if (!lineText.includes(quote)) {
            err(scope, `${q.id}: evidenceQuote "${q.evidenceQuote}" not found verbatim in line ${q.evidenceLineIndex}`);
          }
        }
      }
    }

    unitLDist.forEach((c, i) => (stats.globalListeningDist[i] += c));
    checkDistribution(`${unitId}:listening`, unitLDist);
  }
}

// Also verify all 60 legacy Reading & 60 legacy Listening items remain intact
if (!targetUnit) {
  const legacyR = [...READING_U01_U05, ...READING_U06_U10];
  const legacyL = [...LISTENING_U01_U05, ...LISTENING_U06_U10];
  if (legacyR.length !== 60) err("legacy:reading", `Expected 60 legacy readings, found ${legacyR.length}`);
  if (legacyL.length !== 60) err("legacy:listening", `Expected 60 legacy listenings, found ${legacyL.length}`);
  for (const ex of legacyL) {
    for (const ln of ex.lines || []) {
      if (ln.blank && !splitLineByBlank(ln.text, ln.blank.answer)) {
        err(`legacy:listening:${ex.id}`, `Blank "${ln.blank.answer}" not found`);
      }
    }
  }
  checkDistribution("global:reading", stats.globalReadingDist);
  checkDistribution("global:listening", stats.globalListeningDist);
}

console.log(`\n=== CONTENT VALIDATION SUMMARY (${targetUnit || "ALL 10 UNITS"}) ===`);
console.log(`Units checked:        ${stats.unitsChecked}`);
console.log(`Deep Reading items:   ${stats.readingDeepCount} (${stats.readingQuestions} MCQs)`);
console.log(`Deep Listening items: ${stats.listeningDeepCount} (${stats.listeningQuestions} MCQs)`);
console.log(`Total Deep MCQs:      ${stats.readingQuestions + stats.listeningQuestions}`);
console.log(`Unique ENT503 vocabs: ${stats.uniqueVocabIdsUsed.size}`);
console.log(`Reading A/B/C/D:      ${stats.globalReadingDist.join(" / ")}`);
console.log(`Listening A/B/C/D:    ${stats.globalListeningDist.join(" / ")}`);

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings.slice(0, 30)) console.log(`  [WARN] ${w}`);
}

if (errors.length) {
  console.error(`\nFAILED with ${errors.length} error(s):`);
  for (const e of errors.slice(0, 80)) console.error(`  [ERR] ${e}`);
  if (errors.length > 80) console.error(`  ... and ${errors.length - 80} more error(s)`);
  process.exit(1);
}

console.log(`\nALL CONTENT VALIDATION CHECKS PASSED (0 errors)!`);
