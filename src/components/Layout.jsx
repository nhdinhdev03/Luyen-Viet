import React, { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { useAudio } from "../context/AudioContext.jsx";
import {
  HighlightTranslateProvider,
  useHighlightTranslate,
} from "../context/HighlightTranslateContext.jsx";
import { STORAGE_KEYS, writeRaw } from "../lib/storage.js";
import { IconSpeaker, IconSync, IconTheme } from "./Icons.jsx";
import { AudioPopover } from "./AudioPopover.jsx";
import { SyncModal } from "../features/backup/SyncModal.jsx";

function LayoutShell() {
  const location = useLocation();
  const {
    theme,
    toggleTheme,
    audioModalOpen,
    setAudioModalOpen,
    syncModalOpen,
    setSyncModalOpen,
    toastMsg,
  } = useApp();
  const { badgeLabel, stopSpeech } = useAudio();
  const { mainContainerRef } = useHighlightTranslate();

  const isEssayRoute = location.pathname.startsWith("/essay");
  const isVocabRoute =
    location.pathname.startsWith("/vocab") || location.pathname.startsWith("/room");
  const isReadingRoute = location.pathname.startsWith("/reading");
  const isListeningRoute = location.pathname.startsWith("/listening");
  const isProgressRoute = location.pathname.startsWith("/progress");

  const activeSkill = isEssayRoute
    ? "essay"
    : isVocabRoute
      ? "vocab"
      : isReadingRoute
        ? "reading"
        : isListeningRoute
          ? "listening"
          : isProgressRoute
            ? "progress"
            : "home";

  // Persist last active top section and stop speech on route change
  useEffect(() => {
    stopSpeech();
    if (isEssayRoute) writeRaw(STORAGE_KEYS.STUDIO_TAB, "essay");
    else if (isVocabRoute) writeRaw(STORAGE_KEYS.STUDIO_TAB, "vocab");
    else if (isReadingRoute) writeRaw(STORAGE_KEYS.STUDIO_TAB, "reading");
    else if (isListeningRoute) writeRaw(STORAGE_KEYS.STUDIO_TAB, "listening");
    else if (isProgressRoute) writeRaw(STORAGE_KEYS.STUDIO_TAB, "progress");
  }, [
    location.pathname,
    isEssayRoute,
    isVocabRoute,
    isReadingRoute,
    isListeningRoute,
    isProgressRoute,
    stopSpeech,
  ]);

  return (
    <div className="vq-app" data-route-skill={activeSkill}>
      <div className="vq-aurora" aria-hidden="true" />

      <a className="skip-link" href="#main-content">
        Chuyển đến nội dung chính
      </a>

      <header className="vq-header">
        <div className="vq-shell vq-header__inner">
          <Link className="vq-brand" to="/" aria-label="Trang chủ Vocaquill">
            <span className="vq-brand__mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <path
                  d="M3.8 4.2 10 16.2l6.2-12"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="5.2" r="1.6" fill="currentColor" opacity="0.9" />
              </svg>
            </span>
            <span className="vq-brand__text">Vocaquill</span>
          </Link>

          <nav className="vq-nav" aria-label="Các mục học chính">
            <NavLink
              to="/essay"
              data-skill="essay"
              className={({ isActive }) => `vq-nav__link ${isActive ? "is-active" : ""}`}
            >
              Gõ essay
            </NavLink>
            <NavLink
              to="/vocab"
              data-skill="vocab"
              className={`vq-nav__link ${isVocabRoute ? "is-active" : ""}`}
            >
              Bộ từ riêng
            </NavLink>
            <NavLink
              to="/reading"
              data-skill="reading"
              className={`vq-nav__link ${isReadingRoute ? "is-active" : ""}`}
            >
              Đọc
            </NavLink>
            <NavLink
              to="/listening"
              data-skill="listening"
              className={`vq-nav__link ${isListeningRoute ? "is-active" : ""}`}
            >
              Nghe
            </NavLink>
            <NavLink
              to="/progress"
              data-skill="progress"
              className={`vq-nav__link ${isProgressRoute ? "is-active" : ""}`}
            >
              Tiến độ
            </NavLink>
          </nav>

          <div className="vq-header-actions">
            <button
              type="button"
              className="vq-btn vq-header-pill"
              aria-label="Cài đặt giọng đọc và tốc độ"
              aria-haspopup="dialog"
              aria-expanded={audioModalOpen}
              onClick={() => setAudioModalOpen(true)}
            >
              <IconSpeaker size={17} />
              <span>{badgeLabel.full}</span>
            </button>

            <button
              type="button"
              className="vq-btn vq-header-pill"
              aria-label="Đồng bộ và sao lưu dữ liệu"
              aria-haspopup="dialog"
              aria-expanded={syncModalOpen}
              onClick={() => setSyncModalOpen(true)}
            >
              <IconSync size={17} />
              <span className="vq-hide-xs">Đồng bộ</span>
            </button>

            <button
              type="button"
              className="vq-btn vq-btn--icon vq-theme-btn"
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={theme === "dark" ? "Chuyển nền sáng" : "Chuyển nền tối"}
              onClick={toggleTheme}
            >
              <IconTheme dark={theme === "dark"} size={18} />
            </button>
          </div>
        </div>
      </header>

      <main ref={mainContainerRef} id="main-content" className="vq-main">
        <div className="vq-shell">
          <Outlet />
        </div>
      </main>

      <footer className="vq-footer">
        <div className="vq-shell vq-footer__inner">
          <div className="vq-footer__brand">
            <span className="vq-footer__dot" aria-hidden="true" />
            <span>
              <strong>Vocaquill</strong> — Studio học tiếng Anh Summit 2 – ENT503 theo 10 chủ đề.
            </span>
          </div>
          <div className="vq-footer__links">
            <a href="/privacy.html">Quyền riêng tư</a>
            <a href="/terms.html">Điều khoản</a>
          </div>
        </div>
      </footer>

      <AudioPopover open={audioModalOpen} onClose={() => setAudioModalOpen(false)} />
      <SyncModal open={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

      {toastMsg ? (
        <div className="vq-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}

export function Layout() {
  return (
    <HighlightTranslateProvider>
      <LayoutShell />
    </HighlightTranslateProvider>
  );
}
