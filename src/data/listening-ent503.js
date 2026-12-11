/**
 * Aggregated Summit 2 – ENT503 Listening dataset (60 exercises: 6 per Unit across 10 Units).
 */

import { LISTENING_U01_U05 } from "./listening/u01-u05.js";
import { LISTENING_U06_U10 } from "./listening/u06-u10.js";

export const LISTENING_MIN_PER_UNIT = 5;
export const LISTENING_MAX_PER_UNIT = 10;

export const LISTENING_EXERCISES = [...LISTENING_U01_U05, ...LISTENING_U06_U10];

export function getListeningByUnit(unitId) {
  if (!unitId || unitId === "ALL") return LISTENING_EXERCISES;
  return LISTENING_EXERCISES.filter((ex) => ex.unitId === unitId);
}

export function getListeningById(id) {
  return LISTENING_EXERCISES.find((ex) => ex.id === id) || null;
}
