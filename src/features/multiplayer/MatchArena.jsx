import React, { useEffect, useRef, useState } from "react";
import { formatSeconds } from "../../lib/multiplayer-api.js";

export function MatchArena({ room, clockOffsetMs, onSendAction, showToast }) {
  const [selectedTileId, setSelectedTileId] = useState(null);
  const [mismatchIds, setMismatchIds] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const submittingRef = useRef(false);
  const mismatchTimerRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(mismatchTimerRef.current);
  }, []);

  const myTeam = room.teams.find((t) => t.id === room.myTeamId) || room.teams[0];
  const board = myTeam?.board || [];

  // Clear selection if teammate matched our selected tile
  useEffect(() => {
    if (!selectedTileId) return;
    const tile = board.find((t) => t.tileId === selectedTileId);
    if (!tile || tile.matchedBy) setSelectedTileId(null);
  }, [board, selectedTileId]);

  // Live team clock
  useEffect(() => {
    const tick = () => {
      if (!room.startedAt || !myTeam) return;
      if (myTeam.elapsedMs !== null && myTeam.elapsedMs !== undefined) {
        setElapsedMs(myTeam.elapsedMs);
        return;
      }
      const now = Date.now() + clockOffsetMs;
      setElapsedMs(Math.max(0, now - room.startedAt + (myTeam.penaltyMs || 0)));
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [room.startedAt, myTeam, clockOffsetMs]);

  const handleTileClick = async (tile) => {
    if (tile.matchedBy || submittingRef.current || myTeam?.completedAt) return;
    if (!selectedTileId) {
      setSelectedTileId(tile.tileId);
      return;
    }
    if (selectedTileId === tile.tileId) {
      setSelectedTileId(null);
      return;
    }

    const firstId = selectedTileId;
    const secondId = tile.tileId;
    setSelectedTileId(null);
    submittingRef.current = true;
    try {
      const data = await onSendAction({
        type: "match_pair",
        tileAId: firstId,
        tileBId: secondId,
      });
      if (data?.outcome === "already_matched") {
        showToast(`${data.matchedByName || "Đồng đội"} vừa ghép xong cặp thẻ này!`);
      } else if (data?.outcome === "mismatch") {
        setMismatchIds([firstId, secondId]);
        clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = setTimeout(() => setMismatchIds([]), 420);
      }
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <div className="vq-stack">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {room.teams
            .filter((t) => t.memberIds.length > 0)
            .map((t) => (
              <span key={t.id} className="vq-player-chip">
                <strong>
                  {t.badge} {t.name}:
                </strong>{" "}
                {t.matchedPairs || 0}/{t.totalPairs || 0} cặp
                {t.elapsedMs !== null ? (
                  <strong style={{ color: "var(--vq-ok)" }}> ({formatSeconds(t.elapsedMs)})</strong>
                ) : null}
              </span>
            ))}
        </div>

        <span className="vq-badge vq-badge--accent">
          ⏱ {formatSeconds(elapsedMs)} · {myTeam?.matchedPairs || 0}/{myTeam?.totalPairs || 0} cặp
        </span>
      </div>

      {myTeam?.completedAt ? (
        <div className="vq-alert vq-alert--ok">
          Đội của bạn đã ghép xong toàn bộ bàn thẻ trong <strong>{formatSeconds(myTeam.elapsedMs)}</strong>! Đang chờ các đội khác hoàn thành…
        </div>
      ) : (
        <p style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
          Chọn 1 thẻ tiếng Anh và 1 thẻ nghĩa tiếng Việt tương ứng. Cả đội dùng chung bàn thẻ — ghép sai cộng +1.0s phạt.
        </p>
      )}

      <div className="vq-match-grid">
        {board.map((tile) => {
          const isMatched = Boolean(tile.matchedBy);
          const isSelected = !isMatched && selectedTileId === tile.tileId;
          const isMismatch = !isMatched && mismatchIds.includes(tile.tileId);
          const cls = [
            "vq-match-tile",
            tile.kind === "term" ? "is-term" : "",
            isMatched ? "is-matched" : "",
            isSelected ? "is-selected" : "",
            isMismatch ? "is-mismatch" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <button
              key={tile.tileId}
              type="button"
              className={cls}
              disabled={isMatched}
              onClick={() => handleTileClick(tile)}
            >
              <span>{tile.text}</span>
              {isMatched ? (
                <span className="vq-match-tile__by">✓ {tile.matchedByName || "Đã ghép"}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
