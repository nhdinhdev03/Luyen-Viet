import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  ENT503_UNITS,
  ENT503_EXPECTED_TOTAL,
} from "../src/data/summit-ent503.js";
import {
  READING_PASSAGES,
  READING_CATALOG,
  READING_MIN_PER_UNIT,
  READING_MAX_PER_UNIT,
} from "../src/data/reading-ent503.js";
import {
  LISTENING_EXERCISES,
  LISTENING_CATALOG,
  LISTENING_MIN_PER_UNIT,
  LISTENING_MAX_PER_UNIT,
} from "../src/data/listening-ent503.js";
import {
  segmentSentenceWithPhrases,
  splitLineByBlank,
} from "../src/lib/comprehension-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const jsFiles = [
  "server.mjs",
  "vite.config.js",
  "src/data/summit-ent503.js",
  "src/data/core-dictionary.js",
  "src/data/reading/u01-u05.js",
  "src/data/reading/u06-u10.js",
  "src/data/reading/manifest.js",
  "src/data/reading/loader.js",
  "src/data/reading-ent503.js",
  "src/data/listening/u01-u05.js",
  "src/data/listening/u06-u10.js",
  "src/data/listening/manifest.js",
  "src/data/listening/loader.js",
  "src/data/listening-ent503.js",
  "src/lib/modes.js",
  "src/lib/storage.js",
  "src/lib/search.js",
  "src/lib/import-parser.js",
  "src/lib/study-engine.js",
  "src/lib/comprehension-engine.js",
  "src/lib/progress-engine.js",
  "src/lib/essay-engine.js",
  "src/lib/backup.js",
  "src/lib/speech.js",
  "src/lib/multiplayer-api.js",
  "src/lib/highlight-prefs.js",
  "src/lib/translate-cache.js",
  "src/lib/translate-engine.js",
  "src/lib/vocab-saver.js",
  "src/lib/popup-position.js",
];

