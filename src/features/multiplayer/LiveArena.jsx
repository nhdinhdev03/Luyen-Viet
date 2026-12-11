import React, { useEffect, useRef, useState } from "react";
import { IconCheck, IconCross, IconSpeaker } from "../../components/Icons.jsx";
import { useAudio } from "../../context/AudioContext.jsx";

export function LiveArena({ room, onSendAction }) {
  const { speakText } = useAudio();
  const [submittingIdx, setSubmittingIdx] = useState(-1);
  const lockRef = useRef(-1);

  // Reset answer lock whenever a fresh game starts so question 0 is never permanently blocked
  useEffect(() => {
    lockRef.current = -1;
    setSubmittingIdx(-1);
  }, [room.startedAt]);

  const myTeam = room.teams.find((t) => t.id === room.myTeamId) || room.teams[0];
  const prompt = myTeam?.prompt;
  const targetScore = room.targetScore || 8;
  const playerMap = new Map(room.players.map((p) => [p.id, p]));
  const teammates = (myTeam?.memberIds || []).map((id) => playerMap.get(id)).filter(Boolean);

  const handleAnswer = async (itemId) => {
    if (!prompt) return;
    if (lockRef.current === prompt.index) return;
    lockRef.current = prompt.index;
    setSubmittingIdx(prompt.index);
    try {
      const data = await onSendAction({
        type: "live_answer",
        questionIndex: prompt.index,
        chosenItemId: itemId,
      });
      if (!data) {
        // Release lock on transient network failure so player can retry
        lockRef.current = -1;
      }
    } finally {
      setSubmittingIdx(-1);
    }
  };

  return (
    <div className="vq-stack">
      {/* Live Team Race */}
      <div className="vq-scope-card">
        <strong>Tiến độ các đội (đích thắng: {targetScore} câu đúng)</strong>
        <div className="vq-race-list">
          {room.teams
            .filter((t) => t.memberIds.length > 0)
            .map((t) => {
              const pct = Math.min(100, Math.round(((t.score || 0) / targetScore) * 100));
              return (
                <div key={t.id} className="vq-race-row">
                  <strong>
                    {t.badge} {t.name}
                  </strong>
                  <div className="vq-race-row__track">
                    <div
                      className="vq-race-row__fill"
                      style={{ width: `${pct}%`, background: t.color || "var(--vq-accent)" }}
                    />
                  </div>
                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 13.5 }}>
                    {t.score || 0}/{targetScore}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {/* Team last event feedback */}
      {myTeam?.lastEvent ? (
        <div className={`vq-alert ${myTeam.lastEvent.ok ? "vq-alert--ok" : "vq-alert--err"}`}>
          {myTeam.lastEvent.ok ? <IconCheck /> : <IconCross />}
          <span>
            {myTeam.lastEvent.ok ? (
              <>
                <strong>{myTeam.lastEvent.by}</strong> chọn đúng:{" "}
                <strong>{myTeam.lastEvent.term}</strong> — {myTeam.lastEvent.meaning}
              </>
            ) : (
              <>
                <strong>{myTeam.lastEvent.by}</strong> chọn nhầm! Đáp án đúng của{" "}
                <strong>{myTeam.lastEvent.term}</strong> là:{" "}
                <strong>{myTeam.lastEvent.meaning}</strong> (Đội lùi 1 điểm)
              </>
            )}
          </span>
        </div>
      ) : null}

      {/* Question Card */}
      {prompt ? (
        <div className="vq-question-card">
          <div className="vq-question-card__head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="vq-kicker">Từ vựng của đội bạn</span>
              {prompt.pos ? <span className="vq-term-row__pos">{prompt.pos}</span> : null}
            </div>
            <button
              type="button"
              className="vq-btn vq-btn--sm"
              onClick={() => speakText(prompt.term)}
            >
              <IconSpeaker size={16} />
              <span>Nghe từ</span>
            </button>
          </div>

          <div className="vq-question-card__prompt" lang="en">
            {prompt.term}
          </div>

          <p style={{ fontSize: 13.5, color: "var(--vq-muted)" }}>
            {teammates.length >= 2
              ? `Đồng đội (${teammates.map((m) => m.name + (m.connected ? "" : " [mất kết nối]")).join(", ")}): hãy phối hợp — chỉ một thành viên đang giữ đáp án đúng!`
              : "Chọn nghĩa tiếng Việt đúng của từ trên:"}
          </p>

          <div className="vq-options-grid">
            {(prompt.myOptions || []).map((opt, idx) => (
              <button
                key={`${prompt.index}-${opt.itemId}-${idx}`}
                type="button"
                className="vq-option-btn"
                disabled={submittingIdx === prompt.index}
                onClick={() => handleAnswer(opt.itemId)}
              >
                <span className="vq-option-btn__num">{idx + 1}</span>
                <span>{opt.meaning}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="vq-alert">Đang đồng bộ câu hỏi của đội…</div>
      )}
    </div>
  );
}
