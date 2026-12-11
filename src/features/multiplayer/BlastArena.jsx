import React, { useEffect, useRef, useState } from "react";
import { IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { formatCountdown } from "../../lib/multiplayer-api.js";

export function BlastArena({ room, playerId, clockOffsetMs, onSendAction, onRefreshSnapshot }) {
  const { speakText } = useAudio();
  const arenaRef = useRef(null);
  const targetRefs = useRef(new Map());
  const lockRoundRef = useRef(-1);
  const missTimerRef = useRef(null);

  useEffect(() => {
    lockRoundRef.current = -1;
    return () => clearTimeout(missTimerRef.current);
  }, [room.startedAt]);

  const [remainingMs, setRemainingMs] = useState(() =>
    room.endsAt ? Math.max(0, room.endsAt - (Date.now() + clockOffsetMs)) : 0
  );
  const [missedItemId, setMissedItemId] = useState(null);

  const me = room.players.find((p) => p.id === playerId) || { score: 0, streak: 0 };
  const round = room.blastRound;
  const roundKey = round?.roundIndex ?? -1;

  // Countdown tick synced to server clock
  useEffect(() => {
    const tick = () => {
      const rem = room.endsAt ? Math.max(0, room.endsAt - (Date.now() + clockOffsetMs)) : 0;
      setRemainingMs(rem);
      if (rem <= 0 && room.status === "playing") {
        onRefreshSnapshot();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room.endsAt, room.status, clockOffsetMs, onRefreshSnapshot]);

  // Moving targets physics (respects prefers-reduced-motion)
  useEffect(() => {
    const arena = arenaRef.current;
    const targets = round?.targets || [];
    if (!arena || !targets.length) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const aW = Math.max(280, arena.clientWidth || 640);
    const aH = Math.max(240, arena.clientHeight || 340);

    const bodies = targets.map((t, idx) => {
      const el = targetRefs.current.get(t.itemId);
      const w = Math.min(220, Math.max(110, el?.offsetWidth || 150));
      const h = Math.max(44, el?.offsetHeight || 48);
      const cols = Math.min(3, targets.length);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = Math.min(
        Math.max(10, (col + 0.15) * ((aW - w) / Math.max(1, cols))),
        Math.max(10, aW - w - 10)
      );
      const y = Math.min(
        Math.max(12, 22 + row * 110 + (idx % 2) * 28),
        Math.max(12, aH - h - 12)
      );
      const angle = ((idx * 137.5 + 35) * Math.PI) / 180;
      const speed = reducedMotion ? 0 : 72 + (idx % 3) * 16;
      if (el) el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      return { itemId: t.itemId, x, y, w, h, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
    });

    if (reducedMotion) return undefined;

    let rafId = 0;
    let lastTs = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const boundW = arena.clientWidth || aW;
      const boundH = arena.clientHeight || aH;

      for (const b of bodies) {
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
        const el = targetRefs.current.get(b.itemId);
        if (el) el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [roundKey, round?.targets]);

  const handleHit = async (itemId) => {
    if (!round || lockRoundRef.current === round.roundIndex) return;
    lockRoundRef.current = round.roundIndex;
    const data = await onSendAction({
      type: "blast_answer",
      roundIndex: round.roundIndex,
      chosenItemId: itemId,
    });
    if (!data || data?.outcome === "miss") {
      lockRoundRef.current = -1;
      if (data?.outcome === "miss") {
        setMissedItemId(itemId);
        clearTimeout(missTimerRef.current);
        missTimerRef.current = setTimeout(() => setMissedItemId(null), 320);
      }
    }
  };

  return (
    <div className="vq-stack">
      <div className="vq-scope-card">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="vq-kicker">{round?.promptLabel || "Chọn mục tiêu đúng"}</span>
              {round?.promptPos ? <span className="vq-term-row__pos">{round.promptPos}</span> : null}
            </div>
            <div className="vq-question-card__prompt" style={{ marginTop: 4 }}>
              {round?.promptText || "…"}
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <span className="vq-badge vq-badge--accent">⏱ {formatCountdown(remainingMs)}</span>
            <span className="vq-badge vq-badge--ok">
              {me.score || 0} điểm · Chuỗi x{me.streak || 0}
            </span>
            {round?.promptType === "term" ? (
              <button
                type="button"
                className="vq-btn vq-btn--sm"
                onClick={() => speakText(round.promptText)}
              >
                <IconSpeaker size={15} />
                <span>Nghe</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div
        ref={arenaRef}
        className="vq-blast-arena"
        aria-label="Không gian mục tiêu di chuyển Blast"
      >
        {(round?.targets || []).map((t) => (
          <button
            key={`${roundKey}-${t.itemId}`}
            ref={(el) => {
              if (el) targetRefs.current.set(t.itemId, el);
              else targetRefs.current.delete(t.itemId);
            }}
            type="button"
            className={`vq-blast-target ${missedItemId === t.itemId ? "is-miss" : ""}`}
            onClick={() => handleHit(t.itemId)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--vq-muted)" }}>
          Bảng điểm trực tiếp:
        </span>
        {(room.playerLeaderboard || []).slice(0, 5).map((p, i) => (
          <span key={p.id} className="vq-player-chip">
            <strong>#{i + 1}</strong> {p.name}: <strong>{p.score || 0}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}
