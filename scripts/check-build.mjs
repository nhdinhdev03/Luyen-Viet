import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  ENT503_UNITS,
  ENT503_EXPECTED_TOTAL,
} from "../src/data/summit-ent503.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const jsFiles = [
  "server.mjs",
  "vite.config.js",
  "src/data/summit-ent503.js",
  "src/data/core-dictionary.js",
  "src/lib/modes.js",
  "src/lib/storage.js",
  "src/lib/search.js",
  "src/lib/import-parser.js",
  "src/lib/study-engine.js",
  "src/lib/essay-engine.js",
  "src/lib/backup.js",
  "src/lib/speech.js",
  "src/lib/multiplayer-api.js",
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
  console.log(`   [OK] dist/index.html present (${distAssets.length} built assets)`);
  if (hasMultiplayerChunk) {
    console.log("   [OK] Multiplayer route is code-split into its own lazy chunk");
  }
} else {
  console.log("   [INFO] dist/ not built yet — run `npm run build` before production start");
}

console.log("\nALL BUILD & DATA INTEGRITY CHECKS PASSED!");
