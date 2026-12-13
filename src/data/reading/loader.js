/**
 * Lightweight lazy loader for Summit 2 – ENT503 Reading bank.
 * Imports ONLY the tiny manifest statically; dynamically loads both the Unit's deep bank
 * and its legacy quick-drill half on demand so /progress and initial routes stay light.
 */

import { READING_CATALOG } from "./manifest.js";

export { READING_CATALOG };

export function getReadingCatalogByUnit(unitId) {
  if (!unitId || unitId === "ALL") return READING_CATALOG;
  return READING_CATALOG.filter((p) => p.unitId === unitId);
}

const READING_BANK_LOADERS = {
  u01: () => import("./bank/u01/index.js").then((m) => m.READING_BANK_U01 || []),
  u02: () => import("./bank/u02/index.js").then((m) => m.READING_BANK_U02 || []),
  u03: () => import("./bank/u03/index.js").then((m) => m.READING_BANK_U03 || []),
  u04: () => import("./bank/u04/index.js").then((m) => m.READING_BANK_U04 || []),
  u05: () => import("./bank/u05/index.js").then((m) => m.READING_BANK_U05 || []),
  u06: () => import("./bank/u06/index.js").then((m) => m.READING_BANK_U06 || []),
  u07: () => import("./bank/u07/index.js").then((m) => m.READING_BANK_U07 || []),
  u08: () => import("./bank/u08/index.js").then((m) => m.READING_BANK_U08 || []),
  u09: () => import("./bank/u09/index.js").then((m) => m.READING_BANK_U09 || []),
  u10: () => import("./bank/u10/index.js").then((m) => m.READING_BANK_U10 || []),
};

const FIRST_HALF_UNITS = new Set(["u01", "u02", "u03", "u04", "u05"]);
const readingUnitCache = new Map();

async function loadLegacyReadingForUnit(unitId) {
  const list = FIRST_HALF_UNITS.has(unitId)
    ? await import("./u01-u05.js").then((m) => m.READING_U01_U05 || [])
    : await import("./u06-u10.js").then((m) => m.READING_U06_U10 || []);
  return list.filter((p) => p.unitId === unitId);
}

/**
 * Lazy-load all Reading exercises for a Unit (14 deep exam-grade passages + 6 legacy quick drills).
 */
export async function loadReadingUnit(unitId) {
  const uid = String(unitId || "u01");
  if (readingUnitCache.has(uid)) {
    return readingUnitCache.get(uid);
  }
  const loader = READING_BANK_LOADERS[uid];
  const [deepItems, legacyItems] = await Promise.all([
    loader ? loader().catch(() => []) : Promise.resolve([]),
    loadLegacyReadingForUnit(uid).catch(() => []),
  ]);
  const combined = [...deepItems, ...legacyItems];
  readingUnitCache.set(uid, combined);
  return combined;
}

/**
 * Load all Reading exercises across all 10 Units (used by CLI audits & tests).
 */
export async function loadAllReadingUnits() {
  const unitIds = Object.keys(READING_BANK_LOADERS);
  const chunks = await Promise.all(unitIds.map((uid) => loadReadingUnit(uid)));
  return chunks.flat();
}