console.log("1. Checking JavaScript module syntax...");
for (const rel of jsFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required file: ${rel}`);
  }
  execFileSync(process.execPath, ["--check", full], { stdio: "inherit" });
  console.log(`   [OK] ${rel}`);
}

console.log("\n2. Auditing Summit 2 – ENT503 vocabulary dataset...");
const expectedUnitTitles = [
  "01. Dreams and Goals",
  "02. Character and Responsibility",
  "03. Fears, Hardships, and Heroism",
  "04. Getting Along with Others",
  "05. Humor",
  "06. Troubles While Traveling",
  "07. Mind Over Matter",
  "08. Performing at Your Best",
  "09. What Lies Ahead?",
  "10. An Interconnected World",
];

if (ENT503_UNITS.length !== 10) {
  throw new Error(`Expected 10 Units, found ${ENT503_UNITS.length}`);
}

let grandTotal = 0;
const seenIds = new Set();

ENT503_UNITS.forEach((u, idx) => {
  if (u.displayTitle !== expectedUnitTitles[idx]) {
    throw new Error(
      `Unit ${idx + 1} title mismatch: got "${u.displayTitle}", expected "${expectedUnitTitles[idx]}"`
    );
  }
  let unitCount = 0;
  for (const sec of u.sections) {
    unitCount += sec.items.length;
    for (const item of sec.items) {
      if (!item.term || !item.meaning || !item.pos || !item.example) {
        throw new Error(`Incomplete item in ${sec.id}: ${JSON.stringify(item)}`);
      }
      if (seenIds.has(item.id)) {
        throw new Error(`Duplicate item ID: ${item.id}`);
      }
      seenIds.add(item.id);
    }
  }
  grandTotal += unitCount;
  console.log(`   [OK] ${u.displayTitle}: ${unitCount} items across ${u.sections.length} sections`);
});

if (grandTotal !== ENT503_EXPECTED_TOTAL) {
  throw new Error(`Expected ${ENT503_EXPECTED_TOTAL} items, found ${grandTotal}`);
}
console.log(`   [OK] Total ENT503 items: ${grandTotal}/${ENT503_EXPECTED_TOTAL} (0 missing, 0 duplicates)`);

console.log("\n2b. Auditing Reading & Listening datasets across all 10 Units...");
const readingIds = new Set();
const listeningIds = new Set();
for (const u of ENT503_UNITS) {
  const rList = READING_PASSAGES.filter((p) => p.unitId === u.id);
  const lList = LISTENING_EXERCISES.filter((ex) => ex.unitId === u.id);
  if (rList.length < READING_MIN_PER_UNIT || rList.length > READING_MAX_PER_UNIT) {
    throw new Error(`Unit ${u.id} reading count ${rList.length} outside ${READING_MIN_PER_UNIT}-${READING_MAX_PER_UNIT}`);
  }
  if (lList.length < LISTENING_MIN_PER_UNIT || lList.length > LISTENING_MAX_PER_UNIT) {
    throw new Error(`Unit ${u.id} listening count ${lList.length} outside ${LISTENING_MIN_PER_UNIT}-${LISTENING_MAX_PER_UNIT}`);
  }
  for (const p of rList) {
    if (readingIds.has(p.id)) throw new Error(`Duplicate reading ID: ${p.id}`);
    readingIds.add(p.id);
    if (p.evidenceSentenceIndex < 0 || p.evidenceSentenceIndex >= p.sentences.length) {
      throw new Error(`Invalid evidence index in reading ${p.id}`);
    }
    for (const ph of p.phrases) {
      const ok = p.sentences.some((s) =>
        segmentSentenceWithPhrases(s, [ph]).some((seg) => seg.type === "phrase")
      );
      if (!ok) throw new Error(`Phrase "${ph.phrase}" not found in reading ${p.id}`);
    }
  }
  for (const ex of lList) {
    if (listeningIds.has(ex.id)) throw new Error(`Duplicate listening ID: ${ex.id}`);
    listeningIds.add(ex.id);
    let blanks = 0;
    for (const ln of ex.lines) {
      if (ln.blank) {
        blanks++;
        if (!splitLineByBlank(ln.text, ln.blank.answer)) {
          throw new Error(`Blank "${ln.blank.answer}" not found in listening ${ex.id}`);
        }
      }
    }
    if (blanks < 2) throw new Error(`Too few blanks in listening ${ex.id}`);
  }
}
console.log(
  `   [OK] Legacy Quick Drills — Reading: ${READING_PASSAGES.length} (${READING_PASSAGES.length / 10}/Unit) | Listening: ${LISTENING_EXERCISES.length} (${LISTENING_EXERCISES.length / 10}/Unit)`
);

for (const u of ENT503_UNITS) {
  const rc = READING_CATALOG.filter((p) => p.unitId === u.id);
  const lc = LISTENING_CATALOG.filter((ex) => ex.unitId === u.id);
  if (rc.length !== 20) {
    throw new Error(`Unit ${u.id} READING_CATALOG expected 20 entries, found ${rc.length}`);
  }
  if (lc.length !== 20) {
    throw new Error(`Unit ${u.id} LISTENING_CATALOG expected 20 entries, found ${lc.length}`);
  }
}
console.log(
  `   [OK] Full Catalog Manifests — Reading: ${READING_CATALOG.length} (20/Unit) | Listening: ${LISTENING_CATALOG.length} (20/Unit)`
);

console.log("\n3. Checking Vite entry, legal pages, and production build output...");
for (const rel of ["index.html", "public/privacy.html", "public/terms.html", "public/favicon.svg"]) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    throw new Error(`Missing required file: ${rel}`);
  }
}

const distIndex = path.join(ROOT, "dist", "index.html");
if (fs.existsSync(distIndex)) {
  const distAssets = fs.readdirSync(path.join(ROOT, "dist", "assets"));
  const hasMultiplayerChunk = distAssets.some((f) => /MultiplayerPage.*\.js$/i.test(f));
  const hasReadingChunk = distAssets.some((f) => /ReadingPage.*\.js$/i.test(f));
  const hasListeningChunk = distAssets.some((f) => /ListeningPage.*\.js$/i.test(f));
  const hasProgressChunk = distAssets.some((f) => /ProgressPage.*\.js$/i.test(f));
  console.log(`   [OK] dist/index.html present (${distAssets.length} built assets)`);
  if (hasMultiplayerChunk) {
    console.log("   [OK] Multiplayer route is code-split into its own lazy chunk");
  }
  if (hasReadingChunk && hasListeningChunk && hasProgressChunk) {
    console.log("   [OK] Reading, Listening, and Progress routes are code-split into lazy chunks");
  }
  const lazyUnitChunks = distAssets.filter((f) => /^u\d{2}-[A-Za-z0-9_-]+\.js$/i.test(f));
  const lazyLegacyChunks = distAssets.filter((f) => /^u0[16]-u(?:05|10)-[A-Za-z0-9_-]+\.js$/i.test(f));
  if (lazyUnitChunks.length < 20) {
    throw new Error(`Expected >= 20 lazy per-unit Reading/Listening chunks, found ${lazyUnitChunks.length}`);
  }
  console.log(
    `   [OK] Lazy per-unit Reading/Listening chunks verified (${lazyUnitChunks.length} deep unit chunks + ${lazyLegacyChunks.length} lazy legacy chunks)`
  );
} else {
  console.log("   [INFO] dist/ not built yet — run `npm run build` before production start");
}

console.log("\nALL BUILD & DATA INTEGRITY CHECKS PASSED!");
