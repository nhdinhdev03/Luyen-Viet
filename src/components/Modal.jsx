import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * Accessible Dialog Modal rendered via Portal to document.body:
 * - Never clipped or trapped by ancestor transform/overflow/stacking contexts
 * - Locks background page scroll while open
 * - Closes on Escape or backdrop click
 * - Restores focus strictly to the element that opened the dialog
 */
export function Modal({ open, onClose, title, size = "md", footer, children, initialFocusRef }) {
  const openerRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const target =
      initialFocusRef?.current ||
      dialogRef.current?.querySelector("button, input, textarea, select");
    target?.focus?.({ preventScroll: true });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown, true);
      const opener = openerRef.current;
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        requestAnimationFrame(() => opener.focus({ preventScroll: true }));
      }
    };
  }, [open, onClose, initialFocusRef]);

  if (!open) return null;

  return createPortal(
    <div
      className="vq-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`vq-modal ${size === "sm" ? "vq-modal--sm" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="vq-modal__head">
          <h2>{title}</h2>
          <button type="button" className="vq-btn vq-btn--sm" onClick={onClose}>
            Đóng
          </button>
        </div>
        <div className="vq-modal__body">{children}</div>
        {footer ? <div className="vq-modal__foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}
