/**
 * Summit 2 – ENT503 Listening dataset entry point.
 * - Preserves all 60 original quick-drill tracks (LISTENING_EXERCISES) for backward compatibility.
 * - Exposes lightweight LISTENING_CATALOG manifest (all 200 tracks across 10 Units).
 * - Lazy-loads per-Unit deep Listening banks (14 tracks/Unit: 12 Lesson + 1 Review + 1 Unit Exam)
 *   on demand so Vite code-splits each Unit into its own separate chunk.
 */

import { LISTENING_U01_U05 } from "./listening/u01-u05.js";
import { LISTENING_U06_U10 } from "./listening/u06-u10.js";
import { LISTENING_CATALOG } from "./listening/manifest.js";

export const LISTENING_MIN_PER_UNIT = 5;
export const LISTENING_MAX_PER_UNIT = 25;

// Legacy 60 quick-drill listening tracks kept intact for existing tests & saved progress compatibility
export const LISTENING_EXERCISES = [...LISTENING_U01_U05, ...LISTENING_U06_U10];

export { LISTENING_CATALOG };

export function getListeningByUnit(unitId) {
  if (!unitId || unitId === "ALL") return LISTENING_EXERCISES;
  return LISTENING_EXERCISES.filter((ex) => ex.unitId === unitId);
}

export function getListeningCatalogByUnit(unitId) {
  if (!unitId || unitId === "ALL") return LISTENING_CATALOG;
  return LISTENING_CATALOG.filter((ex) => ex.unitId === unitId);
}

const LISTENING_BANK_LOADERS = {
  u01: () => import("./listening/bank/u01/index.js").then((m) => m.LISTENING_BANK_U01 || []),
  u02: () => import("./listening/bank/u02/index.js").then((m) => m.LISTENING_BANK_U02 || []),
  u03: () => import("./listening/bank/u03/index.js").then((m) => m.LISTENING_BANK_U03 || []),
  u04: () => import("./listening/bank/u04/index.js").then((m) => m.LISTENING_BANK_U04 || []),
  u05: () => import("./listening/bank/u05/index.js").then((m) => m.LISTENING_BANK_U05 || []),
  u06: () => import("./listening/bank/u06/index.js").then((m) => m.LISTENING_BANK_U06 || []),
  u07: () => import("./listening/bank/u07/index.js").then((m) => m.LISTENING_BANK_U07 || []),
  u08: () => import("./listening/bank/u08/index.js").then((m) => m.LISTENING_BANK_U08 || []),
  u09: () => import("./listening/bank/u09/index.js").then((m) => m.LISTENING_BANK_U09 || []),
  u10: () => import("./listening/bank/u10/index.js").then((m) => m.LISTENING_BANK_U10 || []),
};

const listeningUnitCache = new Map();

/**
 * Lazy-load all Listening exercises for a Unit (14 deep exam-grade tracks + 6 legacy quick drills).
 */
export async function loadListeningUnit(unitId) {
  const uid = String(unitId || "u01");
  if (listeningUnitCache.has(uid)) {
    return listeningUnitCache.get(uid);
  }
  const loader = LISTENING_BANK_LOADERS[uid];
  let deepItems = [];
  if (loader) {
    try {
      deepItems = await loader();
    } catch {
      deepItems = [];
    }
  }
  const legacyItems = LISTENING_EXERCISES.filter((ex) => ex.unitId === uid);
  const combined = [...deepItems, ...legacyItems];
  listeningUnitCache.set(uid, combined);
  return combined;
}

/**
 * Load all Listening exercises across all 10 Units (used by tests & CLI audits).
 */
export async function loadAllListeningUnits() {
  const unitIds = Object.keys(LISTENING_BANK_LOADERS);
  const chunks = await Promise.all(unitIds.map((uid) => loadListeningUnit(uid)));
  return chunks.flat();
}
