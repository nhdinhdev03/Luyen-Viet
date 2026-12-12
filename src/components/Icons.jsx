import React from "react";

export function IconSpeaker({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M9 4.5 5.7 7H3.5v6h2.2L9 15.5v-11Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 7.3a4 4 0 0 1 0 5.4M14.7 5a7.4 7.4 0 0 1 0 10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconSync({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M16.2 7.2A6.5 6.5 0 0 0 5.1 5.1L3.8 6.4M3.8 6.4V3.8m0 2.6h2.6M3.8 12.8a6.5 6.5 0 0 0 11.1 2.1l1.3-1.3m0 0v2.6m0-2.6h-2.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconTheme({ dark, size = 18 }) {
  if (dark) {
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="3.6" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M16.2 12.1A6.8 6.8 0 0 1 7.9 3.8a6.9 6.9 0 1 0 8.3 8.3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconSearch({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="8.8" cy="8.8" r="5.6" stroke="currentColor" strokeWidth="1.7" />
      <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function IconCheck({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="m4.5 10.4 3.6 3.6 7.4-7.6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconCross({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="m5.5 5.5 9 9m0-9-9 9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconFlip({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4 7.5h11.5l-2.8-2.8M16 12.5H4.5l2.8 2.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconShuffle({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3 6h2.7a3 3 0 0 1 2.4 1.2l3.8 5.6A3 3 0 0 0 14.3 14H17m0 0-2-2m2 2-2 2M3 14h2.7a3 3 0 0 0 2.4-1.2l.8-1.2M17 6h-2.7a3 3 0 0 0-2.4 1.2l-.8 1.2M17 6l-2-2m2 2-2 2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconPlay({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M6 4.5 15.5 10 6 15.5v-11Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconStop({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  );
}

export function IconLock({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="4.5" y="9" width="11" height="7.5" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 9V6.8a3 3 0 1 1 6 0V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function IconBook({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.5 5.2A1.7 1.7 0 0 1 5.2 3.5h4.3a2 2 0 0 1 2 2v11a1.5 1.5 0 0 0-1.5-1.5H5.2a1.7 1.7 0 0 1-1.7-1.7V5.2Zm13 0a1.7 1.7 0 0 0-1.7-1.7h-3.3v13a1.5 1.5 0 0 1 1.5-1.5h1.8a1.7 1.7 0 0 0 1.7-1.7V5.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconChevron({ open = false, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      style={{
        transform: open ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform var(--t-btn)",
      }}
    >
      <path
        d="m5.5 7.75 4.5 4.5 4.5-4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconCopy({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="9.5" height="9.5" rx="2" stroke="currentColor" strokeWidth="1.65" />
      <path
        d="M13 7V5.2A1.7 1.7 0 0 0 11.3 3.5H5.2A1.7 1.7 0 0 0 3.5 5.2v6.1A1.7 1.7 0 0 0 5.2 13H7"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconBookmark({ filled = false, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5.5 3.5h9a1.2 1.2 0 0 1 1.2 1.2v12l-5.7-3.4-5.7 3.4v-12a1.2 1.2 0 0 1 1.2-1.2Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconHighlighter({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="m11.4 3.6 5 5-6.6 6.6-4.2 1.1 1.1-4.2 4.7-8.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M3.5 17h13" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function IconSliders({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <circle cx="7.5" cy="5.5" r="2" fill="var(--vq-paper)" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="13" cy="10" r="2" fill="var(--vq-paper)" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="8.5" cy="14.5" r="2" fill="var(--vq-paper)" stroke="currentColor" strokeWidth="1.65" />
    </svg>
  );
}

export function IconRefresh({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M15.8 10a5.8 5.8 0 1 1-1.6-4l1.6 1.5M15.8 4.2v3.3h-3.3"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconMode({ mode, size = 24 }) {
  switch (mode) {
    case "flashcards":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect
            x="9"
            y="5.5"
            width="16.5"
            height="18.5"
            rx="2.8"
            stroke="currentColor"
            strokeWidth="2"
            opacity="0.45"
          />
          <rect
            x="6"
            y="8.5"
            width="16.5"
            height="18.5"
            rx="2.8"
            fill="var(--vq-paper)"
            stroke="currentColor"
            strokeWidth="2.1"
          />
          <path d="M10 15h8.5M10 19.5h5.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case "learn":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M16 5.5a10.5 10.5 0 1 1-8.8 4.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="3.5 3.2"
          />
          <path d="M16 5.5A10.5 10.5 0 0 1 26.5 16" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <path
            d="M12.2 16.3l2.6 2.6 5.4-5.6"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "test":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="7" y="5" width="18" height="22" rx="3" stroke="currentColor" strokeWidth="2.1" />
          <path d="M11 11.5h10M11 16h10M11 20.5h6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="21" cy="20.5" r="1.6" fill="currentColor" />
        </svg>
      );
    case "live":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="9" cy="10" r="3" fill="currentColor" />
          <circle cx="23" cy="10" r="3" fill="currentColor" />
          <circle cx="16" cy="22" r="3.2" fill="currentColor" />
          <path
            d="M11.6 11.8 14.5 19M20.4 11.8 17.5 19M12.2 10h7.6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case "blast":
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M25.8 6.2c-3.9-.4-7.9 1.1-10.7 3.9l-3.6 3.6-3.7.8 2.5 2.5-.9 3.6 3.6-.9 2.5 2.5.8-3.7 3.6-3.6c2.8-2.8 4.3-6.8 3.9-10.7z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="19.5" cy="12.5" r="1.8" fill="currentColor" />
          <path d="M6.2 25.8l3.5-3.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case "match":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="5" y="6" width="9.5" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="2.1" />
          <rect x="17.5" y="6" width="9.5" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="2.1" />
          <rect x="5" y="17.5" width="9.5" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="2.1" />
          <rect x="17.5" y="17.5" width="9.5" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="2.1" />
        </svg>
      );
  }
}
