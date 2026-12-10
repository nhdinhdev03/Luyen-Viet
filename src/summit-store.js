/**
 * Summit 2 Learning Data & Spaced-Repetition Store
 * - Strictly separates content (Units, Exams) from learner state (SRS, Writing Drafts/Versions, Exam Sessions).
 * - All progress is keyed by stable IDs so updating/re-importing Units never wipes progress or drafts.
 * - Genuine multi-session SRS: "mastered" requires recall + typing + cloze + own sentence across sessions.
 */

import { SEED_UNITS, SEED_EXAMS } from "./data/summit-seed.js";

export const SUMMIT_KEYS = {
  CUSTOM_UNITS: "vocaquill_summit_custom_units",
  CUSTOM_EXAMS: "vocaquill_summit_custom_exams",
  SRS_MAP: "vocaquill_summit_srs",
  WRITING_MAP: "vocaquill_summit_writing",
  EXAM_ACTIVE: "vocaquill_summit_exam_active",
  EXAM_HISTORY: "vocaquill_summit_exam_history",
  WEAK_QUESTIONS: "vocaquill_summit_weak_questions",
  LAST_ACTIVITY: "vocaquill_summit_last_activity",
};

const DAY_MS = 86400000;
const SESSION_ID = `${new Date().toISOString().slice(0, 10)}#${Math.floor(Date.now() / 600000)}`;

const listeners = new Set();

const store = {
  customUnits: [],
  customExams: [],
  srsMap: {}, // { [vocabId]: SrsRecord }
  writingMap: {}, // { [promptId]: WritingRecord }
  examHistory: [], // [{ id, examId, title, mode, scorePct, correctCount, totalObjective, wrongQuestionIds, completedAt }]
  activeExamSession: null, // In-progress timed exam saved across reloads
  weakQuestionIds: [], // Stable question IDs the user missed or queued
  lastActivity: null, // { type: 'vocab'|'writing'|'exam'|'unit', unitId, targetId, label, updatedAt }
  lastStorageError: "",
};

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (store.lastStorageError) {
      store.lastStorageError = "";
    }
    return true;
  } catch (err) {
    store.lastStorageError =
      "Không thể lưu tiến độ vào bộ nhớ trình duyệt (bộ nhớ đầy hoặc chế độ riêng tư). Hãy tải tệp sao lưu ở mục Đồng bộ.";
    console.warn("Summit store write error:", err);
    return false;
  }
}

function notify() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch (e) {
      console.error(e);
    }
  });
}

