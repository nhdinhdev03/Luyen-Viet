import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../context/AppContext.jsx";
import { READING_PASSAGES } from "../../data/reading-ent503.js";
import { LISTENING_EXERCISES } from "../../data/listening-ent503.js";
import {
  STORAGE_KEYS,
  loadComprehensionProgress,
  loadResumeActivity,
  loadWritingDrafts,
  readJson,
} from "../../lib/storage.js";
import {
  computeAllUnitsProgress,
  computeGeneralWritingItems,
  resolveTopResumeCard,
} from "../../lib/progress-engine.js";
import { IconCheck, IconChevron } from "../../components/Icons.jsx";

function loadLiveProgressSnapshot() {
  return {
    readingProgress: loadComprehensionProgress(STORAGE_KEYS.READING_PROGRESS),
    listeningProgress: loadComprehensionProgress(STORAGE_KEYS.LISTENING_PROGRESS),
    essayProgress: readJson(STORAGE_KEYS.ESSAY_PROGRESS, {}),
    writingDrafts: loadWritingDrafts(),
    resumeActivity: loadResumeActivity(),
  };
}

export default function ProgressPage() {
  const { ent503Units, ent503Scope, essays, vocabProgress, storageRevision } = useApp();

  const [snapshot, setSnapshot] = useState(loadLiveProgressSnapshot);

  // Refresh snapshot after same-tab Sync/Backup import, window focus, or cross-tab storage event
  useEffect(() => {
    setSnapshot(loadLiveProgressSnapshot());
  }, [storageRevision]);

  useEffect(() => {
    const syncNow = () => setSnapshot(loadLiveProgressSnapshot());
    window.addEventListener("focus", syncNow);
    window.addEventListener("storage", syncNow);
    return () => {
      window.removeEventListener("focus", syncNow);
      window.removeEventListener("storage", syncNow);
    };
  }, []);

  const progressModel = useMemo(
    () =>
      computeAllUnitsProgress(ent503Units, {
        readingPassages: READING_PASSAGES,
        listeningExercises: LISTENING_EXERCISES,
        vocabProgress,
        readingProgress: snapshot.readingProgress,
        listeningProgress: snapshot.listeningProgress,
        essays,
        essayProgress: snapshot.essayProgress,
        writingDrafts: snapshot.writingDrafts,
        fallbackUnitId: ent503Scope?.unitId || "u01",
      }),
    [ent503Units, vocabProgress, snapshot, essays, ent503Scope]
  );

  const topResume = useMemo(
    () =>
      resolveTopResumeCard({
        resumeActivity: snapshot.resumeActivity,
        units: ent503Units,
        readingPassages: READING_PASSAGES,
        listeningExercises: LISTENING_EXERCISES,
        vocabProgress,
        readingProgress: snapshot.readingProgress,
        listeningProgress: snapshot.listeningProgress,
        essays,
        essayProgress: snapshot.essayProgress,
        writingDrafts: snapshot.writingDrafts,
      }),
    [snapshot, ent503Units, vocabProgress, essays]
  );

  const generalWritingItems = useMemo(
    () =>
      computeGeneralWritingItems({
        essays,
        essayProgress: snapshot.essayProgress,
        writingDrafts: snapshot.writingDrafts,
      }),
    [essays, snapshot.essayProgress, snapshot.writingDrafts]
  );

  // Default expand the most recently studied Unit
  const [expandedUnits, setExpandedUnits] = useState(() => ({
    [progressModel.mostRecentUnitId]: true,
  }));
  // Track which skill rows inside each Unit are expanded (`${unitId}:${skillKey}`)
  const [expandedSkills, setExpandedSkills] = useState({});

  const toggleUnit = (unitId) => {
    setExpandedUnits((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const toggleSkill = (unitId, skillKey) => {
    const k = `${unitId}:${skillKey}`;
    setExpandedSkills((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  return (
    <div className="vq-prog-shell vq-view-enter">
      {/* Top Resume Card — ONLY shown when a real unfinished activity exists */}
      {topResume ? (
        <section className="vq-resume-card vq-prog-resume" aria-label="Học tiếp hoạt động đang dở">
          <div className="vq-resume-card__info">
            <span className="vq-kicker">Học tiếp vị trí đang dở</span>
            <h2 className="vq-prog-resume__headline">{topResume.headline}</h2>
            <p className="vq-prog-resume__sub">{topResume.subtitle}</p>
          </div>
          <div className="vq-resume-card__actions">
            <Link to={topResume.url} className="vq-btn vq-btn--primary">
              {topResume.ctaLabel} →
            </Link>
          </div>
        </section>
      ) : null}

      {/* Overall Summary Header + Concise Formula Note */}
      <section className="vq-prog-overview" aria-label="Tổng quan tiến độ Summit 2 – ENT503">
        <div className="vq-prog-overview__top">
          <div>
            <span className="vq-kicker">Summit 2 – ENT503 · Unit 1–10</span>
            <h1>Tiến độ học tập</h1>
          </div>
          <div className="vq-prog-overview__metrics">
            <span className="vq-badge vq-badge--accent">
              {progressModel.overall.completedActivities}/{progressModel.overall.totalActivities}{" "}
              hoạt động hoàn thành
            </span>
            <strong className="vq-prog-overview__pct">{progressModel.overall.percent}%</strong>
          </div>
        </div>

        <div className="vq-progress" aria-hidden="true">
          <div
            className="vq-progress__fill"
            style={{ width: `${progressModel.overall.percent}%` }}
          />
        </div>

        <p className="vq-prog-note">
          Cách tính: mỗi bộ từ theo Lesson và mỗi bài Đọc, Nghe, Viết là 1 hoạt động. Tiến độ Unit
          là trung bình tiến độ các hoạt động có nội dung; kỹ năng chưa có bài và các lượt ôn lại
          không cộng vào mẫu số.
        </p>
      </section>

      {/* Unit 1–10 Accordion List */}
      <section className="vq-prog-units" aria-label="Danh sách tiến độ theo từng Unit">
        {progressModel.units.map((u) => {
          const isOpen = Boolean(expandedUnits[u.id]);
          const isRecent = u.id === progressModel.mostRecentUnitId;
          const { vocab, reading, listening, writing } = u.skills;

          return (
            <article
              key={u.id}
              data-unit-id={u.id}
              className={`vq-unit-card ${isOpen ? "is-open" : ""}`}
            >
              {/* Unit Header Toggle */}
              <button
                type="button"
                className="vq-unit-card__head"
                aria-expanded={isOpen}
                aria-controls={`unit-panel-${u.id}`}
                onClick={() => toggleUnit(u.id)}
              >
                <div className="vq-unit-card__title-col">
                  <span className="vq-unit-card__chev">
                    <IconChevron open={isOpen} size={17} />
                  </span>
                  <div className="vq-unit-card__names">
                    <div className="vq-unit-card__name-row">
                      <h2>{u.displayTitle}</h2>
                      {isRecent ? <span className="vq-badge vq-badge--accent">Gần nhất</span> : null}
                      {u.totalWrongCount > 0 ? (
                        <span className="vq-badge vq-badge--warn">
                          {u.totalWrongCount} mục cần ôn
                        </span>
                      ) : null}
                    </div>
                    {u.titleVi ? <span className="vq-unit-card__vi">{u.titleVi}</span> : null}
                  </div>
                </div>

                <div className="vq-unit-card__stats">
                  <div className="vq-unit-card__numbers">
                    <span className="vq-unit-card__count">
                      {u.completedActivities}/{u.totalActivities} hoạt động
                    </span>
                    <strong className="vq-unit-card__pct">{u.percent}%</strong>
                  </div>
                  <div className="vq-progress vq-unit-card__bar" aria-hidden="true">
                    <div className="vq-progress__fill" style={{ width: `${u.percent}%` }} />
                  </div>
                </div>
              </button>

              {/* Expanded Unit Body: 4 Skill Rows (Desktop compact table / Mobile single-column list) */}
              {isOpen ? (
                <div id={`unit-panel-${u.id}`} className="vq-unit-card__body">
                  <div className="vq-skill-table-head" aria-hidden="true">
                    <span>Kỹ năng</span>
                    <span>Hoàn thành &amp; chi tiết</span>
                    <span>Tiến độ</span>
                    <span>Thao tác</span>
                  </div>

                  {/* Row 1: Từ vựng */}
                  <SkillRowBlock
                    unitId={u.id}
                    skillKey="vocab"
                    label={vocab.label}
                    hasContent={vocab.hasContent}
                    expanded={Boolean(expandedSkills[`${u.id}:vocab`])}
                    onToggle={() => toggleSkill(u.id, "vocab")}
                    summaryMain={`${vocab.practicedItems}/${vocab.totalItems} mục đã luyện (${vocab.completedActivities}/${vocab.totalActivities} Lesson)`}
                    badges={[
                      vocab.masteredItems > 0 ? (
                        <span key="m" className="vq-badge vq-badge--ok">
                          Đã nhớ {vocab.masteredItems}
                        </span>
                      ) : null,
                      vocab.wrongCount > 0 ? (
                        <span key="w" className="vq-badge vq-badge--warn">
                          Cần ôn {vocab.wrongCount}
                        </span>
                      ) : null,
                      vocab.activeResume ? (
                        <span key="r" className="vq-badge vq-badge--accent">
                          Đang dở · {vocab.activeResume.activePositionLabel || vocab.activeResume.positionLabel}
                        </span>
                      ) : null,
                    ]}
                    percent={vocab.percent}
                    actions={
                      <>
                        {vocab.activeResume ? (
                          <Link
                            to={vocab.activeResume.resumeUrl || vocab.activeResume.url}
                            className="vq-btn vq-btn--sm vq-btn--primary"
                          >
                            Học tiếp
                          </Link>
                        ) : vocab.practicedItems > 0 ? (
                          <Link to={vocab.reviewUrl} className="vq-btn vq-btn--sm">
                            Ôn lại
                          </Link>
                        ) : (
                          <Link to={vocab.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                            Bắt đầu
                          </Link>
                        )}
                        {vocab.wrongCount > 0 ? (
                          <Link to={vocab.reviewWrongUrl} className="vq-btn vq-btn--sm vq-btn--soft">
                            Ôn {vocab.wrongCount} mục cần ôn
                          </Link>
                        ) : null}
                      </>
                    }
                  >
                    <div className="vq-sublist">
                      {vocab.lessons.map((les) => (
                        <div key={les.id} className="vq-subrow">
                          <div className="vq-subrow__info">
                            <div className="vq-subrow__title">
                              {les.completed ? <IconCheck size={15} /> : null}
                              <span>{les.label}</span>
                            </div>
                            <div className="vq-subrow__meta">
                              <span>
                                {les.practiced}/{les.total} mục đã luyện · {les.percent}%
                              </span>
                              {les.mastered > 0 ? (
                                <span className="vq-badge vq-badge--ok">Đã nhớ {les.mastered}</span>
                              ) : null}
                              {les.wrong > 0 ? (
                                <span className="vq-badge vq-badge--warn">Cần ôn {les.wrong}</span>
                              ) : null}
                              {les.hasActiveSession ? (
                                <span className="vq-badge vq-badge--accent">
                                  {les.activePositionLabel}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="vq-subrow__actions">
                            {les.hasActiveSession ? (
                              <Link to={les.resumeUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Học tiếp
                              </Link>
                            ) : les.status === "not_started" ? (
                              <Link to={les.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Bắt đầu
                              </Link>
                            ) : (
                              <>
                                {!les.completed ? (
                                  <Link to={les.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                    Học tiếp
                                  </Link>
                                ) : null}
                                <Link to={les.reviewUrl} className="vq-btn vq-btn--sm">
                                  Ôn lại
                                </Link>
                              </>
                            )}
                            {les.wrong > 0 ? (
                              <Link
                                to={les.reviewWrongUrl}
                                className="vq-btn vq-btn--sm vq-btn--soft"
                              >
                                Ôn {les.wrong} mục cần ôn
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </SkillRowBlock>

                  {/* Row 2: Đọc */}
                  <SkillRowBlock
                    unitId={u.id}
                    skillKey="reading"
                    label={reading.label}
                    hasContent={reading.hasContent}
                    expanded={Boolean(expandedSkills[`${u.id}:reading`])}
                    onToggle={() => toggleSkill(u.id, "reading")}
                    summaryMain={
                      reading.hasContent
                        ? `${reading.completedCount}/${reading.totalCount} bài hoàn thành`
                        : "Chưa có bài"
                    }
                    badges={[
                      reading.inProgressItem ? (
                        <span key="p" className="vq-badge vq-badge--accent">
                          Đang làm · Bài {reading.inProgressItem.number} ·{" "}
                          {reading.inProgressItem.positionLabel}
                        </span>
                      ) : null,
                      reading.wrongCount > 0 ? (
                        <span key="w" className="vq-badge vq-badge--warn">
                          {reading.wrongCount} câu sai
                        </span>
                      ) : null,
                    ]}
                    percent={reading.percent}
                    actions={
                      reading.hasContent ? (
                        <>
                          {reading.inProgressItem ? (
                            <Link
                              to={reading.inProgressItem.resumeUrl}
                              className="vq-btn vq-btn--sm vq-btn--primary"
                            >
                              Học tiếp
                            </Link>
                          ) : reading.completedCount === 0 ? (
                            <Link to={reading.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                              Bắt đầu
                            </Link>
                          ) : (
                            <>
                              {!reading.allCompleted ? (
                                <Link
                                  to={
                                    reading.items.find((x) => !x.completed)?.startUrl ||
                                    reading.startUrl
                                  }
                                  className="vq-btn vq-btn--sm vq-btn--primary"
                                >
                                  Bắt đầu tiếp
                                </Link>
                              ) : null}
                              <Link to={reading.reviewUrl} className="vq-btn vq-btn--sm">
                                Ôn lại
                              </Link>
                            </>
                          )}
                          {reading.wrongCount > 0 ? (
                            <Link
                              to={reading.reviewWrongUrl}
                              className="vq-btn vq-btn--sm vq-btn--soft"
                            >
                              Ôn {reading.wrongCount} mục cần ôn
                            </Link>
                          ) : null}
                        </>
                      ) : null
                    }
                  >
                    <div className="vq-sublist">
                      {reading.items.map((item) => (
                        <div key={item.id} className="vq-subrow">
                          <div className="vq-subrow__info">
                            <div className="vq-subrow__title">
                              {item.completed ? <IconCheck size={15} /> : null}
                              <span>
                                Bài {item.number} · {item.title}
                              </span>
                            </div>
                            <div className="vq-subrow__meta">
                              <span>{item.lessonTag}</span>
                              {item.hasDraft ? (
                                <span className="vq-badge vq-badge--accent">
                                  Đang làm · {item.positionLabel}
                                </span>
                              ) : null}
                              {item.completed && item.accuracyPct !== null ? (
                                <span
                                  className={`vq-badge ${
                                    item.wrongCount === 0 ? "vq-badge--ok" : "vq-badge--warn"
                                  }`}
                                >
                                  Chính xác {item.accuracyPct}%
                                </span>
                              ) : null}
                              {item.wrongCount > 0 ? (
                                <span className="vq-badge vq-badge--warn">
                                  {item.wrongCount} câu sai
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="vq-subrow__actions">
                            {item.hasDraft ? (
                              <Link to={item.resumeUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Học tiếp
                              </Link>
                            ) : item.completed ? (
                              <Link to={item.reviewUrl} className="vq-btn vq-btn--sm">
                                Ôn lại
                              </Link>
                            ) : (
                              <Link to={item.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Bắt đầu
                              </Link>
                            )}
                            {item.wrongCount > 0 ? (
                              <Link
                                to={item.reviewWrongUrl}
                                className="vq-btn vq-btn--sm vq-btn--soft"
                              >
                                Ôn {item.wrongCount} mục cần ôn
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </SkillRowBlock>

                  {/* Row 3: Nghe */}
                  <SkillRowBlock
                    unitId={u.id}
                    skillKey="listening"
                    label={listening.label}
                    hasContent={listening.hasContent}
                    expanded={Boolean(expandedSkills[`${u.id}:listening`])}
                    onToggle={() => toggleSkill(u.id, "listening")}
                    summaryMain={
                      listening.hasContent
                        ? `${listening.completedCount}/${listening.totalCount} bài hoàn thành`
                        : "Chưa có bài"
                    }
                    badges={[
                      listening.inProgressItem ? (
                        <span key="p" className="vq-badge vq-badge--accent">
                          Đang nghe · Bài {listening.inProgressItem.number} ·{" "}
                          {listening.inProgressItem.positionLabel}
                        </span>
                      ) : null,
                      listening.wrongCount > 0 ? (
                        <span key="w" className="vq-badge vq-badge--warn">
                          {listening.wrongCount} câu sai
                        </span>
                      ) : null,
                    ]}
                    percent={listening.percent}
                    actions={
                      listening.hasContent ? (
                        <>
                          {listening.inProgressItem ? (
                            <Link
                              to={listening.inProgressItem.resumeUrl}
                              className="vq-btn vq-btn--sm vq-btn--primary"
                            >
                              Học tiếp
                            </Link>
                          ) : listening.completedCount === 0 ? (
                            <Link
                              to={listening.startUrl}
                              className="vq-btn vq-btn--sm vq-btn--primary"
                            >
                              Bắt đầu
                            </Link>
                          ) : (
                            <>
                              {!listening.allCompleted ? (
                                <Link
                                  to={
                                    listening.items.find((x) => !x.completed)?.startUrl ||
                                    listening.startUrl
                                  }
                                  className="vq-btn vq-btn--sm vq-btn--primary"
                                >
                                  Bắt đầu tiếp
                                </Link>
                              ) : null}
                              <Link to={listening.reviewUrl} className="vq-btn vq-btn--sm">
                                Ôn lại
                              </Link>
                            </>
                          )}
                          {listening.wrongCount > 0 ? (
                            <Link
                              to={listening.reviewWrongUrl}
                              className="vq-btn vq-btn--sm vq-btn--soft"
                            >
                              Ôn {listening.wrongCount} mục cần ôn
                            </Link>
                          ) : null}
                        </>
                      ) : null
                    }
                  >
                    <div className="vq-sublist">
                      {listening.items.map((item) => (
                        <div key={item.id} className="vq-subrow">
                          <div className="vq-subrow__info">
                            <div className="vq-subrow__title">
                              {item.completed ? <IconCheck size={15} /> : null}
                              <span>
                                Bài {item.number} · {item.title}
                              </span>
                            </div>
                            <div className="vq-subrow__meta">
                              <span>{item.lessonTag}</span>
                              {item.hasDraft ? (
                                <span className="vq-badge vq-badge--accent">
                                  Đang nghe · {item.positionLabel}
                                </span>
                              ) : null}
                              {item.completed && item.accuracyPct !== null ? (
                                <span
                                  className={`vq-badge ${
                                    item.wrongCount === 0 ? "vq-badge--ok" : "vq-badge--warn"
                                  }`}
                                >
                                  Chính xác {item.accuracyPct}%
                                </span>
                              ) : null}
                              {item.wrongCount > 0 ? (
                                <span className="vq-badge vq-badge--warn">
                                  {item.wrongCount} câu sai
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="vq-subrow__actions">
                            {item.hasDraft ? (
                              <Link to={item.resumeUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Học tiếp
                              </Link>
                            ) : item.completed ? (
                              <Link to={item.reviewUrl} className="vq-btn vq-btn--sm">
                                Ôn lại
                              </Link>
                            ) : (
                              <Link to={item.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                Bắt đầu
                              </Link>
                            )}
                            {item.wrongCount > 0 ? (
                              <Link
                                to={item.reviewWrongUrl}
                                className="vq-btn vq-btn--sm vq-btn--soft"
                              >
                                Ôn {item.wrongCount} mục cần ôn
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </SkillRowBlock>

                  {/* Row 4: Viết */}
                  <SkillRowBlock
                    unitId={u.id}
                    skillKey="writing"
                    label={writing.label}
                    hasContent={writing.hasContent}
                    expanded={Boolean(expandedSkills[`${u.id}:writing`])}
                    onToggle={() => toggleSkill(u.id, "writing")}
                    summaryMain={
                      writing.hasContent
                        ? `${writing.completedCount}/${writing.totalCount} bài hoàn thành`
                        : "Chưa có bài"
                    }
                    badges={[
                      !writing.hasContent ? (
                        <span key="empty" className="vq-badge">
                          Không tính vào mẫu số
                        </span>
                      ) : null,
                      writing.inProgressItem ? (
                        <span key="wprog" className="vq-badge vq-badge--accent">
                          Đang viết · {writing.inProgressItem.positionLabel}
                        </span>
                      ) : null,
                    ]}
                    percent={writing.percent}
                    actions={
                      writing.hasContent ? (
                        <>
                          {writing.inProgressItem ? (
                            <Link
                              to={writing.inProgressItem.resumeUrl}
                              className="vq-btn vq-btn--sm vq-btn--primary"
                            >
                              Viết tiếp
                            </Link>
                          ) : writing.completedCount > 0 ? (
                            <Link
                              to={
                                writing.items.find((x) => x.completed)?.reviewUrl || writing.addUrl
                              }
                              className="vq-btn vq-btn--sm"
                            >
                              Ôn lại
                            </Link>
                          ) : (
                            <Link
                              to={writing.items[0]?.startUrl || writing.addUrl}
                              className="vq-btn vq-btn--sm vq-btn--primary"
                            >
                              Bắt đầu
                            </Link>
                          )}
                          <Link to={writing.addUrl} className="vq-btn vq-btn--sm vq-btn--ghost">
                            + Bài mới
                          </Link>
                        </>
                      ) : (
                        <Link to={writing.addUrl} className="vq-btn vq-btn--sm">
                          + Thêm bài viết
                        </Link>
                      )
                    }
                  >
                    {writing.hasContent ? (
                      <div className="vq-sublist">
                        {writing.items.map((w) => (
                          <div key={w.id} className="vq-subrow">
                            <div className="vq-subrow__info">
                              <div className="vq-subrow__title">
                                {w.completed ? <IconCheck size={15} /> : null}
                                <span>{w.title}</span>
                              </div>
                              <div className="vq-subrow__meta">
                                {w.status === "in_progress" ? (
                                  <span className="vq-badge vq-badge--accent">
                                    Đang viết · {w.positionLabel}
                                  </span>
                                ) : w.completed ? (
                                  <span className="vq-badge vq-badge--ok">Hoàn thành</span>
                                ) : (
                                  <span>Chưa gõ · {w.totalSentences} câu</span>
                                )}
                              </div>
                            </div>
                            <div className="vq-subrow__actions">
                              {w.status === "in_progress" ? (
                                <Link to={w.resumeUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                  Viết tiếp
                                </Link>
                              ) : w.completed ? (
                                <Link to={w.reviewUrl} className="vq-btn vq-btn--sm">
                                  Ôn lại
                                </Link>
                              ) : (
                                <Link to={w.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                                  Bắt đầu
                                </Link>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="vq-sublist-empty">
                        <span>
                          Chưa có bài viết gắn với Unit này (không tính vào % tiến độ của Unit).
                        </span>
                        <Link to={writing.addUrl} className="vq-btn vq-btn--sm">
                          + Tạo bài viết cho {u.displayTitle}
                        </Link>
                      </div>
                    )}
                  </SkillRowBlock>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {/* Optional General Essays section (only shown when user has essays/drafts not attached to a Unit) */}
      {generalWritingItems.length > 0 ? (
        <section className="vq-prog-general" aria-label="Bài viết cá nhân ngoài giáo trình">
          <div className="vq-prog-general__head">
            <div>
              <span className="vq-kicker">Gõ essay cá nhân</span>
              <h2>Bài viết không gắn Unit ({generalWritingItems.length})</h2>
            </div>
            <Link to="/essay?draft=1" className="vq-btn vq-btn--sm">
              + Thêm bài viết
            </Link>
          </div>
          <div className="vq-sublist">
            {generalWritingItems.map((w) => (
              <div key={w.id} className="vq-subrow">
                <div className="vq-subrow__info">
                  <div className="vq-subrow__title">
                    {w.completed ? <IconCheck size={15} /> : null}
                    <span>{w.title}</span>
                  </div>
                  <div className="vq-subrow__meta">
                    {w.status === "in_progress" ? (
                      <span className="vq-badge vq-badge--accent">
                        Đang viết · {w.positionLabel}
                      </span>
                    ) : w.completed ? (
                      <span className="vq-badge vq-badge--ok">Hoàn thành</span>
                    ) : (
                      <span>Chưa gõ · {w.totalSentences} câu</span>
                    )}
                  </div>
                </div>
                <div className="vq-subrow__actions">
                  {w.status === "in_progress" ? (
                    <Link to={w.resumeUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                      Viết tiếp
                    </Link>
                  ) : w.completed ? (
                    <Link to={w.reviewUrl} className="vq-btn vq-btn--sm">
                      Ôn lại
                    </Link>
                  ) : (
                    <Link to={w.startUrl} className="vq-btn vq-btn--sm vq-btn--primary">
                      Bắt đầu
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SkillRowBlock({
  unitId,
  skillKey,
  label,
  hasContent,
  expanded,
  onToggle,
  summaryMain,
  badges = [],
  percent,
  actions,
  children,
}) {
  const cleanBadges = badges.filter(Boolean);
  return (
    <div
      className={`vq-skill-row-wrap ${!hasContent ? "is-empty-skill" : ""}`}
      data-skill={skillKey}
    >
      <div className="vq-skill-row">
        <button
          type="button"
          className="vq-skill-row__toggle"
          aria-expanded={expanded}
          aria-controls={`skill-${unitId}-${skillKey}`}
          onClick={onToggle}
        >
          <IconChevron open={expanded} size={15} />
          <strong>{label}</strong>
        </button>

        <button
          type="button"
          className="vq-skill-row__detail-btn"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className="vq-skill-row__summary">{summaryMain}</span>
          {cleanBadges.length > 0 ? (
            <span className="vq-skill-row__badges">{cleanBadges}</span>
          ) : null}
        </button>

        <div className="vq-skill-row__progress">
          {hasContent ? (
            <>
              <div className="vq-progress" aria-hidden="true">
                <div className="vq-progress__fill" style={{ width: `${percent}%` }} />
              </div>
              <strong className="vq-skill-row__pct">{percent}%</strong>
            </>
          ) : (
            <span className="vq-skill-row__na">—</span>
          )}
        </div>

        <div className="vq-skill-row__actions">{actions}</div>
      </div>

      {expanded ? (
        <div id={`skill-${unitId}-${skillKey}`} className="vq-skill-row__drawer">
          {children}
        </div>
      ) : null}
    </div>
  );
}
