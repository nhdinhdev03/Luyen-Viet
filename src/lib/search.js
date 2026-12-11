/**
 * Combined Vietnamese/English search helper:
 * - Diacritic-insensitive matching (e.g. "don xin viec" matches "đơn xin việc")
 * - Handles đ/Đ <-> d equivalence
 * - Combines Unit + Lesson/Section + text query cleanly
 */

export function normalizeSearchText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesSearchQuery(item, normalizedQuery) {
  if (!normalizedQuery) return true;
  const hay = normalizeSearchText(
    `${item.term || ""} ${item.pos || ""} ${item.meaning || ""} ${item.example || ""}`
  );
  // Multi-word AND matching so "don viec" or "job bank" works intuitively
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  return tokens.every((tok) => hay.includes(tok));
}

export function getSummitItemsByScope(units, unitId = "ALL", sectionId = "ALL") {
  if (!Array.isArray(units) || !units.length) return [];

  if (unitId === "ALL") {
    return units.flatMap((u) =>
      (u.sections || []).flatMap((s) =>
        (s.items || []).map((it) => ({
          ...it,
          unitId: u.id,
          unitDisplayTitle: u.displayTitle,
          sectionId: s.id,
          sectionLabel: s.label,
        }))
      )
    );
  }

  const unit = units.find((u) => u.id === unitId) || units[0];
  if (!unit) return [];

  if (sectionId === "ALL") {
    return (unit.sections || []).flatMap((s) =>
      (s.items || []).map((it) => ({
        ...it,
        unitId: unit.id,
        unitDisplayTitle: unit.displayTitle,
        sectionId: s.id,
        sectionLabel: s.label,
      }))
    );
  }

  const sec = (unit.sections || []).find((s) => s.id === sectionId) || unit.sections?.[0];
  if (!sec) return [];
  return (sec.items || []).map((it) => ({
    ...it,
    unitId: unit.id,
    unitDisplayTitle: unit.displayTitle,
    sectionId: sec.id,
    sectionLabel: sec.label,
  }));
}

export function filterVocabItems(items, query) {
  const norm = normalizeSearchText(query);
  if (!norm) return items;
  return items.filter((it) => matchesSearchQuery(it, norm));
}

export function countSummitTotal(units) {
  if (!Array.isArray(units)) return 0;
  return units.reduce(
    (sum, u) => sum + (u.sections || []).reduce((acc, s) => acc + (s.items?.length || 0), 0),
    0
  );
}

/**
 * Canonical Summit 2 scope title shared across Vocab, StudySession, and Multiplayer pages.
 */
export function formatSummitScopeTitle(
  units,
  unitId = "ALL",
  sectionId = "ALL",
  fallbackTitle = "Summit 2 – ENT503"
) {
  if (!Array.isArray(units) || !units.length) return fallbackTitle;
  if (!unitId || unitId === "ALL") return `${fallbackTitle} · Tất cả ${units.length} Unit`;
  const u = units.find((x) => x.id === unitId);
  if (!u) return fallbackTitle;
  if (!sectionId || sectionId === "ALL") {
    return `Unit ${u.number} – ${u.title} · Ôn cả Unit`;
  }
  const sec = (u.sections || []).find((s) => s.id === sectionId);
  return `Unit ${u.number} – ${u.title} · ${sec ? sec.label : "Ôn cả Unit"}`;
}
