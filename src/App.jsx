import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext.jsx";
import { AudioProvider, useAudio } from "./context/AudioContext.jsx";
import { STORAGE_KEYS, readRaw } from "./lib/storage.js";
import { Layout } from "./components/Layout.jsx";
import { EssayStudioPage } from "./features/essay/EssayStudioPage.jsx";
import { DeckDetailPage } from "./features/vocab/DeckDetailPage.jsx";
import { StudySessionPage } from "./features/study/StudySessionPage.jsx";

// Lazy-load multiplayer, reading & listening bundles so initial load stays fast
const MultiplayerPage = lazy(() => import("./features/multiplayer/MultiplayerPage.jsx"));
const ReadingPage = lazy(() => import("./features/reading/ReadingPage.jsx"));
const ListeningPage = lazy(() => import("./features/listening/ListeningPage.jsx"));

function SmartHomeRedirect() {
  const hash = String(window.location.hash || "").replace(/^#/, "").toLowerCase();
  if (hash === "essay" || hash.startsWith("essay")) return <Navigate to="/essay" replace />;
  if (hash === "vocab" || hash.startsWith("vocab")) return <Navigate to="/vocab" replace />;
  if (hash === "reading" || hash.startsWith("reading")) return <Navigate to="/reading" replace />;
  if (hash === "listening" || hash.startsWith("listening")) return <Navigate to="/listening" replace />;
  const saved = readRaw(STORAGE_KEYS.STUDIO_TAB);
  if (saved === "essay") return <Navigate to="/essay" replace />;
  if (saved === "reading") return <Navigate to="/reading" replace />;
  if (saved === "listening") return <Navigate to="/listening" replace />;
  return <Navigate to="/vocab" replace />;
}

function ProvidersBridge({ children }) {
  const { reloadPrefsFromStorage } = useAudio();
  return <AppProvider onReloadAudio={reloadPrefsFromStorage}>{children}</AppProvider>;
}

function AppWithToastBridge() {
  return (
    <AudioProvider>
      <ProvidersBridge>
        <AppRoutes />
      </ProvidersBridge>
    </AudioProvider>
  );
}

function RouteFallback({ label = "Đang tải nội dung…" }) {
  return (
    <div className="vq-study-shell" style={{ paddingBlock: 24 }}>
      <div className="vq-scope-card">
        <span>{label}</span>
      </div>
    </div>
  );
}

function AppRoutes() {
  useApp();
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<SmartHomeRedirect />} />
        <Route path="/essay" element={<EssayStudioPage />} />
        <Route path="/vocab" element={<DeckDetailPage />} />
        <Route path="/vocab/:deckId" element={<DeckDetailPage />} />
        <Route path="/vocab/:deckId/study/:mode" element={<StudySessionPage />} />
        <Route
          path="/reading"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải kho bài đọc…" />}>
              <ReadingPage />
            </Suspense>
          }
        />
        <Route
          path="/reading/:unitId"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải kho bài đọc…" />}>
              <ReadingPage />
            </Suspense>
          }
        />
        <Route
          path="/reading/:unitId/:exerciseId"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải bài đọc…" />}>
              <ReadingPage />
            </Suspense>
          }
        />
        <Route
          path="/listening"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải kho bài nghe…" />}>
              <ListeningPage />
            </Suspense>
          }
        />
        <Route
          path="/listening/:unitId"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải kho bài nghe…" />}>
              <ListeningPage />
            </Suspense>
          }
        />
        <Route
          path="/listening/:unitId/:exerciseId"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải bài nghe…" />}>
              <ListeningPage />
            </Suspense>
          }
        />
        <Route
          path="/vocab/:deckId/room/:gameType"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải phòng chơi nhiều người…" />}>
              <MultiplayerPage />
            </Suspense>
          }
        />
        <Route
          path="/vocab/:deckId/room/:gameType/:roomCode"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải phòng chơi nhiều người…" />}>
              <MultiplayerPage />
            </Suspense>
          }
        />
        <Route
          path="/room/join"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải phòng chơi nhiều người…" />}>
              <MultiplayerPage joinOnlyMode />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/vocab" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return <AppWithToastBridge />;
}
