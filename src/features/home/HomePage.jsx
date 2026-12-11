import React, { useCallback, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

const MAX_TILT_DEG = 5;

function IconVocabCards({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="7"
        y="3.5"
        width="13"
        height="14.5"
        rx="2.6"
        stroke="currentColor"
        strokeWidth="1.75"
        opacity="0.45"
      />
      <rect
        x="4"
        y="6.5"
        width="13"
        height="14.5"
        rx="2.6"
        fill="var(--vq-paper)"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M7.5 11.8h6M7.5 15.3h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconReadingBook({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 6.2A2.2 2.2 0 0 1 5.7 4h4.8A2.5 2.5 0 0 1 13 6.5v13a2 2 0 0 0-2-2H5.7a2.2 2.2 0 0 1-2.2-2.2V6.2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 6.2A2.2 2.2 0 0 0 18.3 4h-4.8A2.5 2.5 0 0 0 11 6.5v13a2 2 0 0 1 2-2h5.3a2.2 2.2 0 0 0 2.2-2.2V6.2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M6.5 8.5h2.4M15.1 8.5h2.4M15.1 12h2.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function IconListeningWave({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 13.5v-1.2a7.5 7.5 0 0 1 15 0v1.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <rect x="3.5" y="13" width="3.8" height="6.2" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
      <rect x="16.7" y="13" width="3.8" height="6.2" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.2 14.2v3.6M13.8 12.8v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconEssayWrite({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 19.5h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M6.5 15.8 15.8 6.5a2.1 2.1 0 0 1 3 3l-9.3 9.3-3.8.8.8-3.8Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="m14 8.3 3 3" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function IconArrowRight({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 10h11m0 0-4.2-4.2M15.5 10l-4.2 4.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconProgressPath({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="5" cy="5.5" r="2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="5" cy="14.5" r="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5 7.5v5M10 5.5h6M10 10h6M10 14.5h4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

const FEATURES = [
  {
    id: "vocab",
    title: "Bộ từ riêng",
    description: "Ôn từ và cụm từ theo Unit bằng thẻ ghi nhớ, ví dụ và bài kiểm tra.",
    to: "/vocab",
    tag: "Thẻ ghi nhớ · Học · Kiểm tra",
    Icon: IconVocabCards,
  },
  {
    id: "reading",
    title: "Đọc",
    description: "Đọc theo chủ đề và trả lời câu hỏi để kiểm tra mức độ hiểu bài.",
    to: "/reading",
    tag: "Cụm từ ngữ cảnh · Ý chính · Bằng chứng",
    Icon: IconReadingBook,
  },
  {
    id: "listening",
    title: "Nghe",
    description: "Luyện nghe theo Unit và nghe lại những phần còn khó.",
    to: "/listening",
    tag: "Nghe từng câu · Điền từ · Lời thoại",
    Icon: IconListeningWave,
  },
  {
    id: "essay",
    title: "Gõ essay",
    description: "Luyện gõ theo mẫu, nghe từng câu và dùng gợi ý khi cần.",
    to: "/essay",
    tag: "Chữ mờ · Gợi ý phím Tab · Phát âm",
    Icon: IconEssayWrite,
  },
];

function StudyStack3D() {
  const stageRef = useRef(null);
  const rafRef = useRef(0);
  const pendingRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const canUsePointerTilt = useCallback((pointerType) => {
    if (pointerType && pointerType !== "mouse") return false;
    if (typeof window === "undefined" || !window.matchMedia) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const flushTilt = useCallback(() => {
    rafRef.current = 0;
    const el = stageRef.current;
    if (!el) return;
    const { rx, ry, gx, gy } = pendingRef.current;
    el.style.setProperty("--tilt-x", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--glow-x", `${gx.toFixed(1)}%`);
    el.style.setProperty("--glow-y", `${gy.toFixed(1)}%`);
  }, []);

  const handlePointerMove = useCallback(
    (e) => {
      if (!canUsePointerTilt(e.pointerType)) return;
      const el = stageRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const nx = (px - 0.5) * 2;
      const ny = (py - 0.5) * 2;

      pendingRef.current.rx = -ny * MAX_TILT_DEG;
      pendingRef.current.ry = nx * MAX_TILT_DEG;
      pendingRef.current.gx = px * 100;
      pendingRef.current.gy = py * 100;

      el.classList.add("is-tilting");
      if (!rafRef.current) {
        rafRef.current = window.requestAnimationFrame(flushTilt);
      }
    },
    [canUsePointerTilt, flushTilt]
  );

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    pendingRef.current = { rx: 0, ry: 0, gx: 50, gy: 50 };
    const el = stageRef.current;
    if (!el) return;
    el.classList.remove("is-tilting");
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    el.style.setProperty("--glow-x", "50%");
    el.style.setProperty("--glow-y", "50%");
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className="vq-home-stage"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="Minh họa cụm thẻ học Unit 1"
    >
      <div className="vq-deck-3d">
        {/* Back layer: Essay typing preview (Rose Coral) */}
        <div className="vq-study-card vq-study-card--essay" aria-hidden="true">
          <div className="vq-study-card__peek-bottom">
            <span className="vq-study-card__tag vq-study-card__tag--essay">Gõ essay · Unit 1</span>
            <p className="vq-study-card__essay-line">
              <span className="is-typed">I filled out a job </span>
              <span className="vq-study-card__caret" />
              <span className="is-ghost">application</span>
            </p>
          </div>
        </div>

        {/* Middle layer: Reading passage preview (Emerald Teal) */}
        <div className="vq-study-card vq-study-card--reading" aria-hidden="true">
          <div className="vq-study-card__peek-top">
            <span className="vq-study-card__tag vq-study-card__tag--reading">Đọc · Unit 1</span>
            <span className="vq-study-card__reading-snippet">
              submit a <mark>job application</mark> before graduation…
            </span>
          </div>
        </div>

        {/* Front layer: Real Summit 2 Unit 1 vocabulary card (Learning Indigo) */}
        <div className="vq-study-card vq-study-card--vocab">
          <div className="vq-study-card__shine" aria-hidden="true" />

          <div className="vq-study-card__head">
            <span className="vq-study-card__unit">Unit 1 · Dreams and Goals</span>
            <span className="vq-badge vq-badge--accent">cụm danh từ</span>
          </div>

          <div className="vq-study-card__body">
            <p className="vq-study-card__term">job application</p>
            <p className="vq-study-card__meaning">đơn xin việc</p>
          </div>

          <div className="vq-study-card__foot">
            <p className="vq-study-card__example">
              “I filled out a <strong>job application</strong> at a local bank.”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const handleExploreClick = useCallback((e) => {
    const target = document.getElementById("tinh-nang");
    if (!target) return;
    e.preventDefault();
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, []);

  return (
    <div className="vq-home vq-view-enter">
      {/* Section 1: Creative Hero with 3D Spatial Study Stack */}
      <section className="vq-home-hero" aria-labelledby="home-hero-title">
        <div className="vq-home-hero__copy">
          <span className="vq-home-pill">
            <span className="vq-home-pill__dot" aria-hidden="true" />
            <span>Summit 2 – ENT503 · Unit 1–10</span>
          </span>

          <h1 id="home-hero-title" className="vq-home-hero__title">
            Học tiếng Anh theo{" "}
            <span className="vq-home-hero__accent">10 chủ đề Summit 2</span>
          </h1>

          <p className="vq-home-hero__lead">
            Học cụm từ trong ngữ cảnh, luyện đọc và nghe theo từng Unit, rồi dùng những gì đã học để viết tiếng Anh.
          </p>

          <div className="vq-home-hero__actions">
            <Link to="/vocab" className="vq-btn vq-btn--primary vq-home-hero__cta">
              <span>Bắt đầu học từ vựng</span>
              <IconArrowRight size={17} />
            </Link>
            <a
              href="#tinh-nang"
              className="vq-btn vq-home-hero__explore"
              onClick={handleExploreClick}
            >
              Khám phá tính năng
            </a>
          </div>
        </div>

        <div className="vq-home-hero__visual">
          <StudyStack3D />
        </div>
      </section>

      {/* Section 2: Creative 4-Color Bento Feature Directory */}
      <section id="tinh-nang" className="vq-home-features" aria-labelledby="home-features-title">
        <div className="vq-home-features__head">
          <span className="vq-kicker">4 kỹ năng liên kết theo từng Unit</span>
          <h2 id="home-features-title" className="vq-home-features__title">
            Bạn muốn luyện gì hôm nay?
          </h2>
        </div>

        <div className="vq-home-grid">
          {FEATURES.map(({ id, title, description, to, tag, Icon }) => (
            <Link key={id} to={to} data-skill={id} className="vq-feature-card">
              <div className="vq-feature-card__glow" aria-hidden="true" />

              <div className="vq-feature-card__top">
                <span className="vq-feature-card__icon" aria-hidden="true">
                  <Icon size={23} />
                </span>
                <span className="vq-feature-card__arrow" aria-hidden="true">
                  <IconArrowRight size={17} />
                </span>
              </div>

              <div className="vq-feature-card__body">
                <h3 className="vq-feature-card__title">{title}</h3>
                <p className="vq-feature-card__desc">{description}</p>
              </div>

              <div className="vq-feature-card__meta">
                <span className="vq-feature-card__tag">{tag}</span>
              </div>
            </Link>
          ))}
        </div>

        <div className="vq-home-progress-bar">
          <Link to="/progress" className="vq-home-progress-link">
            <span className="vq-home-progress-link__icon" aria-hidden="true">
              <IconProgressPath size={18} />
            </span>
            <span className="vq-home-progress-link__label">Xem tiến độ học tập</span>
            <IconArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
