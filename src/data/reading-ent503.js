/**
 * Summit 2 – ENT503 Reading dataset compatibility barrel.
 * - Preserves READING_PASSAGES (60 legacy quick-drill passages) for existing tests & audits.
 * - Re-exports lightweight manifest & lazy loaders from ./reading/loader.js (zero duplication).
 */

import { READING_U01_U05 } from "./reading/u01-u05.js";
import { READING_U06_U10 } from "./reading/u06-u10.js";

export {
  READING_CATALOG,
  getReadingCatalogByUnit,
  loadReadingUnit,
  loadAllReadingUnits,
} from "./reading/loader.js";

export const READING_MIN_PER_UNIT = 5;
export const READING_MAX_PER_UNIT = 25;

export const READING_PASSAGES = [...READING_U01_U05, ...READING_U06_U10];

export function getReadingByUnit(unitId) {
  if (!unitId || unitId === "ALL") return READING_PASSAGES;
  return READING_PASSAGES.filter((p) => p.unitId === unitId);
}
