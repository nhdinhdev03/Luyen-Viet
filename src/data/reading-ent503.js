/**
 * Aggregated Summit 2 – ENT503 Reading dataset (60 passages: 6 per Unit across 10 Units).
 */

import { READING_U01_U05 } from "./reading/u01-u05.js";
import { READING_U06_U10 } from "./reading/u06-u10.js";

export const READING_MIN_PER_UNIT = 5;
export const READING_MAX_PER_UNIT = 10;

export const READING_PASSAGES = [...READING_U01_U05, ...READING_U06_U10];

export function getReadingByUnit(unitId) {
  if (!unitId || unitId === "ALL") return READING_PASSAGES;
  return READING_PASSAGES.filter((p) => p.unitId === unitId);
}

export function getReadingById(id) {
  return READING_PASSAGES.find((p) => p.id === id) || null;
}