export function subscribeSummitStore(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function initSummitStore() {
  reloadSummitStore(false);
}

export function reloadSummitStore(shouldNotify = true) {
  const units = safeReadJson(SUMMIT_KEYS.CUSTOM_UNITS, []);
  store.customUnits = Array.isArray(units) ? units : [];

  const exams = safeReadJson(SUMMIT_KEYS.CUSTOM_EXAMS, []);
  store.customExams = Array.isArray(exams) ? exams : [];

  const srs = safeReadJson(SUMMIT_KEYS.SRS_MAP, {});
  store.srsMap = srs && typeof srs === "object" && !Array.isArray(srs) ? srs : {};

  const writing = safeReadJson(SUMMIT_KEYS.WRITING_MAP, {});
  store.writingMap = writing && typeof writing === "object" && !Array.isArray(writing) ? writing : {};

  const hist = safeReadJson(SUMMIT_KEYS.EXAM_HISTORY, []);
  store.examHistory = Array.isArray(hist) ? hist : [];

  const activeExam = safeReadJson(SUMMIT_KEYS.EXAM_ACTIVE, null);
  store.activeExamSession = activeExam && typeof activeExam === "object" ? activeExam : null;

  const weakQs = safeReadJson(SUMMIT_KEYS.WEAK_QUESTIONS, []);
  store.weakQuestionIds = Array.isArray(weakQs) ? weakQs : [];

  const lastAct = safeReadJson(SUMMIT_KEYS.LAST_ACTIVITY, null);
  store.lastActivity = lastAct && typeof lastAct === "object" ? lastAct : null;

  if (shouldNotify) notify();
}

export function getStorageError() {
  return store.lastStorageError;
}

/* ---------------- Content Accessors (Merged Seed + Imported by Stable ID) ---------------- */
export function getAllUnits() {
  const byId = new Map();
  SEED_UNITS.forEach((u) => byId.set(u.id, u));
  store.customUnits.forEach((u) => byId.set(u.id, u));
  return Array.from(byId.values());
}

export function getUnitById(unitId) {
  return getAllUnits().find((u) => u.id === unitId) || null;
}

export function getAllVocabItems() {
  const list = [];
  getAllUnits().forEach((unit) => {
    (unit.vocab || []).forEach((item) => {
      list.push({
        ...item,
        unitId: item.unitId || unit.id,
        unitCode: unit.code || unit.title,
        unitIsSample: Boolean(unit.isSample),
      });
    });
  });
  return list;
}

export function getVocabById(itemId) {
  return getAllVocabItems().find((v) => v.id === itemId) || null;
}

export function getAllWritingPrompts() {
  const list = [];
  getAllUnits().forEach((unit) => {
    (unit.writingPrompts || []).forEach((p) => {
      list.push({
        ...p,
        unitId: p.unitId || unit.id,
        unitCode: unit.code || unit.title,
        unitIsSample: Boolean(unit.isSample),
      });
    });
  });
  return list;
}

export function getWritingPromptById(promptId) {
  return getAllWritingPrompts().find((p) => p.id === promptId) || null;
}

export function getAllExams() {
  const byId = new Map();
  SEED_EXAMS.forEach((ex) => byId.set(ex.id, ex));
  store.customExams.forEach((ex) => byId.set(ex.id, ex));
  return Array.from(byId.values());
}

export function getAllQuestions() {
  const map = new Map();
  getAllExams().forEach((ex) => {
    (ex.questions || []).forEach((q) => {
      // Strictly skip audio-less listening questions
      if (q.type === "listening" && !isValidAudioUrl(q.audioUrl)) return;
      map.set(q.id, { ...q, examId: ex.id, examTitle: ex.title, examOriginLabel: ex.originLabel });
    });
  });
  return Array.from(map.values());
}

export function isValidAudioUrl(url) {
  return typeof url === "string" && /^(https?:\/\/|data:audio\/|\.?\/)/i.test(url.trim());
}

/* ---------------- SRS Engine (Spaced Repetition + True Multi-Session Mastery) ---------------- */
export function getSrsRecord(itemId) {
  const rec = store.srsMap[itemId];
  if (!rec) {
    return {
      itemId,
      status: "new", // 'new' | 'learning' | 'review' | 'mastered'
      intervalDays: 0,
      ease: 2.3,
      repetitions: 0,
      lapses: 0,
      wrongCount: 0,
      correctCount: 0,
      dueAt: null,
      lastReviewedAt: null,
      sessionKeys: [],
      stages: {
        card: false,
        meaning: false,
        type: false,
        cloze: false,
        sentence: false,
      },
      userSentences: [],
      lastErrorNote: "",
    };
  }
  return {
    ...rec,
    stages: {
      card: false,
      meaning: false,
      type: false,
      cloze: false,
      sentence: false,
      ...(rec.stages || {}),
    },
    sessionKeys: Array.isArray(rec.sessionKeys) ? rec.sessionKeys : [],
    userSentences: Array.isArray(rec.userSentences) ? rec.userSentences : [],
  };
}

export function computeMasteryStatus(rec) {
  const stages = rec.stages || {};
  const usedInContext = Boolean(stages.sentence || (rec.userSentences && rec.userSentences.length > 0));
  const coreStagesDone = Boolean(stages.meaning && stages.type && stages.cloze && usedInContext);
  const multiSession = (rec.sessionKeys || []).length >= 2;

  // Strict rule: "Đã nắm" ONLY after recalling & using correctly across multiple sessions
  if (coreStagesDone && rec.repetitions >= 3 && multiSession) {
    return "mastered";
  }
  if (rec.repetitions >= 2 && rec.intervalDays >= 1) {
    return "review";
  }
  if (
    rec.correctCount > 0 ||
    rec.wrongCount > 0 ||
    Object.values(stages).some(Boolean)
  ) {
    return "learning";
  }
  return "new";
}

export function isSrsDue(rec, nowMs = Date.now()) {
  if (!rec || !rec.dueAt) return false;
  return rec.dueAt <= nowMs;
}

export function isSrsDueWithinDays(rec, days, nowMs = Date.now()) {
  if (!rec || !rec.dueAt) return false;
  return rec.dueAt <= nowMs + days * DAY_MS;
}

export function getDueVocabItems(nowMs = Date.now()) {
  return getAllVocabItems().filter((item) => {
    const rec = getSrsRecord(item.id);
    return isSrsDue(rec, nowMs);
  });
}

export function getWeakVocabItems() {
  return getAllVocabItems()
    .filter((item) => {
      const rec = getSrsRecord(item.id);
      return rec.wrongCount > 0 || rec.lapses > 0;
    })
    .sort((a, b) => {
      const ra = getSrsRecord(a.id);
      const rb = getSrsRecord(b.id);
      return rb.wrongCount + rb.lapses * 2 - (ra.wrongCount + ra.lapses * 2);
    });
}

export function markVocabStageSeen(itemId, stageKey) {
  const rec = getSrsRecord(itemId);
  rec.stages[stageKey] = true;
  if (!rec.dueAt) {
    rec.dueAt = Date.now();
  }
  rec.status = computeMasteryStatus(rec);
  store.srsMap[itemId] = rec;
  safeWriteJson(SUMMIT_KEYS.SRS_MAP, store.srsMap);
  notify();
  return rec;
}

export function recordSrsReview(itemId, isCorrect, stageKey = "meaning") {
  const rec = getSrsRecord(itemId);
  const now = Date.now();
  const todayStr = new Date(now).toISOString().slice(0, 10);

  if (stageKey && stageKey in rec.stages) {
    if (isCorrect) rec.stages[stageKey] = true;
  }

  rec.lastReviewedAt = now;

  if (isCorrect) {
    rec.correctCount++;
    rec.repetitions++;
    rec.ease = Math.min(2.8, Number((rec.ease + 0.08).toFixed(2)));

    // Record distinct study session/day
    const sessionMarker = `${todayStr}#${SESSION_ID}`;
    if (!rec.sessionKeys.includes(sessionMarker)) {
      rec.sessionKeys = [...rec.sessionKeys.slice(-9), sessionMarker];
    }

    // Progressive spacing intervals: 1d -> 3d -> 7d -> interval * ease
    if (rec.repetitions === 1) {
      rec.intervalDays = 1;
    } else if (rec.repetitions === 2) {
      rec.intervalDays = 3;
    } else if (rec.repetitions === 3) {
      rec.intervalDays = 7;
    } else {
      rec.intervalDays = Math.min(45, Math.round(rec.intervalDays * rec.ease));
    }

    // Keep item due soon if core stages aren't finished yet, otherwise schedule spaced interval
    const coreDone = rec.stages.meaning && rec.stages.type && rec.stages.cloze;
    rec.dueAt = coreDone ? now + rec.intervalDays * DAY_MS : now + 4 * 3600000;
  } else {
    rec.wrongCount++;
    rec.lapses++;
    rec.repetitions = 0;
    rec.intervalDays = 0;
    rec.ease = Math.max(1.3, Number((rec.ease - 0.22).toFixed(2)));
    // Wrong answer -> review much sooner (immediately due in queue!)
    rec.dueAt = now;
  }

  rec.status = computeMasteryStatus(rec);
  store.srsMap[itemId] = rec;
  safeWriteJson(SUMMIT_KEYS.SRS_MAP, store.srsMap);

  const item = getVocabById(itemId);
  if (item) {
    setLastActivity({
      type: "vocab",
      unitId: item.unitId,
      targetId: item.id,
      label: `Vocabulary Master · ${item.term}`,
    });
  }

  notify();
  return rec;
}

export function saveUserVocabSentence(itemId, sentenceText) {
  const clean = String(sentenceText || "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const rec = getSrsRecord(itemId);
  rec.stages.sentence = true;
  rec.userSentences = [
    { text: clean, createdAt: Date.now() },
    ...rec.userSentences.filter((s) => s.text !== clean),
  ].slice(0, 8);
  const now = Date.now();
  const marker = `${new Date(now).toISOString().slice(0, 10)}#${SESSION_ID}`;
  if (!rec.sessionKeys.includes(marker)) {
    rec.sessionKeys = [...rec.sessionKeys.slice(-9), marker];
  }
  if (!rec.dueAt) rec.dueAt = now + DAY_MS;
  rec.status = computeMasteryStatus(rec);
  store.srsMap[itemId] = rec;
  safeWriteJson(SUMMIT_KEYS.SRS_MAP, store.srsMap);
  notify();
  return rec;
}

export function requeueVocabFromError(itemId, note = "Sai trong bài luyện đề") {
  const rec = getSrsRecord(itemId);
  rec.wrongCount++;
  rec.lapses++;
  rec.repetitions = Math.min(rec.repetitions, 1);
  rec.intervalDays = 0;
  rec.dueAt = Date.now();
  rec.lastErrorNote = note;
  rec.status = computeMasteryStatus(rec);
  store.srsMap[itemId] = rec;
  safeWriteJson(SUMMIT_KEYS.SRS_MAP, store.srsMap);
  notify();
  return rec;
}

/* ---------------- Adaptive Difficulty Calculator (A2–B1 -> B1 -> B1+–B2) ---------------- */
export function getAdaptiveDifficultyState() {
  const allVocab = getAllVocabItems();
  const total = allVocab.length || 1;
  let mastered = 0;
  let practiced = 0;
  let totalRight = 0;
  let totalAll = 0;

  allVocab.forEach((v) => {
    const r = getSrsRecord(v.id);
    if (r.status === "mastered") mastered++;
    if (r.status !== "new") practiced++;
    totalRight += r.correctCount;
    totalAll += r.correctCount + r.wrongCount;
  });

  const vocabAcc = totalAll ? Math.round((totalRight / totalAll) * 100) : 0;
  const recentExam = store.examHistory[0];
  const examAcc = recentExam ? recentExam.scorePct : 0;

  if ((mastered / total >= 0.6 && vocabAcc >= 80) || examAcc >= 85) {
    return {
      tier: "B1+–B2",
      code: "b2",
      label: "Mức tăng cường B1+–B2",
      hintVi: "Bạn đã nắm vững nền tảng — ưu tiên hiển thị câu ví dụ học thuật mức B1+–B2.",
      vocabAcc,
      mastered,
      total,
    };
  }
  if ((practiced / total >= 0.35 && vocabAcc >= 70) || examAcc >= 65) {
    return {
      tier: "B1",
      code: "b1",
      label: "Mức trung cấp B1",
      hintVi: "Độ chính xác đang tốt — kết hợp ví dụ A2–B1 và mở rộng cụm từ B1+.",
      vocabAcc,
      mastered,
      total,
    };
  }
  return {
    tier: "A2–B1",
    code: "a2b1",
    label: "Mức khởi đầu A2–B1",
    hintVi: "Ưu tiên hướng dẫn tiếng Việt rõ ràng và ví dụ tiếng Anh đơn giản A2–B1.",
    vocabAcc,
    mastered,
    total,
  };
}

/* ---------------- Writing Studio Persistence (Drafts, Outline, Rubric, Versions) ---------------- */
export function getWritingRecord(promptId) {
  const prompt = getWritingPromptById(promptId);
  const existing = store.writingMap[promptId];
  const defaultTarget = prompt?.defaultWordTarget || "150-200";
  if (!existing) {
    return {
      promptId,
      step: 1, // 1..5
      wordTarget: defaultTarget,
      analysisChecked: {},
      outline: {},
      draftText: "",
      revisionText: "",
      sampleUnlocked: false,
      rubricScores: { task: 0, structure: 0, vocab: 0, grammar: 0 },
      checklistChecked: {},
      versions: [], // [{ id, label, text, wordCount, savedAt }]
      updatedAt: null,
    };
  }
  return {
    step: 1,
    wordTarget: defaultTarget,
    analysisChecked: {},
    outline: {},
    draftText: "",
    revisionText: "",
    sampleUnlocked: false,
    rubricScores: { task: 0, structure: 0, vocab: 0, grammar: 0 },
    checklistChecked: {},
    versions: [],
    updatedAt: null,
    ...existing,
  };
}

export function saveWritingRecord(promptId, patch) {
  const current = getWritingRecord(promptId);
  const next = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };
  store.writingMap[promptId] = next;
  safeWriteJson(SUMMIT_KEYS.WRITING_MAP, store.writingMap);

  const prompt = getWritingPromptById(promptId);
  if (prompt) {
    setLastActivity({
      type: "writing",
      unitId: prompt.unitId,
      targetId: promptId,
      label: `Writing · ${prompt.titleVi}`,
    });
  }

  notify();
  return next;
}

export function saveWritingVersionSnapshot(promptId, text, customLabel = "") {
  const clean = String(text || "").trim();
  if (!clean) return null;
  const rec = getWritingRecord(promptId);
  const wordCount = countEnglishWords(clean);
  const nextNum = rec.versions.length + 1;
  const snapshot = {
    id: `ver-${Date.now()}`,
    label: customLabel || `Phiên bản ${nextNum}`,
    text: clean,
    wordCount,
    savedAt: Date.now(),
  };
  const nextVersions = [...rec.versions, snapshot].slice(-12);
  return saveWritingRecord(promptId, { versions: nextVersions });
}

export function getLatestWritingDraftSummary() {
  const entries = Object.values(store.writingMap).filter(
    (w) => w && (w.draftText?.trim() || w.revisionText?.trim() || (w.versions && w.versions.length))
  );
  if (!entries.length) return null;
  entries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const latest = entries[0];
  const prompt = getWritingPromptById(latest.promptId);
  if (!prompt) return null;
  const activeText = latest.revisionText?.trim() || latest.draftText || "";
  return {
    prompt,
    record: latest,
    wordCount: countEnglishWords(activeText),
    versionCount: latest.versions?.length || 0,
  };
}

export function countEnglishWords(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/* ---------------- Exam & Review Persistence ---------------- */
export function getActiveExamSession() {
  return store.activeExamSession;
}

export function saveActiveExamSession(sessionObj) {
  store.activeExamSession = sessionObj;
  safeWriteJson(SUMMIT_KEYS.EXAM_ACTIVE, sessionObj);
  notify();
}

export function clearActiveExamSession() {
  store.activeExamSession = null;
  try {
    localStorage.removeItem(SUMMIT_KEYS.EXAM_ACTIVE);
  } catch {}
  notify();
}

export function getExamHistory() {
  return store.examHistory;
}

export function recordExamResult(result) {
  store.examHistory = [result, ...store.examHistory].slice(0, 20);
  safeWriteJson(SUMMIT_KEYS.EXAM_HISTORY, store.examHistory);

  if (Array.isArray(result.wrongQuestionIds) && result.wrongQuestionIds.length) {
    const set = new Set([...store.weakQuestionIds, ...result.wrongQuestionIds]);
    store.weakQuestionIds = Array.from(set);
    safeWriteJson(SUMMIT_KEYS.WEAK_QUESTIONS, store.weakQuestionIds);
  }

  setLastActivity({
    type: "exam",
    unitId: result.unitId || null,
    targetId: result.examId || null,
    label: `Luyện đề · ${result.title} (${result.scorePct}%)`,
  });

  notify();
}

export function getWeakQuestionIds() {
  return store.weakQuestionIds;
}

export function addWeakQuestionId(qId) {
  if (!qId) return;
  if (!store.weakQuestionIds.includes(qId)) {
    store.weakQuestionIds = [...store.weakQuestionIds, qId];
    safeWriteJson(SUMMIT_KEYS.WEAK_QUESTIONS, store.weakQuestionIds);
    notify();
  }
}

export function removeWeakQuestionId(qId) {
  if (!qId) return;
  const next = store.weakQuestionIds.filter((id) => id !== qId);
  if (next.length !== store.weakQuestionIds.length) {
    store.weakQuestionIds = next;
    safeWriteJson(SUMMIT_KEYS.WEAK_QUESTIONS, store.weakQuestionIds);
    notify();
  }
}

/* ---------------- Last Activity ---------------- */
export function getLastActivity() {
  return store.lastActivity;
}

export function setLastActivity(act) {
  store.lastActivity = { ...act, updatedAt: Date.now() };
  safeWriteJson(SUMMIT_KEYS.LAST_ACTIVITY, store.lastActivity);
}

/* ---------------- JSON Importers (Units & Exams with Validation & Stable IDs) ---------------- */
export function importUnitsFromJson(rawJsonText) {
  const parsed = JSON.parse(String(rawJsonText || ""));
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.units)
      ? parsed.units
      : [parsed];

  const imported = [];
  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object" || (!raw.title && !raw.code)) {
      throw new Error(`Unit #${idx + 1} thiếu trường 'title' hoặc 'code'.`);
    }
    const unitId = String(raw.id || `unit-custom-${Date.now()}-${idx}`).trim();
    const lessons = Array.isArray(raw.lessons)
      ? raw.lessons.map((l, lIdx) => ({
          id: String(l.id || `${unitId}-les-${lIdx + 1}`),
          code: String(l.code || `Lesson ${lIdx + 1}`),
          title: String(l.title || `Bài học ${lIdx + 1}`),
          goalVi: String(l.goalVi || ""),
          source: String(l.source || raw.source || "Tài liệu bạn nhập"),
          note: String(l.note || ""),
        }))
      : [];

    const defaultLessonId = lessons[0]?.id || `${unitId}-les-1`;

    const vocab = Array.isArray(raw.vocab)
      ? raw.vocab
          .filter((v) => v && v.term && v.meaningVi)
          .map((v, vIdx) => ({
            id: String(v.id || `${unitId}-voc-${vIdx + 1}`),
            unitId,
            lessonId: String(v.lessonId || defaultLessonId),
            term: String(v.term).trim(),
            pos: String(v.pos || "phrase").trim(),
            meaningVi: String(v.meaningVi).trim(),
            collocations: Array.isArray(v.collocations) ? v.collocations.map(String) : [],
            exampleA2B1: String(v.exampleA2B1 || v.example || "").trim(),
            exampleA2B1Vi: String(v.exampleA2B1Vi || v.exampleVi || "").trim(),
            exampleB2: String(v.exampleB2 || "").trim(),
            exampleB2Vi: String(v.exampleB2Vi || "").trim(),
            clozeSentence: String(v.clozeSentence || "").trim(),
            clozeAnswer: String(v.clozeAnswer || v.term).trim(),
            clozeAccepted: Array.isArray(v.clozeAccepted) ? v.clozeAccepted.map(String) : undefined,
            difficulty: String(v.difficulty || "A2-B1"),
            source: String(v.source || raw.source || "Tài liệu bạn nhập"),
            note: String(v.note || ""),
          }))
      : [];

    const grammar = Array.isArray(raw.grammar)
      ? raw.grammar
          .filter((g) => g && g.title)
          .map((g, gIdx) => ({
            id: String(g.id || `${unitId}-gram-${gIdx + 1}`),
            unitId,
            lessonId: String(g.lessonId || defaultLessonId),
            title: String(g.title).trim(),
            formula: String(g.formula || "").trim(),
            explanationVi: String(g.explanationVi || "").trim(),
            commonMistake: String(g.commonMistake || "").trim(),
            correctForm: String(g.correctForm || "").trim(),
            exampleA2B1: String(g.exampleA2B1 || "").trim(),
            exampleB2: String(g.exampleB2 || "").trim(),
            source: String(g.source || raw.source || "Tài liệu bạn nhập"),
            note: String(g.note || ""),
          }))
      : [];

    const writingPrompts = Array.isArray(raw.writingPrompts)
      ? raw.writingPrompts
          .filter((w) => w && (w.promptEn || w.titleVi))
          .map((w, wIdx) => ({
            id: String(w.id || `${unitId}-wr-${wIdx + 1}`),
            unitId,
            lessonId: String(w.lessonId || defaultLessonId),
            type: ["opinion", "pros_cons", "experience"].includes(w.type) ? w.type : "opinion",
            typeLabel: String(w.typeLabel || "Bài viết tự nhập"),
            titleVi: String(w.titleVi || w.promptEn.slice(0, 60)),
            promptEn: String(w.promptEn || ""),
            promptVi: String(w.promptVi || ""),
            defaultWordTarget: w.defaultWordTarget === "250" ? "250" : "150-200",
            analysisQuestionsVi: Array.isArray(w.analysisQuestionsVi) ? w.analysisQuestionsVi : [],
            outlineFields: Array.isArray(w.outlineFields) && w.outlineFields.length ? w.outlineFields : null,
            suggestedVocabIds: Array.isArray(w.suggestedVocabIds) ? w.suggestedVocabIds : vocab.slice(0, 5).map((v) => v.id),
            sampleEssay: String(w.sampleEssay || ""),
            sampleNotesVi: Array.isArray(w.sampleNotesVi) ? w.sampleNotesVi : [],
            checklist: Array.isArray(w.checklist) ? w.checklist : [],
            source: String(w.source || raw.source || "Tài liệu bạn nhập"),
            note: String(w.note || ""),
          }))
      : [];

    imported.push({
      id: unitId,
      code: String(raw.code || `Unit ${idx + 1}`),
      title: String(raw.title || raw.code),
      titleEn: String(raw.titleEn || ""),
      level: String(raw.level || "B1"),
      isSample: Boolean(raw.isSample),
      originLabel: raw.isSample ? "Bài mẫu" : "Tài liệu bạn nhập",
      source: String(raw.source || "Tài liệu bạn nhập qua JSON"),
      note: String(raw.note || ""),
      lessons,
      vocab,
      grammar,
      writingPrompts,
    });
  });

  if (!imported.length) throw new Error("Không tìm thấy Unit hợp lệ trong JSON.");

  const byId = new Map(store.customUnits.map((u) => [u.id, u]));
  imported.forEach((u) => byId.set(u.id, u));
  store.customUnits = Array.from(byId.values());
  safeWriteJson(SUMMIT_KEYS.CUSTOM_UNITS, store.customUnits);
  notify();
  return imported;
}

