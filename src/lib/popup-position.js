/**
 * Pure viewport-safe popup positioning calculator.
 * - Prefers placing popover above the selection
 * - Auto-flips below if insufficient space above
 * - Clamps horizontally inside the viewport without overflowing
 * - Automatically switches to a mobile bottom sheet when viewport <= 640px
 *   or when neither above nor below has enough room without covering selection
 */

export function computePopupPosition({
  selectionRect,
  popupSize = { width: 340, height: 220 },
  viewport = { width: 1280, height: 800 },
  headerHeight = 84,
  margin = 12,
  gap = 12,
} = {}) {
  const vw = Math.max(320, Number(viewport?.width) || 1280);
  const vh = Math.max(320, Number(viewport?.height) || 800);

  // Mobile phones always get a clean bottom sheet so OS copy/select handles above selection never collide
  if (vw <= 640 || !selectionRect) {
    return {
      mode: "sheet",
      left: 0,
      top: 0,
      placement: "bottom",
      arrowLeft: null,
    };
  }

  const popW = Math.min(vw - margin * 2, Math.max(240, Number(popupSize?.width) || 340));
  const popH = Math.max(120, Number(popupSize?.height) || 220);

  const spaceAbove = selectionRect.top - headerHeight - gap;
  const spaceBelow = vh - selectionRect.bottom - margin - gap;

  // If viewport is vertically cramped (e.g., mobile landscape / split screen) and neither side fits cleanly, use sheet
  if (spaceAbove < Math.min(popH, 160) && spaceBelow < Math.min(popH, 160)) {
    return {
      mode: "sheet",
      left: 0,
      top: 0,
      placement: "bottom",
      arrowLeft: null,
    };
  }

  let placement = "top";
  let top = selectionRect.top - popH - gap;

  if (top < headerHeight + margin) {
    if (spaceBelow >= spaceAbove) {
      placement = "bottom";
      top = selectionRect.bottom + gap;
    } else {
      placement = "top";
      top = Math.max(headerHeight + margin, selectionRect.top - popH - gap);
    }
  }

  // Clamp vertically inside viewport
  if (top + popH > vh - margin) {
    top = Math.max(headerHeight + margin, vh - popH - margin);
  }

  const anchorCenterX = selectionRect.left + selectionRect.width / 2;
  const rawLeft = anchorCenterX - popW / 2;
  const left = Math.max(margin, Math.min(vw - popW - margin, rawLeft));

  // Arrow position relative to popup's left edge
  const arrowLeft = Math.max(20, Math.min(popW - 20, anchorCenterX - left));

  return {
    mode: "popover",
    left: Math.round(left),
    top: Math.round(top),
    placement,
    arrowLeft: Math.round(arrowLeft),
  };
}
