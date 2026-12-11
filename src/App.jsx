import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext.jsx";
import { AudioProvider, useAudio } from "./context/AudioContext.jsx";
import { Layout } from "./components/Layout.jsx";
import { HomePage } from "./features/home/HomePage.jsx";
import { EssayStudioPage } from "./features/essay/EssayStudioPage.jsx";
import { DeckDetailPage } from "./features/vocab/DeckDetailPage.jsx";
import { StudySessionPage } from "./features/study/StudySessionPage.jsx";

// Lazy-load multiplayer, reading, listening & progress bundles so initial load stays fast
const MultiplayerPage = lazy(() => import("./features/multiplayer/MultiplayerPage.jsx"));
const ReadingPage = lazy(() => import("./features/reading/ReadingPage.jsx"));
const ListeningPage = lazy(() => import("./features/listening/ListeningPage.jsx"));
const ProgressPage = lazy(() => import("./features/progress/ProgressPage.jsx"));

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
        <Route path="/" element={<HomePage />} />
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
          path="/progress"
          element={
            <Suspense fallback={<RouteFallback label="Đang tải trang tiến độ…" />}>
              <ProgressPage />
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