export function deleteCustomUnit(unitId) {
  store.customUnits = store.customUnits.filter((u) => u.id !== unitId);
  safeWriteJson(SUMMIT_KEYS.CUSTOM_UNITS, store.customUnits);
  notify();
}

export function importExamFromJson(rawJsonText) {
  const parsed = JSON.parse(String(rawJsonText || ""));
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.exams)
      ? parsed.exams
      : [parsed];

  const imported = [];
  let skippedAudioLess = 0;

  list.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.questions) || !raw.questions.length) {
      throw new Error(`Đề #${idx + 1} cần có mảng 'questions' không rỗng.`);
    }
    const examId = String(raw.id || `exam-custom-${Date.now()}-${idx}`).trim();
    const validQuestions = [];

    raw.questions.forEach((q, qIdx) => {
      if (!q || !q.prompt) return;
      if (q.type === "listening" && !isValidAudioUrl(q.audioUrl)) {
        skippedAudioLess++;
        return;
      }
      validQuestions.push({
        id: String(q.id || `${examId}-q-${qIdx + 1}`),
        unitId: String(q.unitId || raw.unitId || "unit-sample-01"),
        lessonId: q.lessonId ? String(q.lessonId) : undefined,
        relatedVocabIds: Array.isArray(q.relatedVocabIds) ? q.relatedVocabIds : [],
        relatedGrammarId: q.relatedGrammarId ? String(q.relatedGrammarId) : undefined,
        type: ["mcq", "fill", "error_correction", "reading", "writing", "listening"].includes(q.type)
          ? q.type
          : "mcq",
        prompt: String(q.prompt),
        passageTitle: q.passageTitle ? String(q.passageTitle) : undefined,
        passage: q.passage ? String(q.passage) : undefined,
        brokenSentence: q.brokenSentence ? String(q.brokenSentence) : undefined,
        audioUrl: isValidAudioUrl(q.audioUrl) ? String(q.audioUrl) : undefined,
        options: Array.isArray(q.options) ? q.options.map(String) : undefined,
        answer: q.answer ? String(q.answer) : "",
        acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers.map(String) : undefined,
        referenceAnswer: q.referenceAnswer ? String(q.referenceAnswer) : undefined,
        explanationVi: String(q.explanationVi || "Xem lại bài học tương ứng trong Unit."),
        source: String(q.source || raw.source || "Đề bạn nhập"),
      });
    });

    if (!validQuestions.length) {
      throw new Error(`Đề #${idx + 1} không còn câu hợp lệ sau khi kiểm tra.`);
    }

    imported.push({
      id: examId,
      unitId: String(raw.unitId || "unit-sample-01"),
      title: String(raw.title || `Đề tự nhập ${idx + 1}`),
      origin: "custom",
      originLabel: "Đề bạn nhập",
      durationMinutes: Math.max(5, Math.min(180, Number(raw.durationMinutes) || 30)),
      source: String(raw.source || "Đề bạn nhập qua JSON"),
      note: String(raw.note || ""),
      questions: validQuestions,
    });
  });

  const byId = new Map(store.customExams.map((e) => [e.id, e]));
  imported.forEach((e) => byId.set(e.id, e));
  store.customExams = Array.from(byId.values());
  safeWriteJson(SUMMIT_KEYS.CUSTOM_EXAMS, store.customExams);
  notify();
  return { imported, skippedAudioLess };
}

