/**
 * Summit 2 – ENT503 Reading dataset entry point.
 * - Preserves all 60 original quick-drill passages (READING_PASSAGES) for backward compatibility.
 * - Exposes lightweight READING_CATALOG manifest (all 200 passages across 10 Units).
 * - Lazy-loads per-Unit deep Reading banks (14 passages/Unit: 12 Lesson + 1 Review + 1 Unit Exam)
 *   on demand so Vite code-splits each Unit into its own separate chunk.
 */

import { READING_U01_U05 } from "./reading/u01-u05.js";
import { READING_U06_U10 } from "./reading/u06-u10.js";
import { READING_CATALOG } from "./reading/manifest.js";

export const READING_MIN_PER_UNIT = 5;
export const READING_MAX_PER_UNIT = 25;

// Legacy 60 quick-drill passages kept intact for existing tests & saved progress compatibility
export const READING_PASSAGES = [...READING_U01_U05, ...READING_U06_U10];

export { READING_CATALOG };

export function getReadingByUnit(unitId) {
  if (!unitId || unitId === "ALL") return READING_PASSAGES;
  return READING_PASSAGES.filter((p) => p.unitId === unitId);
}

export function getReadingCatalogByUnit(unitId) {
  if (!unitId || unitId === "ALL") return READING_CATALOG;
  return READING_CATALOG.filter((p) => p.unitId === unitId);
}

const READING_BANK_LOADERS = {
  u01: () => import("./reading/bank/u01/index.js").then((m) => m.READING_BANK_U01 || []),
  u02: () => import("./reading/bank/u02/index.js").then((m) => m.READING_BANK_U02 || []),
  u03: () => import("./reading/bank/u03/index.js").then((m) => m.READING_BANK_U03 || []),
  u04: () => import("./reading/bank/u04/index.js").then((m) => m.READING_BANK_U04 || []),
  u05: () => import("./reading/bank/u05/index.js").then((m) => m.READING_BANK_U05 || []),
  u06: () => import("./reading/bank/u06/index.js").then((m) => m.READING_BANK_U06 || []),
  u07: () => import("./reading/bank/u07/index.js").then((m) => m.READING_BANK_U07 || []),
  u08: () => import("./reading/bank/u08/index.js").then((m) => m.READING_BANK_U08 || []),
  u09: () => import("./reading/bank/u09/index.js").then((m) => m.READING_BANK_U09 || []),
  u10: () => import("./reading/bank/u10/index.js").then((m) => m.READING_BANK_U10 || []),
};

const readingUnitCache = new Map();

/**
 * Lazy-load all Reading exercises for a Unit (14 deep exam-grade passages + 6 legacy quick drills).
 */
export async function loadReadingUnit(unitId) {
  const uid = String(unitId || "u01");
  if (readingUnitCache.has(uid)) {
    return readingUnitCache.get(uid);
  }
  const loader = READING_BANK_LOADERS[uid];
  let deepItems = [];
  if (loader) {
    try {
      deepItems = await loader();
    } catch {
      deepItems = [];
    }
  }
  const legacyItems = READING_PASSAGES.filter((p) => p.unitId === uid);
  const combined = [...deepItems, ...legacyItems];
  readingUnitCache.set(uid, combined);
  return combined;
}

/**
 * Load all Reading exercises across all 10 Units (used by tests & CLI audits).
 */
export async function loadAllReadingUnits() {
  const unitIds = Object.keys(READING_BANK_LOADERS);
  const chunks = await Promise.all(unitIds.map((uid) => loadReadingUnit(uid)));
  return chunks.flat();
}
