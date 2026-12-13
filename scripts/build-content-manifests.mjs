import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { READING_U01_U05 } from "../src/data/reading/u01-u05.js";
import { READING_U06_U10 } from "../src/data/reading/u06-u10.js";
import { LISTENING_U01_U05 } from "../src/data/listening/u01-u05.js";
import { LISTENING_U06_U10 } from "../src/data/listening/u06-u10.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const UNIT_IDS = ["u01", "u02", "u03", "u04", "u05", "u06", "u07", "u08", "u09", "u10"];

function countWords(text) {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function readingWordCount(p) {
  if (Array.isArray(p.paragraphs)) {
    return countWords(p.paragraphs.flatMap((par) => par.sentences || []).join(" "));
  }
  return countWords((p.sentences || []).join(" "));
}

function listeningWordCount(ex) {
  return countWords((ex.lines || []).map((l) => l.text).join(" "));
}

function inferLegacySectionId(unitId, lessonTag) {
  const t = String(lessonTag || "").toLowerCase();
  if (t.includes("preview")) return `${unitId}-preview`;
  if (t.includes("lesson 1")) return `${unitId}-lesson-1`;
  if (t.includes("lesson 2")) return `${unitId}-lesson-2`;
  if (t.includes("lesson 3")) return `${unitId}-lesson-3`;
  if (t.includes("lesson 4")) return `${unitId}-lesson-4`;
  if (t.includes("review")) return `${unitId}-review`;
  return `${unitId}-preview`;
}

async function loadBankModule(skill, unitId) {
  const indexPath = path.join(ROOT, "src", "data", skill, "bank", unitId, "index.js");
  if (!fs.existsSync(indexPath)) return [];
  const mod = await import(`${pathToFileURL(indexPath).href}?t=${Date.now()}`);
  const key = `${skill.toUpperCase()}_BANK_${unitId.toUpperCase()}`;
  return Array.isArray(mod[key]) ? mod[key] : Array.isArray(mod.default) ? mod.default : [];
}

async function buildReadingManifest() {
  const legacyAll = [...READING_U01_U05, ...READING_U06_U10];
  const catalog = [];

  for (const unitId of UNIT_IDS) {
    const bankItems = await loadBankModule("reading", unitId);
    for (const p of bankItems) {
      catalog.push({
        id: p.id,
        unitId: p.unitId,
        sectionId: p.sectionId,
        lessonTag: p.lessonTag,
        category: p.category || "lesson",
        level: p.level || "intermediate",
        genre: p.genre || "Article",
        title: p.title,
        questionCount: Array.isArray(p.questions) ? p.questions.length : 2,
        wordCount: readingWordCount(p),
        isLegacy: false,
      });
    }

    const legacyUnit = legacyAll.filter((p) => p.unitId === unitId);
    for (const p of legacyUnit) {
      catalog.push({
        id: p.id,
        unitId: p.unitId,
        sectionId: inferLegacySectionId(unitId, p.lessonTag),
        lessonTag: p.lessonTag,
        category: "quick",
        level: "quick",
        genre: "Quick Drill",
        title: p.title,
        questionCount: 2,
        wordCount: readingWordCount(p),
        isLegacy: true,
      });
    }
  }

  const outPath = path.join(ROOT, "src", "data", "reading", "manifest.js");
  const content = `/**
 * Auto-generated lightweight Reading catalog manifest (do not edit manually).
 * Run: node scripts/build-content-manifests.mjs
 */

export const READING_CATALOG = ${JSON.stringify(catalog, null, 2)};
`;
  fs.writeFileSync(outPath, content, "utf8");
  return catalog;
}

async function buildListeningManifest() {
  const legacyAll = [...LISTENING_U01_U05, ...LISTENING_U06_U10];
  const catalog = [];

  for (const unitId of UNIT_IDS) {
    const bankItems = await loadBankModule("listening", unitId);
    for (const ex of bankItems) {
      const words = listeningWordCount(ex);
      catalog.push({
        id: ex.id,
        unitId: ex.unitId,
        sectionId: ex.sectionId,
        lessonTag: ex.lessonTag,
        category: ex.category || "lesson",
        level: ex.level || "intermediate",
        format: ex.format || "Conversation",
        title: ex.title,
        questionCount: Array.isArray(ex.questions) ? ex.questions.length : 1 + (ex.lines || []).filter((l) => l.blank).length,
        totalLines: (ex.lines || []).length,
        estimatedDurationSec: Number(ex.estimatedDurationSec) || Math.round((words / 145) * 60),
        isLegacy: false,
      });
    }

    const legacyUnit = legacyAll.filter((ex) => ex.unitId === unitId);
    for (const ex of legacyUnit) {
      const words = listeningWordCount(ex);
      const blanks = (ex.lines || []).filter((l) => Boolean(l.blank)).length;
      catalog.push({
        id: ex.id,
        unitId: ex.unitId,
        sectionId: inferLegacySectionId(unitId, ex.lessonTag),
        lessonTag: ex.lessonTag,
        category: "quick",
        level: "quick",
        format: "Quick Cloze",
        title: ex.title,
        questionCount: 1 + blanks,
        totalLines: (ex.lines || []).length,
        estimatedDurationSec: Math.max(20, Math.round((words / 145) * 60)),
        isLegacy: true,
      });
    }
  }

  const outPath = path.join(ROOT, "src", "data", "listening", "manifest.js");
  const content = `/**
 * Auto-generated lightweight Listening catalog manifest (do not edit manually).
 * Run: node scripts/build-content-manifests.mjs
 */

export const LISTENING_CATALOG = ${JSON.stringify(catalog, null, 2)};
`;
  fs.writeFileSync(outPath, content, "utf8");
  return catalog;
}

const rCat = await buildReadingManifest();
const lCat = await buildListeningManifest();

const rDeep = rCat.filter((x) => !x.isLegacy).length;
const lDeep = lCat.filter((x) => !x.isLegacy).length;
console.log(
  `Built manifests: Reading ${rCat.length} (${rDeep} deep + ${rCat.length - rDeep} quick) | Listening ${lCat.length} (${lDeep} deep + ${lCat.length - lDeep} quick)`
);
