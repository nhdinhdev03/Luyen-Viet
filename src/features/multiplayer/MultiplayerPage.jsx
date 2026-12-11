import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_DECK_ID, ENT503_DECK_TITLE } from "../../data/summit-ent503.js";
import { useApp } from "../../context/AppContext.jsx";
import { getModeMeta, isMultiplayerMode } from "../../lib/modes.js";
import { getSummitItemsByScope } from "../../lib/search.js";
import {
  createRoom,
  fetchRoomSnapshot,
  formatSeconds,
  getOrCreatePlayerId,
  getRoomEventsUrl,
  getSavedPlayerName,
  joinRoom,
  loadActiveRoomSession,
  postRoomAction,
  saveActiveRoomSession,
  savePlayerName,
  setPlayerId,
} from "../../lib/multiplayer-api.js";
import { LiveArena } from "./LiveArena.jsx";
import { BlastArena } from "./BlastArena.jsx";
import { MatchArena } from "./MatchArena.jsx";

export default function MultiplayerPage({ joinOnlyMode = false }) {
  const { deckId: rawDeckId, gameType: rawGameType, roomCode: urlRoomCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { ent503Units, personalDecks, showToast } = useApp();

  const deckId = decodeURIComponent(rawDeckId || ENT503_DECK_ID);
  const gameType = isMultiplayerMode(rawGameType) ? rawGameType : "live";
  const unitId = searchParams.get("unit") || "ALL";
  const sectionId = searchParams.get("section") || "ALL";

  const isSummit = deckId === ENT503_DECK_ID;
  const personalDeck = useMemo(
    () => (isSummit ? null : personalDecks.find((d) => d.id === deckId) || null),
    [isSummit, personalDecks, deckId]
  );

  const scopeItems = useMemo(() => {
    if (isSummit) return getSummitItemsByScope(ent503Units, unitId, sectionId);
    return personalDeck ? personalDeck.items : [];
  }, [isSummit, ent503Units, unitId, sectionId, personalDeck]);

  const scopeTitle = useMemo(() => {
    if (!isSummit) return personalDeck?.title || "Bộ từ cá nhân";
    if (unitId === "ALL") return `${ENT503_DECK_TITLE} · 10 Unit`;
    const u = ent503Units.find((x) => x.id === unitId);
    if (!u) return ENT503_DECK_TITLE;
    if (sectionId === "ALL") return `Unit ${u.number} – ${u.title}`;
    const s = u.sections.find((x) => x.id === sectionId);
    return `Unit ${u.number} – ${u.title} · ${s ? s.name : ""}`;
  }, [isSummit, personalDeck, ent503Units, unitId, sectionId]);

  const [myPlayerId, setMyPlayerId] = useState(() => getOrCreatePlayerId());
  const [hostName, setHostName] = useState(() => getSavedPlayerName() || "Sinh viên FPT");
  const [joinName, setJoinName] = useState(() => getSavedPlayerName() || "Sinh viên FPT");
  const [joinCode, setJoinCode] = useState(() => urlRoomCode || "");
  const [teamMode, setTeamMode] = useState("versus");
  const [durationSec, setDurationSec] = useState(60);
  const [joinError, setJoinError] = useState("");
  const [busy, setBusy] = useState(false);

  const [room, setRoom] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const autoJoinedCodeRef = useRef("");

  const applySnapshot = useCallback(
    (snap) => {
      if (!snap) return;
      setRoom(snap);
      if (typeof snap.serverNow === "number") {
        setClockOffsetMs(snap.serverNow - Date.now());
      }
      saveActiveRoomSession(snap.code, snap.gameType, deckId);
    },
    [deckId]
  );

  // StrictMode-safe SSE EventSource lifecycle strictly bound to (room.code, myPlayerId)
  const activeCode = room?.code || "";
  useEffect(() => {
    if (!activeCode || !myPlayerId) return undefined;
    let cancelled = false;

    const es = new EventSource(getRoomEventsUrl(activeCode, myPlayerId));
    es.addEventListener("snapshot", (ev) => {
      if (cancelled) return;
      try {
        applySnapshot(JSON.parse(ev.data));
      } catch {}
    });

    const pollId = setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetchRoomSnapshot(activeCode, myPlayerId);
        if (!cancelled && res.ok && res.data?.room) {
          applySnapshot(res.data.room);
        }
      } catch {}
    }, 3000);

    return () => {
      cancelled = true;
      es.close();
      clearInterval(pollId);
    };
  }, [activeCode, myPlayerId, applySnapshot]);

  // Auto-reconnect if URL carries :roomCode or sessionStorage has an active room on reload
  useEffect(() => {
    if (room) return;
    const saved = loadActiveRoomSession();
    const targetCode = urlRoomCode || (!joinOnlyMode && saved?.gameType === gameType ? saved?.code : "");
    if (!targetCode || autoJoinedCodeRef.current === targetCode) return;
    autoJoinedCodeRef.current = targetCode;

    joinRoom({
      code: targetCode,
      playerId: myPlayerId,
      playerName: getSavedPlayerName() || "Người chơi",
    })
      .then(({ ok, data }) => {
        if (ok && data?.room) {
          if (data.playerId && data.playerId !== myPlayerId) {
            setMyPlayerId(data.playerId);
            setPlayerId(data.playerId);
          }
          applySnapshot(data.room);
        } else if (urlRoomCode) {
          setJoinError(data?.message || `Mã phòng "${urlRoomCode}" không tồn tại hoặc đã đóng.`);
          saveActiveRoomSession(null, null, null);
        } else {
          saveActiveRoomSession(null, null, null);
        }
      })
      .catch(() => {});
  }, [room, urlRoomCode, joinOnlyMode, gameType, myPlayerId, applySnapshot]);

  const handleCreateRoom = async () => {
    if (busy) return;
    const cleanName = hostName.trim() || "Chủ phòng";
    savePlayerName(cleanName);
    setBusy(true);
    try {
      const { ok, data } = await createRoom({
        gameType,
        playerId: myPlayerId,
        playerName: cleanName,
        scopeTitle,
        items: scopeItems,
        settings: {
          teamMode,
          durationSec,
          pairCount: Math.min(6, scopeItems.length),
          targetScore: Math.min(6, Math.max(3, scopeItems.length)),
        },
      });
      if (!ok || !data?.room) {
        showToast(data?.message || "Không thể tạo phòng chơi.");
        return;
      }
      setJoinError("");
      applySnapshot(data.room);
      navigate(
        `/vocab/${encodeURIComponent(deckId)}/room/${data.room.gameType}/${data.room.code}`,
        { replace: true }
      );
    } catch {
      showToast("Không kết nối được máy chủ phòng chơi (/api/rooms).");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e?.preventDefault();
    if (busy) return;
    const code = joinCode.replace(/\s+/g, "").toUpperCase();
    const cleanName = joinName.trim() || "Người chơi";
    if (!code) {
      setJoinError("Vui lòng nhập mã phòng 6 chữ số.");
      return;
    }
    savePlayerName(cleanName);
    setBusy(true);
    try {
      const { ok, data } = await joinRoom({
        code,
        playerId: myPlayerId,
        playerName: cleanName,
      });
      if (!ok || !data?.room) {
        setJoinError(data?.message || "Mã phòng không tồn tại hoặc đã kết thúc.");
        return;
      }
      if (data.playerId && data.playerId !== myPlayerId) {
        setMyPlayerId(data.playerId);
        setPlayerId(data.playerId);
      }
      setJoinError("");
      applySnapshot(data.room);
      showToast(
        data.reconnected
          ? `Đã kết nối lại phòng ${data.room.code}!`
          : `Đã vào phòng ${data.room.code}!`
      );
      navigate(
        `/vocab/${encodeURIComponent(deckId)}/room/${data.room.gameType}/${data.room.code}`,
        { replace: true }
      );
    } catch {
      setJoinError("Không thể kết nối tới máy chủ phòng chơi.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendAction = useCallback(
    async (payload) => {
      if (!room) return null;
      try {
        const { ok, data } = await postRoomAction(room.code, {
          playerId: myPlayerId,
          ...payload,
        });
        if (data?.room) applySnapshot(data.room);
        else if (!ok && data?.message) showToast(data.message);
        return data;
      } catch {
        showToast("Mất kết nối tạm thời tới máy chủ — đang tự động thử lại…");
        return null;
      }
    },
    [room, myPlayerId, applySnapshot, showToast]
  );

  const handleRefreshSnapshot = useCallback(async () => {
    if (!room) return;
    try {
      const res = await fetchRoomSnapshot(room.code, myPlayerId);
      if (res.ok && res.data?.room) applySnapshot(res.data.room);
    } catch {}
  }, [room, myPlayerId, applySnapshot]);

  const handleLeaveRoom = () => {
    saveActiveRoomSession(null, null, null);
    autoJoinedCodeRef.current = "";
    setRoom(null);
    if (urlRoomCode) {
      navigate(joinOnlyMode ? "/vocab" : `/vocab/${encodeURIComponent(deckId)}/room/${gameType}`, {
        replace: true,
      });
    }
  };

  const activeMeta = getModeMeta(room?.gameType || gameType) || getModeMeta("live");
  const isHost = Boolean(room && room.hostId === myPlayerId);
  const backUrl = joinOnlyMode || isSummit ? "/vocab" : `/vocab/${encodeURIComponent(deckId)}`;

  return (
    <div className="vq-mp-shell vq-view-enter">
      <div className="vq-study-topbar">
        <div className="vq-study-topbar__left">
          {room ? (
            <button type="button" className="vq-btn vq-btn--sm" onClick={handleLeaveRoom}>
              ← Rời phòng
            </button>
          ) : (
            <Link to={backUrl} className="vq-btn vq-btn--sm">
              ← Quay lại
            </Link>
          )}
          <strong>
            {room ? `${activeMeta.name} · Phòng ${room.code}` : joinOnlyMode ? "Tham gia phòng chơi" : activeMeta.name}
          </strong>
          <span className="vq-study-topbar__scope">
            {room ? `${room.scopeTitle} (${room.itemCount} mục)` : `${scopeTitle} (${scopeItems.length} mục)`}
          </span>
        </div>
        {room ? (
          <span className="vq-badge vq-badge--accent">{room.players.length} người chơi</span>
        ) : null}
      </div>

      {/* Entry Screen (Create or Join) */}
      {!room ? (
        <div className={joinOnlyMode ? "" : "vq-mp-entry-grid"}>
          {!joinOnlyMode ? (
            <section className="vq-mp-card">
              <div>
                <span className="vq-kicker">Chủ phòng · Tạo phòng mới</span>
                <h2>Mở phòng {activeMeta.name}</h2>
                <p style={{ color: "var(--vq-muted)", fontSize: 14, marginTop: 4 }}>
                  {activeMeta.shortDesc}
                </p>
              </div>

              <div className="vq-alert">
                Phạm vi: <strong>{scopeTitle}</strong> · <strong>{scopeItems.length} mục từ</strong>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                <span>Tên hiển thị của bạn</span>
                <input
                  type="text"
                  className="vq-input"
                  maxLength={28}
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                />
              </label>

              {gameType !== "blast" ? (
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                  <span>Cách chia đội</span>
                  <select
                    className="vq-select"
                    value={teamMode}
                    onChange={(e) => setTeamMode(e.target.value)}
                  >
                    <option value="versus">Chia nhiều đội thi đấu với nhau</option>
                    <option value="coop">Cùng 1 đội phối hợp</option>
                  </select>
                </label>
              ) : (
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                  <span>Thời lượng ván Blast</span>
                  <select
                    className="vq-select"
                    value={String(durationSec)}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                  >
                    <option value="45">45 giây</option>
                    <option value="60">60 giây</option>
                    <option value="90">90 giây</option>
                  </select>
                </label>
              )}

              <button
                type="button"
                className="vq-btn vq-btn--primary"
                disabled={busy || scopeItems.length < 2}
                onClick={handleCreateRoom}
              >
                {busy ? "Đang tạo phòng…" : "Tạo phòng & lấy mã tham gia"}
              </button>
              {scopeItems.length < 2 ? (
                <div className="vq-alert vq-alert--warn">
                  Cần ít nhất 2 mục từ trong phạm vi đang chọn để mở phòng chơi.
                </div>
              ) : null}
            </section>
          ) : null}

          <form className="vq-mp-card" onSubmit={handleJoinRoom}>
            <div>
              <span className="vq-kicker">Người chơi · Tham gia bằng mã</span>
              <h2>Vào phòng có sẵn</h2>
              <p style={{ color: "var(--vq-muted)", fontSize: 14, marginTop: 4 }}>
                Nhập mã 6 chữ số từ chủ phòng trên thiết bị hoặc tab khác để vào cùng phòng chơi.
              </p>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              <span>Tên hiển thị của bạn</span>
              <input
                type="text"
                className="vq-input"
                maxLength={28}
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              <span>Mã phòng (6 chữ số)</span>
              <input
                type="text"
                className="vq-input"
                inputMode="numeric"
                maxLength={10}
                autoComplete="off"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value);
                  setJoinError("");
                }}
                placeholder="Ví dụ: 482915"
              />
            </label>

            {joinError ? (
              <div className="vq-alert vq-alert--err" role="alert">
                {joinError}
              </div>
            ) : null}

            <button type="submit" className="vq-btn vq-btn--primary" disabled={busy}>
              {busy ? "Đang tham gia…" : "Tham gia phòng ngay"}
            </button>
          </form>
        </div>
      ) : room.status === "lobby" ? (
        /* Waiting Lobby */
        <div className="vq-stack">
          <div className="vq-room-banner">
            <div>
              <span className="vq-kicker">Mã tham gia phòng</span>
              <div className="vq-room-banner__code">{room.code}</div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="vq-btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(room.code);
                    showToast(`Đã sao chép mã phòng ${room.code}`);
                  } catch {
                    showToast(`Mã phòng: ${room.code}`);
                  }
                }}
              >
                Sao chép mã {room.code}
              </button>
              {isHost ? (
                <button
                  type="button"
                  className="vq-btn vq-btn--primary"
                  onClick={() => handleSendAction({ type: "start" })}
                >
                  Bắt đầu ván chơi →
                </button>
              ) : (
                <span className="vq-badge vq-badge--accent">Đang chờ chủ phòng bắt đầu…</span>
              )}
            </div>
          </div>

          {isHost ? (
            <div className="vq-scope-card">
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <strong>Tùy chỉnh ván chơi (Chủ phòng)</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {room.gameType !== "blast" ? (
                    <>
                      <button
                        type="button"
                        className={`vq-btn vq-btn--sm ${room.settings.teamMode === "versus" ? "is-active" : ""}`}
                        onClick={() => handleSendAction({ type: "configure", teamMode: "versus" })}
                      >
                        Chia nhiều đội thi đấu
                      </button>
                      <button
                        type="button"
                        className={`vq-btn vq-btn--sm ${room.settings.teamMode === "coop" ? "is-active" : ""}`}
                        onClick={() => handleSendAction({ type: "configure", teamMode: "coop" })}
                      >
                        Cùng 1 đội phối hợp
                      </button>
                      <button
                        type="button"
                        className="vq-btn vq-btn--sm"
                        onClick={() => handleSendAction({ type: "configure", shuffleTeams: true })}
                      >
                        Xáo trộn đội
                      </button>
                    </>
                  ) : (
                    [45, 60, 90].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={`vq-btn vq-btn--sm ${room.settings.durationSec === sec ? "is-active" : ""}`}
                        onClick={() => handleSendAction({ type: "configure", durationSec: sec })}
                      >
                        {sec} giây
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <div className="vq-teams-grid">
            {room.teams.map((team) => {
              const pMap = new Map(room.players.map((p) => [p.id, p]));
              const members = team.memberIds.map((id) => pMap.get(id)).filter(Boolean);
              return (
                <div key={team.id} className="vq-team-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>
                      {team.badge} {team.name}
                    </strong>
                    <span style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
                      {members.length} thành viên
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {members.length ? (
                      members.map((m) => (
                        <span key={m.id} className="vq-player-chip">
                          <i className={`vq-dot ${m.connected ? "" : "is-off"}`} />
                          <span>
                            {m.name}
                            {m.id === myPlayerId ? " (Bạn)" : ""}
                            {m.isHost ? " ★" : ""}
                          </span>
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 13, color: "var(--vq-muted)" }}>
                        Chưa có thành viên
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : room.status === "finished" ? (
        /* Finished Results Screen */
        <div className="vq-stack">
          <div className="vq-room-banner">
            <div>
              <span className="vq-kicker">Kết quả chung cuộc · {activeMeta.name}</span>
              <h2 style={{ marginTop: 4 }}>
                {room.gameType === "blast"
                  ? `Người dẫn đầu: ${room.playerLeaderboard?.[0]?.name || "Hoàn thành"}`
                  : (() => {
                      const win =
                        room.teams.find((t) => t.id === room.winnerTeamId) ||
                        room.teamRankings?.[0];
                      return win ? `Chiến thắng: ${win.badge} ${win.name}` : "Đã hoàn thành";
                    })()}
              </h2>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {isHost ? (
                <>
                  <button
                    type="button"
                    className="vq-btn"
                    onClick={() => handleSendAction({ type: "back_to_lobby" })}
                  >
                    Về sảnh chờ
                  </button>
                  <button
                    type="button"
                    className="vq-btn vq-btn--primary"
                    onClick={() => handleSendAction({ type: "start" })}
                  >
                    Chơi lại ván mới
                  </button>
                </>
              ) : (
                <span className="vq-badge">Chờ chủ phòng mở ván mới…</span>
              )}
            </div>
          </div>

          <div className="vq-scope-card">
            {room.gameType === "blast" ? (
              <div className="vq-race-list">
                {(room.playerLeaderboard || []).map((p, i) => (
                  <div key={p.id} className="vq-race-row" style={{ gridTemplateColumns: "40px 1fr auto" }}>
                    <strong>#{i + 1}</strong>
                    <div>
                      <strong>
                        {p.name}
                        {p.id === myPlayerId ? " (Bạn)" : ""}
                      </strong>
                      <div style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
                        Trúng {p.hits || 0} · Nhầm {p.misses || 0} · Chuỗi cao nhất x{p.bestStreak || 0}
                      </div>
                    </div>
                    <strong style={{ fontFamily: "var(--font-mono)" }}>{p.score || 0} đ</strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="vq-race-list">
                {(room.teamRankings || []).map((t, i) => (
                  <div key={t.id} className="vq-race-row" style={{ gridTemplateColumns: "40px 1fr auto" }}>
                    <strong>#{i + 1}</strong>
                    <div>
                      <strong>
                        {t.badge} {t.name}
                      </strong>
                      {room.gameType === "match" ? (
                        <div style={{ fontSize: 12.5, color: "var(--vq-muted)" }}>
                          Đã ghép {t.matchedPairs || 0}/{t.totalPairs || 0} cặp · Phạt +
                          {formatSeconds(t.penaltyMs || 0)}
                        </div>
                      ) : null}
                    </div>
                    <strong style={{ fontFamily: "var(--font-mono)" }}>
                      {room.gameType === "match"
                        ? t.elapsedMs !== null
                          ? formatSeconds(t.elapsedMs)
                          : "Chưa xong"
                        : `${t.score || 0}/${room.targetScore || 8}`}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : room.gameType === "live" ? (
        <LiveArena room={room} onSendAction={handleSendAction} />
      ) : room.gameType === "blast" ? (
        <BlastArena
          room={room}
          playerId={myPlayerId}
          clockOffsetMs={clockOffsetMs}
          onSendAction={handleSendAction}
          onRefreshSnapshot={handleRefreshSnapshot}
        />
      ) : (
        <MatchArena
          room={room}
          clockOffsetMs={clockOffsetMs}
          onSendAction={handleSendAction}
          showToast={showToast}
        />
      )}
    </div>
  );
}
