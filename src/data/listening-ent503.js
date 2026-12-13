/**
 * Summit 2 – ENT503 Listening dataset compatibility barrel.
 * - Preserves LISTENING_EXERCISES (60 legacy quick-drill tracks) for existing tests & audits.
 * - Re-exports lightweight manifest & lazy loaders from ./listening/loader.js (zero duplication).
 */

import { LISTENING_U01_U05 } from "./listening/u01-u05.js";
import { LISTENING_U06_U10 } from "./listening/u06-u10.js";

export {
  LISTENING_CATALOG,
  getListeningCatalogByUnit,
  loadListeningUnit,
  loadAllListeningUnits,
} from "./listening/loader.js";

export const LISTENING_MIN_PER_UNIT = 5;
export const LISTENING_MAX_PER_UNIT = 25;

export const LISTENING_EXERCISES = [...LISTENING_U01_U05, ...LISTENING_U06_U10];

export function getListeningByUnit(unitId) {
  if (!unitId || unitId === "ALL") return LISTENING_EXERCISES;
  return LISTENING_EXERCISES.filter((ex) => ex.unitId === unitId);
}
