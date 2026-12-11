/**
 * Vocaquill Real-Time Multiplayer Controller
 * Implements the 3 multiplayer games over shared backend rooms (/api/rooms + SSE):
 *  - Quizlet Live ("live")
 *  - Blast ("blast")
 *  - Chơi nhóm Ghép thẻ ("match")
 */

const SESSION_PLAYER_ID_KEY = "vocaquill_mp_player_id";
const SESSION_PLAYER_NAME_KEY = "vocaquill_mp_player_name";
const SESSION_ACTIVE_ROOM_KEY = "vocaquill_mp_active_room";

const GAME_META = {
  live: {
    title: "Quizlet Live",
    subtitle: "Chia đội và phối hợp chọn nghĩa đúng. Đội đạt điểm mục tiêu đầu tiên chiến thắng.",
  },
  blast: {
    title: "Blast",
    subtitle: "Chạm hoặc nhấp vào mục tiêu đang di chuyển mang đáp án đúng trước khi hết giờ.",
  },
  match: {
    title: "Chơi nhóm Ghép thẻ",
    subtitle: "Cả đội cùng ghép cặp từ tiếng Anh và nghĩa tiếng Việt trên một bàn chơi chung, xếp hạng theo thời gian.",
  },
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getOrCreatePlayerId() {
  try {
    let id = sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
    if (!id) {
      id = `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(SESSION_PLAYER_ID_KEY, id);
    }
    return id;
  } catch {
    return `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getSavedPlayerName() {
  try {
    return sessionStorage.getItem(SESSION_PLAYER_NAME_KEY) || "";
  } catch {
    return "";
  }
}

function savePlayerName(name) {
  try {
    if (name) sessionStorage.setItem(SESSION_PLAYER_NAME_KEY, name);
  } catch {}
}

function saveActiveRoomSession(code, gameType) {
  try {
    if (code) {
      sessionStorage.setItem(SESSION_ACTIVE_ROOM_KEY, JSON.stringify({ code, gameType }));
    } else {
      sessionStorage.removeItem(SESSION_ACTIVE_ROOM_KEY);
    }
  } catch {}
}

export function loadActiveRoomSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_ACTIVE_ROOM_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function formatSeconds(ms) {
  const sec = Math.max(0, ms) / 1000;
  return `${sec.toFixed(1)}s`;
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function createMultiplayerController({ container, bridge, onExit }) {
  const mp = {
    playerId: getOrCreatePlayerId(),
    playerName: getSavedPlayerName() || "",
    selectedGameType: "live",
    room: null,
    clockOffsetMs: 0, // serverNow - Date.now()
    sse: null,
    pollTimer: null,
    hudTickTimer: null,
    blastRaf: 0,
    blastBodies: [],
    blastRoundRendered: -1,
    matchSelectedTileId: null,
    matchMismatchIds: new Set(),
    matchSubmitting: false,
    joinErrorMsg: "",
    busy: false,
  };

  function stopRuntimeLoops() {
    if (mp.blastRaf) {
      cancelAnimationFrame(mp.blastRaf);
      mp.blastRaf = 0;
    }
    mp.blastBodies = [];
    mp.blastRoundRendered = -1;
    if (mp.hudTickTimer) {
      clearInterval(mp.hudTickTimer);
      mp.hudTickTimer = null;
    }
  }

  function disconnectStream() {
    stopRuntimeLoops();
    if (mp.sse) {
      try {
        mp.sse.close();
      } catch {}
      mp.sse = null;
    }
    if (mp.pollTimer) {
      clearInterval(mp.pollTimer);
      mp.pollTimer = null;
    }
  }

  function leaveRoomAndExit() {
    disconnectStream();
    mp.room = null;
    mp.matchSelectedTileId = null;
    mp.matchMismatchIds.clear();
    saveActiveRoomSession(null, null);
    onExit?.();
  }

  function leaveToEntryScreen() {
    const keepType = mp.room?.gameType || mp.selectedGameType || "live";
    disconnectStream();
    mp.room = null;
    mp.matchSelectedTileId = null;
    mp.matchMismatchIds.clear();
    saveActiveRoomSession(null, null);
    renderEntryScreen(keepType, currentScopeProvider());
  }

  let currentScopeProvider = () => ({ scopeTitle: "Summit 2 – ENT503", items: [] });

  async function apiPost(url, payload) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: Boolean(res.ok && data.ok !== false), data };
  }

  function applyRoomSnapshot(roomSnap) {
    if (!roomSnap) return;
    const prevStatus = mp.room?.status;
    const prevGameType = mp.room?.gameType;
    const prevRoundIdx = mp.room?.blastRound?.roundIndex;
    mp.room = roomSnap;
    if (typeof roomSnap.serverNow === "number") {
      mp.clockOffsetMs = roomSnap.serverNow - Date.now();
    }
    saveActiveRoomSession(roomSnap.code, roomSnap.gameType);

    // Clear selected tile in Team Match if teammate already matched it!
    if (roomSnap.gameType === "match" && mp.matchSelectedTileId) {
      const myTeam = roomSnap.teams?.find((t) => t.id === roomSnap.myTeamId);
      const selTile = myTeam?.board?.find((t) => t.tileId === mp.matchSelectedTileId);
      if (!selTile || selTile.matchedBy) {
        mp.matchSelectedTileId = null;
      }
    }

    // Avoid destroying Blast moving-target DOM on unrelated player score updates when roundIndex hasn't changed
    if (
      prevStatus === "playing" &&
      roomSnap.status === "playing" &&
      prevGameType === "blast" &&
      roomSnap.gameType === "blast" &&
      prevRoundIdx === roomSnap.blastRound?.roundIndex &&
      container.querySelector("#qz-blast-arena")
    ) {
      updateBlastLiveHudOnly();
      return;
    }

    renderActiveRoom();
  }

  function connectRoomStream(code) {
    disconnectStream();
    const url = `/api/rooms/${encodeURIComponent(code)}/events?playerId=${encodeURIComponent(mp.playerId)}`;
    try {
      const es = new EventSource(url);
      mp.sse = es;
      es.addEventListener("snapshot", (ev) => {
        try {
          const snap = JSON.parse(ev.data);
          applyRoomSnapshot(snap);
        } catch {}
      });
      es.onerror = () => {
        // Browser EventSource auto-reconnects; fallback poll keeps state fresh
      };
    } catch {}

    // Lightweight backup sync every 2.5s in case SSE proxy buffers
    mp.pollTimer = setInterval(async () => {
      if (!mp.room) return;
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(code)}?playerId=${encodeURIComponent(mp.playerId)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.room) applyRoomSnapshot(json.room);
        }
      } catch {}
    }, 2500);
  }

  /* ---------------- Entry Screen (Create Room or Join by Code) ---------------- */
  function renderEntryScreen(gameType, scopeInfo, prefillJoinOnly = false) {
    mp.selectedGameType = ["live", "blast", "match"].includes(gameType) ? gameType : "live";
    const meta = GAME_META[mp.selectedGameType];
    const items = scopeInfo?.items || [];
    const scopeTitle = scopeInfo?.scopeTitle || "Bộ từ đang chọn";
    const defaultName = mp.playerName || "Sinh viên FPT";

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="back">← Quay lại bộ từ</button>
          <strong>${escapeHtml(meta.title)}</strong>
          <span class="qz-mode-header__scope">${escapeHtml(scopeTitle)} (${items.length} mục từ)</span>
        </div>
      </div>

      <div class="qz-container">
        <div class="qz-mp-entry-grid">
          <div class="qz-mp-card">
            <div>
              <span class="qz-scope-kicker">Chủ phòng · Tạo phòng chơi mới</span>
              <h3 style="margin:4px 0 6px;font-size:19px;">Mở phòng ${escapeHtml(meta.title)}</h3>
              <p style="margin:0;font-size:13.5px;color:var(--qz-muted);">${escapeHtml(meta.subtitle)}</p>
            </div>

            <div class="qz-alert">
              Phạm vi câu hỏi: <strong>${escapeHtml(scopeTitle)}</strong> · <strong>${items.length} mục từ</strong>
            </div>

            <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;">
              <span>Tên hiển thị của bạn</span>
              <input id="qz-mp-host-name" class="qz-input" type="text" maxlength="28" value="${escapeHtml(defaultName)}" placeholder="Nhập tên chủ phòng…">
            </label>

            ${
              mp.selectedGameType !== "blast"
                ? `
              <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;">
                <span>Cách chia đội</span>
                <select id="qz-mp-init-teammode" class="qz-unit-select">
                  <option value="versus">Chia nhiều đội thi đấu với nhau</option>
                  <option value="coop">Cùng 1 đội phối hợp (ghép chung bàn / chia thẻ đáp án)</option>
                </select>
              </label>
            `
                : `
              <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;">
                <span>Thời lượng ván Blast</span>
                <select id="qz-mp-init-duration" class="qz-unit-select">
                  <option value="45">45 giây</option>
                  <option value="60" selected>60 giây</option>
                  <option value="90">90 giây</option>
                </select>
              </label>
            `
            }

            <button type="button" id="qz-mp-btn-create" class="qz-btn qz-btn--primary" ${items.length < 2 ? "disabled" : ""}>
              Tạo phòng &amp; lấy mã tham gia
            </button>
            ${
              items.length < 2
                ? `<div class="qz-alert qz-alert--warn">Cần ít nhất 2 mục từ trong phạm vi đang chọn để tạo phòng nhiều người.</div>`
                : ""
            }
          </div>

          <div class="qz-mp-card">
            <div>
              <span class="qz-scope-kicker">Người chơi · Vào phòng có sẵn</span>
              <h3 style="margin:4px 0 6px;font-size:19px;">Tham gia bằng mã phòng</h3>
              <p style="margin:0;font-size:13.5px;color:var(--qz-muted);">Nhập mã 6 chữ số từ chủ phòng trên máy tính hoặc điện thoại khác để vào cùng phòng chơi.</p>
            </div>

            <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;">
              <span>Tên hiển thị của bạn</span>
              <input id="qz-mp-join-name" class="qz-input" type="text" maxlength="28" value="${escapeHtml(defaultName)}" placeholder="Nhập tên của bạn…">
            </label>

            <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;">
              <span>Mã tham gia (6 chữ số)</span>
              <input id="qz-mp-join-code" class="qz-input" type="text" inputmode="numeric" maxlength="10" placeholder="Ví dụ: 482915" autocomplete="off">
            </label>

            <div id="qz-mp-join-error" class="qz-alert qz-alert--err" ${mp.joinErrorMsg ? "" : "hidden"}>
              ${escapeHtml(mp.joinErrorMsg)}
            </div>

            <button type="button" id="qz-mp-btn-join" class="qz-btn qz-btn--primary">
              Tham gia phòng ngay
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-mp-act="back"]')?.addEventListener("click", leaveRoomAndExit);

    const hostNameInput = container.querySelector("#qz-mp-host-name");
    const joinNameInput = container.querySelector("#qz-mp-join-name");
    const joinCodeInput = container.querySelector("#qz-mp-join-code");
    const errBox = container.querySelector("#qz-mp-join-error");

    if (prefillJoinOnly) {
      joinCodeInput?.focus();
    }

    container.querySelector("#qz-mp-btn-create")?.addEventListener("click", async () => {
      if (mp.busy) return;
      const name = (hostNameInput?.value || "").trim() || "Chủ phòng";
      mp.playerName = name;
      savePlayerName(name);
      const teamMode = container.querySelector("#qz-mp-init-teammode")?.value || "versus";
      const durationSec = Number(container.querySelector("#qz-mp-init-duration")?.value) || 60;

      mp.busy = true;
      try {
        const { ok, data } = await apiPost("/api/rooms", {
          gameType: mp.selectedGameType,
          playerId: mp.playerId,
          playerName: name,
          scopeTitle,
          items,
          settings: {
            teamMode,
            durationSec,
            pairCount: Math.min(6, items.length),
            targetScore: Math.min(6, Math.max(3, items.length)),
          },
        });
        if (!ok || !data.room) {
          bridge?.showToast(data.message || "Không thể tạo phòng chơi. Hãy kiểm tra kết nối máy chủ.");
          return;
        }
        mp.joinErrorMsg = "";
        applyRoomSnapshot(data.room);
        connectRoomStream(data.room.code);
      } catch {
        bridge?.showToast("Không kết nối được máy chủ phòng chơi (/api/rooms).");
      } finally {
        mp.busy = false;
      }
    });

    const submitJoin = async () => {
      if (mp.busy) return;
      const code = (joinCodeInput?.value || "").replace(/\s+/g, "").toUpperCase();
      const name = (joinNameInput?.value || "").trim() || "Người chơi";
      if (!code) {
        mp.joinErrorMsg = "Vui lòng nhập mã phòng 6 chữ số trước khi bấm Tham gia.";
        if (errBox) {
          errBox.textContent = mp.joinErrorMsg;
          errBox.hidden = false;
        }
        joinCodeInput?.focus();
        return;
      }

      mp.playerName = name;
      savePlayerName(name);
      mp.busy = true;
      try {
        const { ok, data } = await apiPost("/api/rooms/join", {
          code,
          playerId: mp.playerId,
          playerName: name,
        });
        if (!ok || !data.room) {
          mp.joinErrorMsg =
            data.message || "Mã phòng không tồn tại hoặc đã kết thúc. Vui lòng kiểm tra lại.";
          if (errBox) {
            errBox.textContent = mp.joinErrorMsg;
            errBox.hidden = false;
          }
          bridge?.showToast(mp.joinErrorMsg);
          return;
        }
        // Adopt server-confirmed playerId (in case we reclaimed a disconnected player slot!)
        if (data.playerId && data.playerId !== mp.playerId) {
          mp.playerId = data.playerId;
          try {
            sessionStorage.setItem(SESSION_PLAYER_ID_KEY, mp.playerId);
          } catch {}
        }
        mp.joinErrorMsg = "";
        if (data.reconnected) {
          bridge?.showToast(`Đã kết nối lại phòng ${data.room.code}!`);
        } else {
          bridge?.showToast(`Đã vào phòng ${data.room.code}!`);
        }
        applyRoomSnapshot(data.room);
        connectRoomStream(data.room.code);
      } catch {
        mp.joinErrorMsg = "Không thể kết nối tới máy chủ phòng chơi.";
        if (errBox) {
          errBox.textContent = mp.joinErrorMsg;
          errBox.hidden = false;
        }
      } finally {
        mp.busy = false;
      }
    };

    container.querySelector("#qz-mp-btn-join")?.addEventListener("click", submitJoin);
    joinCodeInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitJoin();
      }
    });
  }

  /* ---------------- Active Room Router (Lobby / Playing / Finished) ---------------- */
  function renderActiveRoom() {
    stopRuntimeLoops();
    const room = mp.room;
    if (!room) return;

    if (room.status === "lobby") {
      renderLobbyRoom(room);
      return;
    }
    if (room.status === "finished") {
      renderFinishedRoom(room);
      return;
    }
    if (room.gameType === "live") {
      renderPlayingLive(room);
    } else if (room.gameType === "blast") {
      renderPlayingBlast(room);
    } else if (room.gameType === "match") {
      renderPlayingMatch(room);
    }
  }

  async function sendRoomAction(payload) {
    if (!mp.room) return null;
    try {
      const { ok, data } = await apiPost(`/api/rooms/${encodeURIComponent(mp.room.code)}/action`, {
        playerId: mp.playerId,
        ...payload,
      });
      if (data?.room) {
        applyRoomSnapshot(data.room);
      } else if (!ok && data?.message) {
        bridge?.showToast(data.message);
      }
      return data;
    } catch {
      bridge?.showToast("Mất kết nối tạm thời tới máy chủ — đang tự động thử lại…");
      return null;
    }
  }

  /* ---------------- Waiting Lobby ---------------- */
  function renderLobbyRoom(room) {
    const meta = GAME_META[room.gameType] || GAME_META.live;
    const isHost = room.hostId === mp.playerId;
    const playerMap = new Map(room.players.map((p) => [p.id, p]));

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="leave">← Rời phòng</button>
          <strong>${escapeHtml(meta.title)} · Sảnh chờ</strong>
          <span class="qz-mode-header__scope">${escapeHtml(room.scopeTitle)} (${room.itemCount} mục từ)</span>
        </div>
        <span class="qz-scope-badge">${room.players.length} người chơi</span>
      </div>

      <div class="qz-container">
        <div class="qz-code-banner">
          <div>
            <span class="qz-scope-kicker">Mã tham gia phòng (nhập trên các thiết bị khác)</span>
            <div class="qz-room-code" id="qz-lobby-code-text">${escapeHtml(room.code)}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="qz-btn" id="qz-btn-copy-room">Sao chép mã ${escapeHtml(room.code)}</button>
            ${
              isHost
                ? `<button type="button" class="qz-btn qz-btn--primary" id="qz-btn-start-match">Bắt đầu ván chơi →</button>`
                : `<span class="qz-scope-badge">Đang chờ chủ phòng bắt đầu…</span>`
            }
          </div>
        </div>

        ${
          isHost
            ? `
          <div class="qz-scope-box">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
              <strong>Tùy chỉnh ván chơi (Chủ phòng)</strong>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${
                  room.gameType !== "blast"
                    ? `
                  <button type="button" class="qz-btn ${room.settings.teamMode === "versus" ? "qz-btn--active" : ""}" data-cfg-teammode="versus">Chia nhiều đội thi đấu</button>
                  <button type="button" class="qz-btn ${room.settings.teamMode === "coop" ? "qz-btn--active" : ""}" data-cfg-teammode="coop">Cùng 1 đội phối hợp</button>
                  <button type="button" class="qz-btn" id="qz-btn-shuffle-teams">🔀 Xáo trộn đội</button>
                `
                    : `
                  <button type="button" class="qz-btn ${room.settings.durationSec === 45 ? "qz-btn--active" : ""}" data-cfg-dur="45">45 giây</button>
                  <button type="button" class="qz-btn ${room.settings.durationSec === 60 ? "qz-btn--active" : ""}" data-cfg-dur="60">60 giây</button>
                  <button type="button" class="qz-btn ${room.settings.durationSec === 90 ? "qz-btn--active" : ""}" data-cfg-dur="90">90 giây</button>
                `
                }
              </div>
            </div>
          </div>
        `
            : ""
        }

        <div class="qz-teams-grid">
          ${room.teams
            .map((team) => {
              const members = team.memberIds
                .map((id) => playerMap.get(id))
                .filter(Boolean);
              return `
                <div class="qz-team-box">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <strong>${escapeHtml(team.badge)} ${escapeHtml(team.name)}</strong>
                    <span style="font-size:12px;color:var(--qz-muted);">${members.length} thành viên</span>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${
                      members.length
                        ? members
                            .map(
                              (m) => `
                          <span class="qz-player-chip">
                            <i class="qz-dot ${m.connected ? "" : "is-off"}" title="${m.connected ? "Trực tuyến" : "Tạm mất kết nối"}"></i>
                            <span>${escapeHtml(m.name)}${m.id === mp.playerId ? " (Bạn)" : ""}${m.isHost ? " ★" : ""}</span>
                          </span>
                        `
                            )
                            .join("")
                        : `<span style="font-size:12.5px;color:var(--qz-muted);">Chưa có thành viên</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    container.querySelector('[data-mp-act="leave"]')?.addEventListener("click", leaveToEntryScreen);
    container.querySelector("#qz-btn-copy-room")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(room.code);
        bridge?.showToast(`Đã sao chép mã phòng ${room.code}`);
      } catch {
        bridge?.showToast(`Mã phòng của bạn: ${room.code}`);
      }
    });

    container.querySelector("#qz-btn-start-match")?.addEventListener("click", () => {
      sendRoomAction({ type: "start" });
    });

    container.querySelectorAll("[data-cfg-teammode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sendRoomAction({ type: "configure", teamMode: btn.dataset.cfgTeammode });
      });
    });

    container.querySelector("#qz-btn-shuffle-teams")?.addEventListener("click", () => {
      sendRoomAction({ type: "configure", shuffleTeams: true });
    });

    container.querySelectorAll("[data-cfg-dur]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sendRoomAction({ type: "configure", durationSec: Number(btn.dataset.cfgDur) });
      });
    });
  }

  /* ---------------- Game 1: Quizlet Live (Playing) ---------------- */
  function renderPlayingLive(room) {
    const myTeam = room.teams.find((t) => t.id === room.myTeamId) || room.teams[0];
    const prompt = myTeam?.prompt;
    const targetScore = room.targetScore || 8;
    const playerMap = new Map(room.players.map((p) => [p.id, p]));
    const teammates = (myTeam?.memberIds || [])
      .map((id) => playerMap.get(id))
      .filter(Boolean);

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="leave">← Rời phòng</button>
          <strong>Quizlet Live · Phòng ${escapeHtml(room.code)}</strong>
          <span class="qz-mode-header__scope">${escapeHtml(myTeam ? `${myTeam.badge} ${myTeam.name}` : "")}</span>
        </div>
        <span class="qz-scope-badge">Đích thắng: ${targetScore} câu đúng</span>
      </div>

      <div class="qz-container">
        <!-- Live Team Progress Race -->
        <div class="qz-scope-box">
          <strong>Tiến độ các đội trực tiếp</strong>
          <div class="qz-race-list">
            ${room.teams
              .filter((t) => t.memberIds.length > 0)
              .map((t) => {
                const pct = Math.min(100, Math.round(((t.score || 0) / targetScore) * 100));
                return `
                  <div class="qz-race-row">
                    <strong>${escapeHtml(t.badge)} ${escapeHtml(t.name)}</strong>
                    <div class="qz-race-track"><div class="qz-race-fill" style="width:${pct}%;background:${escapeHtml(t.color)};"></div></div>
                    <span style="font:700 13.5px/1 var(--font-mono);text-align:right;">${t.score || 0}/${targetScore}</span>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>

        ${
          myTeam?.lastEvent
            ? `
          <div class="qz-alert ${myTeam.lastEvent.ok ? "qz-alert--ok" : "qz-alert--err"}">
            ${
              myTeam.lastEvent.ok
                ? `✓ <strong>${escapeHtml(myTeam.lastEvent.by)}</strong> chọn chính xác: <strong>${escapeHtml(myTeam.lastEvent.term)}</strong> — ${escapeHtml(myTeam.lastEvent.meaning)}`
                : `× <strong>${escapeHtml(myTeam.lastEvent.by)}</strong> chọn nhầm! Đáp án đúng của <strong>${escapeHtml(myTeam.lastEvent.term)}</strong> là: <strong>${escapeHtml(myTeam.lastEvent.meaning)}</strong> (Đội lùi 1 nấc)`
            }
          </div>
        `
            : ""
        }

        ${
          prompt
            ? `
          <div class="qz-study-card">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
              <div>
                <span class="qz-scope-kicker">Từ vựng cần tìm nghĩa cho đội của bạn</span>
                ${prompt.pos ? `<span class="qz-fc-pos" style="margin-left:8px;">${escapeHtml(prompt.pos)}</span>` : ""}
              </div>
              <button type="button" class="qz-btn" id="qz-live-speak">🔊 Nghe từ</button>
            </div>

            <div class="qz-prompt-text">${escapeHtml(prompt.term)}</div>

            <div style="font-size:13px;color:var(--qz-muted);">
              ${
                teammates.length >= 2
                  ? `Đồng đội trong nhóm (${teammates.map((m) => m.name + (m.connected ? "" : " [mất kết nối]")).join(", ")}): hãy phối hợp — chỉ một thành viên đang giữ nghĩa đúng trên màn hình!`
                  : `Chọn nghĩa tiếng Việt đúng của từ trên:`
              }
            </div>

            <div class="qz-options-grid">
              ${(prompt.myOptions || [])
                .map(
                  (opt, idx) => `
                <button type="button" class="qz-opt-btn" data-live-item="${escapeHtml(opt.itemId)}">
                  <span class="qz-opt-num">${idx + 1}</span>
                  <span>${escapeHtml(opt.meaning)}</span>
                </button>
              `
                )
                .join("")}
            </div>
          </div>
        `
            : `<div class="qz-alert">Đang đồng bộ câu hỏi của đội…</div>`
        }
      </div>
    `;

    container.querySelector('[data-mp-act="leave"]')?.addEventListener("click", leaveToEntryScreen);
    container.querySelector("#qz-live-speak")?.addEventListener("click", () => {
      if (prompt?.term) bridge?.speakText(prompt.term);
    });

    container.querySelectorAll("[data-live-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        sendRoomAction({
          type: "live_answer",
          questionIndex: prompt.index,
          chosenItemId: btn.dataset.liveItem,
        });
      });
    });
  }

  /* ---------------- Game 2: Blast (Playing — Moving Targets) ---------------- */
  function getSyncedRemainingMs() {
    if (!mp.room?.endsAt) return 0;
    const serverNowEstimate = Date.now() + mp.clockOffsetMs;
    return Math.max(0, mp.room.endsAt - serverNowEstimate);
  }

  function updateBlastLiveHudOnly() {
    const room = mp.room;
    if (!room) return;
    const me = room.players.find((p) => p.id === mp.playerId);
    const scoreEl = container.querySelector("#qz-blast-my-score");
    const lbEl = container.querySelector("#qz-blast-mini-lb");
    if (scoreEl && me) {
      scoreEl.textContent = `${me.score || 0} điểm · Chuỗi x${me.streak || 0}`;
    }
    if (lbEl && Array.isArray(room.playerLeaderboard)) {
      lbEl.innerHTML = room.playerLeaderboard
        .slice(0, 5)
        .map(
          (p, i) =>
            `<span class="qz-player-chip"><strong>#${i + 1}</strong> ${escapeHtml(p.name)}: <strong>${p.score || 0}</strong></span>`
        )
        .join("");
    }
  }

  function renderPlayingBlast(room) {
    const me = room.players.find((p) => p.id === mp.playerId) || { score: 0, streak: 0 };
    const round = room.blastRound;

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="leave">← Rời phòng</button>
          <strong>Blast · Phòng ${escapeHtml(room.code)}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="qz-scope-badge" id="qz-blast-timer">⏱ ${formatCountdown(getSyncedRemainingMs())}</span>
          <span class="qz-scope-badge" id="qz-blast-my-score">${me.score || 0} điểm · Chuỗi x${me.streak || 0}</span>
        </div>
      </div>

      <div class="qz-container">
        <div class="qz-blast-hud">
          <div>
            <span class="qz-scope-kicker">${escapeHtml(round?.promptLabel || "Bắn mục tiêu đúng")}</span>
            ${round?.promptPos ? `<span class="qz-fc-pos" style="margin-left:8px;">${escapeHtml(round.promptPos)}</span>` : ""}
            <div class="qz-prompt-text" style="margin-top:4px;">${escapeHtml(round?.promptText || "...")}</div>
          </div>
          ${
            round?.promptType === "term"
              ? `<button type="button" class="qz-btn" id="qz-blast-speak">🔊 Nghe từ</button>`
              : ""
          }
        </div>

        <div id="qz-blast-arena" class="qz-blast-arena" aria-label="Không gian mục tiêu di chuyển Blast">
          ${(round?.targets || [])
            .map(
              (t) => `
            <button type="button" class="qz-blast-target" data-blast-item="${escapeHtml(t.itemId)}">
              ${escapeHtml(t.label)}
            </button>
          `
            )
            .join("")}
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <span style="font-size:12.5px;font-weight:600;color:var(--qz-muted);">Bảng điểm trực tiếp:</span>
          <div id="qz-blast-mini-lb" style="display:flex;flex-wrap:wrap;gap:6px;">
            ${(room.playerLeaderboard || [])
              .slice(0, 5)
              .map(
                (p, i) =>
                  `<span class="qz-player-chip"><strong>#${i + 1}</strong> ${escapeHtml(p.name)}: <strong>${p.score || 0}</strong></span>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-mp-act="leave"]')?.addEventListener("click", leaveToEntryScreen);
    container.querySelector("#qz-blast-speak")?.addEventListener("click", () => {
      if (round?.promptText) bridge?.speakText(round.promptText);
    });

    const arena = container.querySelector("#qz-blast-arena");
    const targetBtns = Array.from(container.querySelectorAll(".qz-blast-target"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (arena && targetBtns.length) {
      const aW = Math.max(300, arena.clientWidth || 680);
      const aH = Math.max(240, arena.clientHeight || 340);

      mp.blastBodies = targetBtns.map((el, idx) => {
        const w = Math.min(230, Math.max(110, el.offsetWidth || 160));
        const h = Math.max(44, el.offsetHeight || 48);
        const cols = Math.min(3, targetBtns.length);
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = Math.min(Math.max(12, (col + 0.2) * ((aW - w) / Math.max(1, cols))), Math.max(12, aW - w - 12));
        const y = Math.min(Math.max(14, 24 + row * 120 + (idx % 2) * 32), Math.max(14, aH - h - 14));
        const angle = ((idx * 137.5 + 35) * Math.PI) / 180;
        const speed = reducedMotion ? 22 : 76 + (idx % 3) * 18;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        return {
          el,
          x,
          y,
          w,
          h,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
        };
      });

      let lastTs = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        const boundW = arena.clientWidth || aW;
        const boundH = arena.clientHeight || aH;

        for (const b of mp.blastBodies) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x <= 8) {
            b.x = 8;
            b.vx = Math.abs(b.vx);
          } else if (b.x + b.w >= boundW - 8) {
            b.x = Math.max(8, boundW - b.w - 8);
            b.vx = -Math.abs(b.vx);
          }
          if (b.y <= 8) {
            b.y = 8;
            b.vy = Math.abs(b.vy);
          } else if (b.y + b.h >= boundH - 8) {
            b.y = Math.max(8, boundH - b.h - 8);
            b.vy = -Math.abs(b.vy);
          }
          b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
        }
        mp.blastRaf = requestAnimationFrame(step);
      };
      mp.blastRaf = requestAnimationFrame(step);
    }

    targetBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!round) return;
        const res = await sendRoomAction({
          type: "blast_answer",
          roundIndex: round.roundIndex,
          chosenItemId: btn.dataset.blastItem,
        });
        if (res?.outcome === "miss") {
          btn.classList.add("is-miss");
          setTimeout(() => btn.classList.remove("is-miss"), 320);
        }
      });
    });

    mp.hudTickTimer = setInterval(() => {
      const rem = getSyncedRemainingMs();
      const timerEl = container.querySelector("#qz-blast-timer");
      if (timerEl) timerEl.textContent = `⏱ ${formatCountdown(rem)}`;
      if (rem <= 0 && mp.room?.status === "playing") {
        // Fetch authoritative finished state immediately
        fetch(`/api/rooms/${encodeURIComponent(room.code)}?playerId=${encodeURIComponent(mp.playerId)}`)
          .then((r) => r.json())
          .then((j) => {
            if (j?.room) applyRoomSnapshot(j.room);
          })
          .catch(() => {});
      }
    }, 250);
  }

  /* ---------------- Game 3: Chơi nhóm Ghép thẻ (Playing — Shared Team Board) ---------------- */
  function getTeamMatchElapsedMs(room, team) {
    if (!room?.startedAt || !team) return 0;
    if (team.elapsedMs !== null && team.elapsedMs !== undefined) return team.elapsedMs;
    const serverNow = Date.now() + mp.clockOffsetMs;
    return Math.max(0, serverNow - room.startedAt + (team.penaltyMs || 0));
  }

  function renderPlayingMatch(room) {
    const myTeam = room.teams.find((t) => t.id === room.myTeamId) || room.teams[0];
    const board = myTeam?.board || [];

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="leave">← Rời phòng</button>
          <strong>Chơi nhóm Ghép thẻ · Phòng ${escapeHtml(room.code)}</strong>
          <span class="qz-mode-header__scope">${escapeHtml(myTeam ? `${myTeam.badge} ${myTeam.name}` : "")}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="qz-scope-badge" id="qz-match-clock">⏱ ${formatSeconds(getTeamMatchElapsedMs(room, myTeam))}</span>
          <span class="qz-scope-badge">${myTeam?.matchedPairs || 0}/${myTeam?.totalPairs || 0} cặp</span>
        </div>
      </div>

      <div class="qz-container">
        <!-- Multi-team live race status -->
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${room.teams
            .filter((t) => t.memberIds.length > 0)
            .map(
              (t) => `
              <span class="qz-player-chip">
                <strong>${escapeHtml(t.badge)} ${escapeHtml(t.name)}:</strong>
                <span>${t.matchedPairs || 0}/${t.totalPairs || 0} cặp</span>
                ${t.elapsedMs !== null ? `<strong style="color:var(--qz-ok);">(${formatSeconds(t.elapsedMs)})</strong>` : ""}
              </span>
            `
            )
            .join("")}
        </div>

        ${
          myTeam?.completedAt
            ? `<div class="qz-alert qz-alert--ok">🎉 Đội của bạn đã ghép xong toàn bộ bàn thẻ trong <strong>${formatSeconds(myTeam.elapsedMs)}</strong>! Đang chờ các đội khác hoàn thành…</div>`
            : `<div style="font-size:13px;color:var(--qz-muted);">Chọn 1 thẻ tiếng Anh và 1 thẻ nghĩa tiếng Việt tương ứng. Khi bất kỳ thành viên nào trong đội ghép đúng, cả đội sẽ thấy cặp thẻ hoàn thành ngay lập tức! (Ghép sai +1.0s phạt)</div>`
        }

        <div class="qz-match-grid">
          ${board
            .map((tile) => {
              const isMatched = Boolean(tile.matchedBy);
              const isSelected = !isMatched && mp.matchSelectedTileId === tile.tileId;
              const isMismatch = !isMatched && mp.matchMismatchIds.has(tile.tileId);
              const cls = [
                "qz-match-tile",
                tile.kind === "term" ? "is-term" : "is-meaning",
                isMatched ? "is-matched" : "",
                isSelected ? "is-selected" : "",
                isMismatch ? "is-mismatch" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return `
                <button type="button" class="${cls}" data-tile-id="${escapeHtml(tile.tileId)}" ${isMatched ? "disabled" : ""}>
                  <span>${escapeHtml(tile.text)}</span>
                  ${
                    isMatched
                      ? `<span class="qz-match-tile__by">✓ ${escapeHtml(tile.matchedByName || "Đã ghép")}</span>`
                      : ""
                  }
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    container.querySelector('[data-mp-act="leave"]')?.addEventListener("click", leaveToEntryScreen);

    container.querySelectorAll("[data-tile-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (mp.matchSubmitting || myTeam?.completedAt) return;
        const clickedId = btn.dataset.tileId;
        if (!clickedId) return;

        if (!mp.matchSelectedTileId) {
          mp.matchSelectedTileId = clickedId;
          renderPlayingMatch(mp.room);
          return;
        }

        if (mp.matchSelectedTileId === clickedId) {
          mp.matchSelectedTileId = null;
          renderPlayingMatch(mp.room);
          return;
        }

        const firstId = mp.matchSelectedTileId;
        const secondId = clickedId;
        mp.matchSelectedTileId = null;
        mp.matchSubmitting = true;

        const res = await sendRoomAction({
          type: "match_pair",
          tileAId: firstId,
          tileBId: secondId,
        });
        mp.matchSubmitting = false;

        if (res?.outcome === "already_matched") {
          bridge?.showToast(`${res.matchedByName || "Đồng đội"} vừa ghép xong cặp thẻ này!`);
        } else if (res?.outcome === "mismatch") {
          mp.matchMismatchIds = new Set([firstId, secondId]);
          renderPlayingMatch(mp.room);
          setTimeout(() => {
            mp.matchMismatchIds.clear();
            if (mp.room?.status === "playing" && mp.room?.gameType === "match") {
              renderPlayingMatch(mp.room);
            }
          }, 420);
        }
      });
    });

    mp.hudTickTimer = setInterval(() => {
      const clockEl = container.querySelector("#qz-match-clock");
      const curTeam = mp.room?.teams?.find((t) => t.id === mp.room?.myTeamId);
      if (clockEl && mp.room && curTeam) {
        clockEl.textContent = `⏱ ${formatSeconds(getTeamMatchElapsedMs(mp.room, curTeam))}`;
      }
    }, 100);
  }

  /* ---------------- Finished Screen (Leaderboards & Rematch) ---------------- */
  function renderFinishedRoom(room) {
    const meta = GAME_META[room.gameType] || GAME_META.live;
    const isHost = room.hostId === mp.playerId;

    let resultHtml = "";
    if (room.gameType === "blast") {
      const lb = room.playerLeaderboard || [];
      resultHtml = `
        <div class="qz-scope-box">
          <h3 style="margin:0;">🏆 Bảng xếp hạng Blast cuối ván</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${lb
              .map(
                (p, idx) => `
              <div class="qz-race-row" style="grid-template-columns:44px minmax(0,1fr) auto;">
                <strong>#${idx + 1}</strong>
                <div>
                  <strong>${escapeHtml(p.name)}${p.id === mp.playerId ? " (Bạn)" : ""}</strong>
                  <div style="font-size:12.5px;color:var(--qz-muted);">Trúng ${p.hits || 0} mục tiêu · Nhầm ${p.misses || 0} · Chuỗi cao nhất x${p.bestStreak || 0}</div>
                </div>
                <strong style="font:700 16px/1 var(--font-mono);color:var(--qz-blue);">${p.score || 0} đ</strong>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    } else if (room.gameType === "match") {
      const rankings = room.teamRankings || [];
      resultHtml = `
        <div class="qz-scope-box">
          <h3 style="margin:0;">🏆 Xếp hạng đội theo thời gian hoàn thành</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${rankings
              .map(
                (t, idx) => `
              <div class="qz-race-row" style="grid-template-columns:44px minmax(0,1fr) auto;">
                <strong>#${idx + 1}</strong>
                <div>
                  <strong>${escapeHtml(t.badge)} ${escapeHtml(t.name)}</strong>
                  <div style="font-size:12.5px;color:var(--qz-muted);">Đã ghép ${t.matchedPairs || 0}/${t.totalPairs || 0} cặp · Lỗi phạt: +${formatSeconds(t.penaltyMs || 0)}</div>
                </div>
                <strong style="font:700 16px/1 var(--font-mono);color:var(--qz-ok);">
                  ${t.elapsedMs !== null ? formatSeconds(t.elapsedMs) : "Chưa xong"}
                </strong>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    } else {
      const winner = room.teams.find((t) => t.id === room.winnerTeamId) || room.teamRankings?.[0];
      const targetScore = room.targetScore || 8;
      resultHtml = `
        <div class="qz-code-banner">
          <div>
            <span class="qz-scope-kicker">Kết quả chung cuộc Quizlet Live</span>
            <h3 style="margin:4px 0 0;font-size:22px;">
              🏆 Chiến thắng: ${escapeHtml(winner ? `${winner.badge} ${winner.name}` : "Hoàn thành")}
            </h3>
          </div>
        </div>
        <div class="qz-scope-box">
          <strong>Tiến độ các đội cuối trận</strong>
          <div class="qz-race-list">
            ${(room.teamRankings || [])
              .map((t, idx) => {
                const pct = Math.min(100, Math.round(((t.score || 0) / targetScore) * 100));
                return `
                  <div class="qz-race-row">
                    <strong>#${idx + 1} ${escapeHtml(t.badge)} ${escapeHtml(t.name)}</strong>
                    <div class="qz-race-track"><div class="qz-race-fill" style="width:${pct}%;background:${escapeHtml(t.color)};"></div></div>
                    <span style="font:700 13.5px/1 var(--font-mono);text-align:right;">${t.score || 0}/${targetScore}</span>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="qz-mode-header">
        <div class="qz-mode-header__left">
          <button type="button" class="qz-btn" data-mp-act="leave">← Rời phòng</button>
          <strong>${escapeHtml(meta.title)} · Kết thúc ván (${escapeHtml(room.code)})</strong>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${
            isHost
              ? `
            <button type="button" class="qz-btn" id="qz-btn-back-lobby">Về sảnh chờ</button>
            <button type="button" class="qz-btn qz-btn--primary" id="qz-btn-rematch">Chơi lại ván mới</button>
          `
              : `<span class="qz-scope-badge">Chờ chủ phòng mở ván mới…</span>`
          }
        </div>
      </div>

      <div class="qz-container">
        ${resultHtml}
      </div>
    `;

    container.querySelector('[data-mp-act="leave"]')?.addEventListener("click", leaveToEntryScreen);
    container.querySelector("#qz-btn-back-lobby")?.addEventListener("click", () => {
      sendRoomAction({ type: "back_to_lobby" });
    });
    container.querySelector("#qz-btn-rematch")?.addEventListener("click", () => {
      sendRoomAction({ type: "start" });
    });
  }

  return {
    openGame(gameType, scopeProvider, joinOnly = false) {
      currentScopeProvider = scopeProvider;
      mp.joinErrorMsg = "";
      if (mp.room && (joinOnly || mp.room.gameType === gameType)) {
        renderActiveRoom();
        return;
      }
      disconnectStream();
      mp.room = null;
      renderEntryScreen(gameType, scopeProvider(), joinOnly);
    },
    async tryAutoReconnect(scopeProvider) {
      currentScopeProvider = scopeProvider;
      const saved = loadActiveRoomSession();
      if (!saved?.code) return false;
      try {
        const { ok, data } = await apiPost("/api/rooms/join", {
          code: saved.code,
          playerId: mp.playerId,
          playerName: mp.playerName || "Người chơi",
        });
        if (ok && data?.room) {
          applyRoomSnapshot(data.room);
          connectRoomStream(data.room.code);
          bridge?.showToast(`Đã tự động kết nối lại phòng ${data.room.code}!`);
          return true;
        }
      } catch {}
      saveActiveRoomSession(null, null);
      return false;
    },
    cleanup() {
      disconnectStream();
    },
    isActiveRoom() {
      return Boolean(mp.room);
    },
  };
}