export function deleteCustomExam(examId) {
  store.customExams = store.customExams.filter((e) => e.id !== examId);
  safeWriteJson(SUMMIT_KEYS.CUSTOM_EXAMS, store.customExams);
  notify();
}

/* ---------------- Cross-Device Sync Snapshot & Restore Helpers ---------------- */
export function exportSummitSyncBundle() {
  return {
    customUnits: store.customUnits,
    customExams: store.customExams,
    srsMap: store.srsMap,
    writingMap: store.writingMap,
    examHistory: store.examHistory,
    activeExamSession: store.activeExamSession,
    weakQuestionIds: store.weakQuestionIds,
    lastActivity: store.lastActivity,
  };
}

export function importSummitSyncBundle(bundle, replaceMode = false) {
  if (!bundle || typeof bundle !== "object") return;

  if (Array.isArray(bundle.customUnits)) {
    if (replaceMode) {
      store.customUnits = bundle.customUnits;
    } else {
      const m = new Map(store.customUnits.map((u) => [u.id, u]));
      bundle.customUnits.forEach((u) => {
        if (u && u.id) m.set(u.id, u);
      });
      store.customUnits = Array.from(m.values());
    }
    safeWriteJson(SUMMIT_KEYS.CUSTOM_UNITS, store.customUnits);
  }

  if (Array.isArray(bundle.customExams)) {
    if (replaceMode) {
      store.customExams = bundle.customExams;
    } else {
      const m = new Map(store.customExams.map((e) => [e.id, e]));
      bundle.customExams.forEach((e) => {
        if (e && e.id) m.set(e.id, e);
      });
      store.customExams = Array.from(m.values());
    }
    safeWriteJson(SUMMIT_KEYS.CUSTOM_EXAMS, store.customExams);
  }

  if (bundle.srsMap && typeof bundle.srsMap === "object") {
    store.srsMap = replaceMode ? { ...bundle.srsMap } : { ...store.srsMap, ...bundle.srsMap };
    safeWriteJson(SUMMIT_KEYS.SRS_MAP, store.srsMap);
  }

  if (bundle.writingMap && typeof bundle.writingMap === "object") {
    store.writingMap = replaceMode
      ? { ...bundle.writingMap }
      : { ...store.writingMap, ...bundle.writingMap };
    safeWriteJson(SUMMIT_KEYS.WRITING_MAP, store.writingMap);
  }

  if (Array.isArray(bundle.examHistory)) {
    store.examHistory = replaceMode
      ? bundle.examHistory
      : [...bundle.examHistory, ...store.examHistory].slice(0, 20);
    safeWriteJson(SUMMIT_KEYS.EXAM_HISTORY, store.examHistory);
  }

  if (Array.isArray(bundle.weakQuestionIds)) {
    store.weakQuestionIds = replaceMode
      ? bundle.weakQuestionIds
      : Array.from(new Set([...store.weakQuestionIds, ...bundle.weakQuestionIds]));
    safeWriteJson(SUMMIT_KEYS.WEAK_QUESTIONS, store.weakQuestionIds);
  }

  notify();
}
