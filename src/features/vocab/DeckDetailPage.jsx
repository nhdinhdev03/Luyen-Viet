import React, { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ENT503_DECK_ID, ENT503_DECK_TITLE } from "../../data/summit-ent503.js";
import { useApp } from "../../context/AppContext.jsx";
import { useAudio } from "../../context/AudioContext.jsx";
import { useHighlightContext } from "../../context/HighlightTranslateContext.jsx";
import { IconCross, IconMode, IconSearch, IconSpeaker } from "../../components/Icons.jsx";
import { MULTIPLAYER_MODES, SOLO_MODES, getModeMeta } from "../../lib/modes.js";
import {
  countSummitTotal,
  filterVocabItems,
  formatSummitScopeTitle,
  getSummitItemsByScope,
} from "../../lib/search.js";
import {
  computeVocabScopeMetrics,
  getSessionProgressSummary,
  hydrateResumeSession,
} from "../../lib/study-engine.js";
import { STORAGE_KEYS, writeRaw } from "../../lib/storage.js";
import { ImportDeckModal } from "./ImportDeckModal.jsx";

const VocabTermRow = memo(function VocabTermRow({ item, isWrong, onSpeak }) {
  return (
    <div className="vq-term-row">
      <div className="vq-term-row__main">
        <span className="vq-term-row__en" lang="en">
          {item.term}
        </span>
        {item.ipa ? <span className="vq-term-row__ipa">{item.ipa}</span> : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
          {item.pos ? <span className="vq-term-row__pos">{item.pos}</span> : null}
          {isWrong ? <span className="vq-badge vq-badge--warn">Cần ôn</span> : null}
        </div>
      </div>
      <div className="vq-term-row__vi">{item.meaning}</div>
      <div className="vq-term-row__ex" lang="en">
        {item.example || ""}
      </div>
      <div className="vq-term-row__audio">
        <button
          type="button"
          className="vq-btn vq-btn--icon"
          aria-label={`Nghe phát âm ${item.term}`}
          title={`Nghe phát âm ${item.term}`}
          onClick={() => onSpeak(item.term)}
        >
          <IconSpeaker />
        </button>
      </div>
    </div>
  );
});

export function DeckDetailPage() {
  const { deckId: rawDeckId } = useParams();
  const deckId = rawDeckId ? decodeURIComponent(rawDeckId) : ENT503_DECK_ID;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    ent503Units,
    personalDecks,
    ent503Scope,
    updateEnt503Scope,
    vocabProgress,
    setActiveStudySession,
    vocabUi,
    setVocabUi,
    showToast,
  } = useApp();
  const { speakText } = useAudio();

  const query = vocabUi.query || "";
  const deferredQuery = useDeferredValue(query);
  const [importOpen, setImportOpen] = useState(false);
  const searchInputRef = useRef(null);

  const isSummit = deckId === ENT503_DECK_ID;
  const personalDeck = useMemo(
    () => (isSummit ? null : personalDecks.find((d) => d.id === deckId) || null),
    [isSummit, personalDecks, deckId]
  );

  const summitTotal = useMemo(() => countSummitTotal(ent503Units), [ent503Units]);

  // Restore scroll position when returning from a study session
  useEffect(() => {
    const savedY = vocabUi.scrollY || 0;
    if (savedY > 0) {
      requestAnimationFrame(() => window.scrollTo(0, savedY));
    }
    const onScroll = () => {
      setVocabUi((prev) => ({ ...prev, scrollY: window.scrollY }));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Resolve Unit & Lesson for Summit (URL params override saved scope)
  const resolvedUnitId = useMemo(() => {
    if (!isSummit) return "ALL";
    const fromUrl = searchParams.get("unit");
    if (fromUrl && ent503Units.some((u) => u.id === fromUrl)) return fromUrl;
    if (ent503Scope.unitId && ent503Units.some((u) => u.id === ent503Scope.unitId)) {
      return ent503Scope.unitId;
    }
    return ent503Units[0]?.id || "u01";
  }, [isSummit, searchParams, ent503Units, ent503Scope.unitId]);

  const currentUnit = useMemo(
    () => (isSummit ? ent503Units.find((u) => u.id === resolvedUnitId) || ent503Units[0] : null),
    [isSummit, ent503Units, resolvedUnitId]
  );

  const resolvedSectionId = useMemo(() => {
    if (!isSummit || !currentUnit) return "ALL";
    const fromUrl = searchParams.get("section");
    if (fromUrl === "ALL") return "ALL";
    if (fromUrl && currentUnit.sections.some((s) => s.id === fromUrl)) return fromUrl;
    if (
      ent503Scope.unitId === currentUnit.id &&
      (ent503Scope.sectionId === "ALL" ||
        currentUnit.sections.some((s) => s.id === ent503Scope.sectionId))
    ) {
      return ent503Scope.sectionId;
    }
    return "ALL";
  }, [isSummit, currentUnit, searchParams, ent503Scope]);

  useEffect(() => {
    writeRaw(STORAGE_KEYS.VOCAB_LAST_DECK, deckId);
  }, [deckId]);

  // Active resume session card (if any unfinished study session exists)
  const validResume = useMemo(() => {
    const raw = vocabProgress.activeSession;
    if (!raw || raw.completed) return null;
    const pool =
      raw.deckId === ENT503_DECK_ID
        ? getSummitItemsByScope(ent503Units, raw.unitId || "ALL", raw.sectionId || "ALL")
        : personalDecks.find((d) => d.id === raw.deckId)?.items || [];
    const hydrated = hydrateResumeSession(raw, pool);
    if (!hydrated) return null;
    return {
      session: hydrated,
      progress: getSessionProgressSummary(hydrated),
      modeMeta: getModeMeta(hydrated.mode),
    };
  }, [vocabProgress.activeSession, ent503Units, personalDecks]);

  const scopeItems = useMemo(() => {
    if (isSummit) {
      return getSummitItemsByScope(ent503Units, resolvedUnitId, resolvedSectionId);
    }
    return personalDeck ? personalDeck.items : [];
  }, [isSummit, ent503Units, resolvedUnitId, resolvedSectionId, personalDeck]);

  const filteredItems = useMemo(
    () => filterVocabItems(scopeItems, deferredQuery),
    [scopeItems, deferredQuery]
  );

  const scopeTitle = useMemo(() => {
    if (!isSummit) return personalDeck?.title || "Bộ từ cá nhân";
    return formatSummitScopeTitle(ent503Units, resolvedUnitId, resolvedSectionId, ENT503_DECK_TITLE);
  }, [isSummit, personalDeck, ent503Units, resolvedUnitId, resolvedSectionId]);

  const scopeMetrics = useMemo(
    () => computeVocabScopeMetrics(vocabProgress, deckId, scopeItems),
    [vocabProgress, deckId, scopeItems]
  );
  const wrongIdsInScope = scopeMetrics.wrongIds;
  const wrongIdSet = useMemo(() => new Set(wrongIdsInScope), [wrongIdsInScope]);

  useHighlightContext({
    unitId: isSummit && resolvedUnitId !== "ALL" ? resolvedUnitId : "",
    unitTitle: currentUnit?.displayTitle || "",
    readingTitle: scopeTitle,
    resetKey: `${deckId}:${resolvedUnitId}:${resolvedSectionId}`,
  });

  if (!isSummit && !personalDeck) {
    return (
      <div className="vq-stack vq-view-enter">
        <div className="vq-scope-card">
          <h1>Không tìm thấy bộ từ này</h1>
          <p style={{ color: "var(--vq-muted)" }}>
            Bộ từ cá nhân có thể đã bị xóa hoặc chưa được đồng bộ trên thiết bị này.
          </p>
          <div>
            <Link to="/vocab" className="vq-btn vq-btn--primary">
              Mở giáo trình {ENT503_DECK_TITLE}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSelectUnit = (nextUnitId) => {
    updateEnt503Scope({ unitId: nextUnitId, sectionId: "ALL" });
    setSearchParams({ unit: nextUnitId, section: "ALL" }, { replace: true });
  };

  const handleSelectSection = (nextSecId) => {
    updateEnt503Scope({ unitId: resolvedUnitId, sectionId: nextSecId });
    setSearchParams({ unit: resolvedUnitId, section: nextSecId }, { replace: true });
  };

  const buildStudyLink = (modeId, extra = {}) => {
    const params = new URLSearchParams();
    if (isSummit) {
      params.set("unit", resolvedUnitId);
      params.set("section", resolvedSectionId);
    }
    Object.entries(extra).forEach(([k, v]) => params.set(k, v));
    const qs = params.toString();
    return `/vocab/${encodeURIComponent(deckId)}/study/${modeId}${qs ? `?${qs}` : ""}`;
  };

  const buildRoomLink = (gameType) => {
    const params = new URLSearchParams();
    if (isSummit) {
      params.set("unit", resolvedUnitId);
      params.set("section", resolvedSectionId);
    }
    const qs = params.toString();
    return `/vocab/${encodeURIComponent(deckId)}/room/${gameType}${qs ? `?${qs}` : ""}`;
  };

  const buildResumeUrl = (sess) => {
    const params = new URLSearchParams();
    if (sess.unitId && sess.unitId !== "ALL") params.set("unit", sess.unitId);
    if (sess.sectionId && sess.sectionId !== "ALL") params.set("section", sess.sectionId);
    params.set("resume", "1");
    if (sess.isReviewWrong) params.set("review", "wrong");
    return `/vocab/${encodeURIComponent(sess.deckId)}/study/${sess.mode}?${params.toString()}`;
  };

  const pct = scopeMetrics.percent;

  return (
    <div className="vq-stack vq-view-enter">
      {/* Compact Direct Deck Bar (no 2-step intermediary page!) */}
      <div className="vq-deck-bar">
        <div className="vq-deck-bar__pills" role="navigation" aria-label="Chuyển nhanh bộ từ">
          <Link
            to="/vocab"
            className={`vq-chip ${isSummit ? "is-active" : ""}`}
            aria-current={isSummit ? "page" : undefined}
          >
            <span>{ENT503_DECK_TITLE}</span>
            <span className="vq-chip__cnt">{summitTotal}</span>
          </Link>
          {personalDecks.map((d) => (
            <Link
              key={d.id}
              to={`/vocab/${encodeURIComponent(d.id)}`}
              className={`vq-chip ${deckId === d.id ? "is-active" : ""}`}
              aria-current={deckId === d.id ? "page" : undefined}
            >
              <span>{d.title}</span>
              <span className="vq-chip__cnt">{d.items.length}</span>
            </Link>
          ))}
        </div>

        <div className="vq-deck-bar__actions">
          {wrongIdsInScope.length > 0 ? (
            <Link
              to={buildStudyLink("learn", { review: "wrong" })}
              className="vq-btn vq-btn--soft"
            >
              Ôn {wrongIdsInScope.length} từ sai
            </Link>
          ) : null}
          <button
            type="button"
            className="vq-btn"
            onClick={() => setImportOpen(true)}
          >
            {isSummit ? "+ Tạo / Quản lý bộ" : "Sửa / xóa bộ"}
          </button>
        </div>
      </div>

      {/* Continue Unfinished Session Banner (only shown when a real session is in progress) */}
      {validResume ? (
        <section className="vq-resume-card" aria-label="Học tiếp phiên đang dở">
          <div className="vq-resume-card__info">
            <span className="vq-kicker">Học tiếp phiên đang dở</span>
            <h2>{validResume.session.scopeTitle}</h2>
            <div className="vq-resume-card__meta">
              <span className="vq-badge vq-badge--accent">
                {validResume.modeMeta?.name || validResume.session.mode}
              </span>
              {validResume.session.isReviewWrong ? (
                <span className="vq-badge vq-badge--warn">Ôn từ sai</span>
              ) : null}
              <span>
                Đã xong {validResume.progress?.done || 0}/{validResume.progress?.total || 0} mục (
                {validResume.progress?.pct || 0}%)
              </span>
            </div>
          </div>
          <div className="vq-resume-card__actions">
            <Link to={buildResumeUrl(validResume.session)} className="vq-btn vq-btn--primary">
              Học tiếp ngay →
            </Link>
            <button
              type="button"
              className="vq-btn vq-btn--ghost"
              onClick={() => {
                setActiveStudySession(null);
                showToast("Đã đóng thông báo học tiếp.");
              }}
            >
              Đóng
            </button>
          </div>
        </section>
      ) : null}

      {/* Scope Card: Title + Progress + Unit/Lesson Filter */}
      <section className="vq-scope-card" aria-label="Phạm vi học hiện tại">
        <div className="vq-scope-card__head">
          <div>
            <span className="vq-kicker">
              {isSummit ? ENT503_DECK_TITLE : "Bộ từ cá nhân"}
            </span>
            <h1>{scopeTitle}</h1>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="vq-badge vq-badge--accent">
              Đã luyện {scopeMetrics.practiced}/{scopeMetrics.total} ({pct}%)
            </span>
            {scopeMetrics.mastered > 0 ? (
              <span className="vq-badge vq-badge--ok">Đã nhớ {scopeMetrics.mastered}</span>
            ) : null}
            {scopeMetrics.wrong > 0 ? (
              <span className="vq-badge vq-badge--warn">Cần ôn {scopeMetrics.wrong}</span>
            ) : null}
          </div>
        </div>

        <div className="vq-progress">
          <div className="vq-progress__fill" style={{ width: `${pct}%` }} />
        </div>

        {isSummit && currentUnit ? (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <label
                htmlFor="deck-unit-select"
                style={{ fontSize: 13.5, fontWeight: 600, color: "var(--vq-muted)" }}
              >
                Chọn Unit:
              </label>
              <select
                id="deck-unit-select"
                className="vq-select"
                style={{ flex: "1 1 260px", width: "auto" }}
                value={currentUnit.id}
                onChange={(e) => handleSelectUnit(e.target.value)}
              >
                {ent503Units.map((u) => {
                  const cnt = u.sections.reduce((acc, s) => acc + s.items.length, 0);
                  return (
                    <option key={u.id} value={u.id}>
                      {u.displayTitle}
                      {u.titleVi ? ` — ${u.titleVi}` : ""} ({cnt} mục)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="vq-chips-wrap" role="group" aria-label="Chọn Lesson trong Unit">
              <button
                type="button"
                className={`vq-chip ${resolvedSectionId === "ALL" ? "is-active" : ""}`}
                aria-pressed={resolvedSectionId === "ALL"}
                onClick={() => handleSelectSection("ALL")}
              >
                <span>Ôn cả Unit</span>
                <span className="vq-chip__cnt">
                  {currentUnit.sections.reduce((acc, s) => acc + s.items.length, 0)}
                </span>
              </button>
              {currentUnit.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className={`vq-chip ${resolvedSectionId === sec.id ? "is-active" : ""}`}
                  aria-pressed={resolvedSectionId === sec.id}
                  onClick={() => handleSelectSection(sec.id)}
                >
                  <span>{sec.label}</span>
                  <span className="vq-chip__cnt">{sec.items.length}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </section>

      {/* Group 1: 3 Solo Study Modes */}
      <section className="vq-mode-section" aria-labelledby="solo-modes-heading">
        <div className="vq-mode-section__head">
          <h2 id="solo-modes-heading">Ôn tập tự học</h2>
        </div>
        <div className="vq-mode-grid">
          {SOLO_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-mode={m.id}
              className="vq-mode-card"
              disabled={!scopeItems.length}
              onClick={() => {
                if (!scopeItems.length) {
                  showToast("Phạm vi đang chọn chưa có mục từ nào.");
                  return;
                }
                navigate(buildStudyLink(m.id));
              }}
            >
              <span className="vq-mode-card__icon">
                <IconMode mode={m.id} />
              </span>
              <span className="vq-mode-card__body">
                <strong>{m.name}</strong>
                <span>{m.shortDesc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Group 2: 3 Multiplayer Room Modes */}
      <section className="vq-mode-section" aria-labelledby="mp-modes-heading">
        <div className="vq-mode-section__head">
          <h2 id="mp-modes-heading">Trò chơi nhiều người</h2>
          <Link to="/room/join" className="vq-btn vq-btn--sm vq-btn--soft">
            Tham gia phòng bằng mã →
          </Link>
        </div>
        <div className="vq-mode-grid">
          {MULTIPLAYER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-mode={m.id}
              className="vq-mode-card"
              onClick={() => navigate(buildRoomLink(m.id))}
            >
              <span className="vq-mode-card__icon">
                <IconMode mode={m.id} />
              </span>
              <span className="vq-mode-card__body">
                <strong>{m.name}</strong>
                <span>{m.shortDesc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Term List with Diacritic-Insensitive Search */}
      <section className="vq-terms-panel" aria-label="Danh sách từ trong phạm vi đang chọn">
        <div className="vq-terms-panel__head">
          <h2>
            Thuật ngữ trong phạm vi này ({filteredItems.length}/{scopeItems.length})
          </h2>

          <div className="vq-search-wrap" style={{ flex: "0 1 320px", width: "100%" }}>
            <IconSearch />
            <input
              ref={searchInputRef}
              type="search"
              className="vq-input"
              value={query}
              onChange={(e) => setVocabUi((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="Tìm từ, từ loại hoặc nghĩa (không dấu)…"
              aria-label="Tìm kiếm thuật ngữ trong phạm vi này"
            />
            {query ? (
              <button
                type="button"
                className="vq-search-wrap__clear"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setVocabUi((prev) => ({ ...prev, query: "" }));
                  searchInputRef.current?.focus();
                }}
              >
                <IconCross size={15} />
              </button>
            ) : null}
          </div>
        </div>

        {!filteredItems.length ? (
          <div
            style={{
              padding: 24,
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
            }}
          >
            <p style={{ color: "var(--vq-muted)" }}>
              Không tìm thấy mục từ nào khớp với «{query}».
            </p>
            <button
              type="button"
              className="vq-btn vq-btn--soft"
              onClick={() => {
                setVocabUi((prev) => ({ ...prev, query: "" }));
                searchInputRef.current?.focus();
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <div className="vq-term-list">
            {filteredItems.map((it) => (
              <VocabTermRow
                key={it.id}
                item={it}
                isWrong={wrongIdSet.has(it.id)}
                onSpeak={speakText}
              />
            ))}
          </div>
        )}
      </section>

      {importOpen ? (
        <ImportDeckModal
          open={importOpen}
          initialEditDeck={isSummit ? null : personalDeck}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
    </div>
  );
}
