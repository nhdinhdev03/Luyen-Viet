/**
 * Vocaquill 120FPS Typing & Memorization Studio Engine
 * - Strict single-character hint engine (NEVER reveals whole words; advance only on correct input)
 * - Zero built-in sample essays: user enters, edits, translates, and deletes their own essays
 * - Pure GPU compositor updates (translate3d & scaleX, zero layout thrashing)
 * - Scoped keyboard handling & mobile/IME synchronized input
 * - Leak-free O(1) selection-to-speech & live background word meaning lookup for custom essays
 */

const STORAGE_ESSAYS_KEY = "essay_practice_list";
const STORAGE_LAST_ESSAY_KEY = "vocaquill_last_essay_id";
const STORAGE_WORD_DICT_KEY = "vocaquill_word_dict_cache";
const LEGACY_SAMPLE_IDS = new Set(["default-1", "default-2"]);

const CORE_DICTIONARY = {
  // Pronouns & determiners
  i: "tôi",
  me: "tôi",
  my: "của tôi",
  myself: "chính mình",
  we: "chúng tôi",
  us: "chúng tôi",
  our: "của chúng tôi",
  ours: "của chúng tôi",
  you: "bạn",
  your: "của bạn",
  yours: "của bạn",
  he: "anh ấy",
  him: "anh ấy",
  his: "của anh ấy",
  she: "cô ấy",
  her: "của cô ấy",
  hers: "của cô ấy",
  it: "nó",
  its: "của nó",
  they: "họ",
  them: "họ",
  their: "của họ",
  theirs: "của họ",
  a: "một",
  an: "một",
  the: "mạo từ xác định",
  this: "này / điều này",
  that: "đó / mà",
  these: "những thứ này",
  those: "những thứ đó",
  all: "tất cả",
  some: "một số",
  any: "bất kỳ",
  many: "nhiều",
  much: "nhiều",
  few: "ít",
  little: "ít, nhỏ",
  several: "một vài",
  various: "nhiều loại khác nhau",
  each: "mỗi",
  every: "mỗi, mọi",
  both: "cả hai",
  other: "khác",
  another: "một cái khác",
  such: "như vậy",
  same: "giống nhau",
  anything: "bất cứ thứ gì",
  everything: "mọi thứ",
  nothing: "không có gì",
  something: "một điều gì đó",

  // Prepositions & conjunctions
  in: "trong",
  on: "trên / vào",
  at: "tại / vào",
  to: "đến / để",
  for: "cho, đối với",
  of: "của",
  with: "cùng với",
  without: "mà không",
  from: "từ",
  into: "vào trong",
  onto: "lên trên",
  about: "về, khoảng",
  over: "trên, vượt quá",
  under: "dưới",
  after: "sau khi",
  before: "trước khi",
  between: "giữa (hai đối tượng)",
  among: "trong số",
  around: "xung quanh",
  against: "chống lại",
  within: "trong phạm vi",
  across: "khắp, qua",
  through: "thông qua",
  during: "trong suốt",
  behind: "phía sau",
  toward: "hướng tới",
  towards: "hướng tới",
  by: "bởi / bằng",
  as: "như / khi",
  than: "hơn",
  like: "giống như / thích",
  and: "và",
  or: "hoặc",
  nor: "cũng không",
  but: "nhưng",
  so: "vì vậy",
  yet: "tuy nhiên / chưa",
  if: "nếu / liệu rằng",
  because: "bởi vì",
  since: "vì / kể từ khi",
  although: "mặc dù",
  though: "dù vậy",
  despite: "bất chấp",
  while: "trong khi",
  whereas: "trong khi đó",
  until: "cho đến khi",
  unless: "trừ khi",
  whether: "liệu có hay không",
  however: "tuy nhiên",
  therefore: "do đó",
  moreover: "hơn nữa",
  furthermore: "thêm vào đó",
  additionally: "ngoài ra",
  consequently: "hệ quả là",
  nevertheless: "tuy nhiên",
  meanwhile: "trong lúc đó",
  instead: "thay vì",
  overall: "nhìn chung",
  finally: "cuối cùng",
  firstly: "thứ nhất",
  secondly: "thứ hai",
  thirdly: "thứ ba",
  when: "khi",
  where: "ở đâu / nơi mà",
  why: "tại sao",
  who: "ai / người mà",
  whom: "người mà",
  whose: "của ai",
  which: "cái nào / điều mà",
  what: "cái gì / những gì",
  how: "như thế nào",

  // Auxiliaries, modals & contractions
  am: "là / đang",
  is: "là",
  are: "là",
  was: "đã là",
  were: "đã là",
  be: "là / trở thành",
  been: "đã từng",
  being: "đang là",
  have: "có / đã",
  has: "có / đã",
  had: "đã có",
  do: "làm / trợ động từ",
  does: "làm / trợ động từ",
  did: "đã (trợ động từ)",
  not: "không",
  will: "sẽ",
  would: "sẽ (quá khứ / giả định)",
  shall: "sẽ",
  should: "nên",
  can: "có thể",
  could: "có thể",
  may: "có lẽ / có thể",
  might: "có thể",
  must: "phải",
  cannot: "không thể",
  "don't": "không",
  "doesn't": "không",
  "didn't": "đã không",
  "can't": "không thể",
  "won't": "sẽ không",
  "wouldn't": "sẽ không",
  "shouldn't": "không nên",
  "couldn't": "không thể",
  "isn't": "không phải",
  "aren't": "không phải",
  "wasn't": "đã không phải",
  "weren't": "đã không phải",
  "haven't": "chưa",
  "hasn't": "chưa",
  "hadn't": "đã chưa",
  "i'm": "tôi đang / tôi là",
  "i've": "tôi đã",
  "i'll": "tôi sẽ",
  "i'd": "tôi sẽ / đã",
  "it's": "nó là",
  "that's": "đó là",
  "there's": "có",
  "they're": "họ là",
  "we're": "chúng tôi là",
  "you're": "bạn là",
  "he's": "anh ấy là",
  "she's": "cô ấy là",

  // Common adverbs & numbers
  only: "chỉ",
  just: "chỉ / vừa mới",
  even: "thậm chí",
  still: "vẫn",
  already: "đã rồi",
  never: "không bao giờ",
  ever: "từng",
  always: "luôn luôn",
  often: "thường xuyên",
  usually: "thường",
  sometimes: "đôi khi",
  also: "cũng",
  too: "quá / cũng",
  very: "rất",
  really: "thực sự",
  truly: "thật sự",
  almost: "hầu như",
  quite: "khá",
  rather: "khá / hơn là",
  especially: "đặc biệt là",
  particularly: "cụ thể là",
  generally: "nói chung",
  simply: "đơn giản",
  clearly: "rõ ràng",
  easily: "dễ dàng",
  quickly: "nhanh chóng",
  slowly: "chậm rãi",
  carefully: "kỹ lưỡng",
  wisely: "khôn ngoan",
  well: "tốt",
  now: "bây giờ",
  then: "sau đó",
  here: "ở đây",
  there: "ở đó / có",
  out: "ra ngoài",
  up: "lên",
  down: "xuống / lại",
  back: "trở lại",
  more: "nhiều hơn",
  most: "hầu hết / nhất",
  less: "ít hơn",
  least: "ít nhất",
  one: "một",
  two: "hai",
  three: "ba",
  first: "đầu tiên",
  second: "thứ hai",
  third: "thứ ba",
  last: "cuối cùng",
  next: "tiếp theo",

  // High-frequency academic & essay verbs / nouns / adjectives
  make: "tạo ra / làm",
  take: "lấy / mất",
  get: "nhận được",
  go: "đi",
  come: "đến",
  see: "thấy",
  saw: "đã thấy",
  know: "biết",
  think: "suy nghĩ",
  thinking: "suy nghĩ",
  use: "sử dụng",
  find: "tìm thấy",
  give: "mang lại / cho",
  tell: "kể / nói",
  work: "làm việc / công việc",
  become: "trở thành",
  show: "cho thấy",
  leave: "rời đi / để lại",
  feel: "cảm thấy",
  put: "đặt / để",
  bring: "mang lại",
  begin: "bắt đầu",
  keep: "giữ",
  keeping: "giữ được",
  hold: "giữ / tổ chức",
  hear: "nghe",
  let: "cho phép",
  mean: "có nghĩa là",
  set: "đặt ra",
  meet: "gặp gỡ / đáp ứng",
  run: "chạy / điều hành",
  ran: "đã chạy / cạn",
  pay: "trả tiền",
  speak: "nói",
  speaking: "kỹ năng nói",
  lead: "dẫn đến / dẫn dắt",
  read: "đọc",
  grow: "phát triển / tăng trưởng",
  lose: "mất",
  fall: "giảm / rơi",
  send: "gửi",
  understand: "hiểu",
  build: "xây dựng",
  spend: "chi tiêu / dành ra",
  spent: "đã chi tiêu",
  spending: "chi tiêu",
  buy: "mua",
  bought: "đã mua",
  save: "tiết kiệm",
  need: "cần",
  try: "cố gắng",
  trying: "nỗ lực, cố gắng",
  change: "thay đổi",
  learn: "học",
  ask: "hỏi",
  write: "viết",
  help: "giúp",
  helps: "giúp",
  control: "kiểm soát",
  review: "xem lại, ôn tập",
  study: "học tập",
  studying: "việc học",
  studies: "việc học",
  require: "đòi hỏi",
  requires: "đòi hỏi",
  avoid: "tránh",
  combine: "kết hợp",
  watch: "xem",
  solve: "giải quyết",
  solving: "giải quyết",
  improve: "cải thiện",
  improves: "cải thiện",
  support: "hỗ trợ / ủng hộ",
  provide: "cung cấp",
  reduce: "giảm bớt",
  increase: "tăng lên",
  develop: "phát triển",
  create: "tạo ra",
  allow: "cho phép",
  consider: "cân nhắc",
  believe: "tin rằng",
  agree: "đồng ý",
  disagree: "không đồng ý",
  suggest: "đề xuất",
  encourage: "khuyến khích",
  prevent: "ngăn chặn",
  protect: "bảo vệ",
  affect: "ảnh hưởng",
  cause: "gây ra / nguyên nhân",
  result: "kết quả",
  benefit: "lợi ích",
  problem: "vấn đề",
  issue: "vấn đề",
  solution: "giải pháp",
  reason: "lý do",
  example: "ví dụ",
  way: "cách thức",
  part: "phần",
  place: "nơi chốn",
  case: "trường hợp",
  point: "quan điểm / điểm",
  fact: "sự thật",
  level: "mức độ",
  system: "hệ thống",
  number: "số lượng",
  area: "khu vực / lĩnh vực",
  group: "nhóm",
  service: "dịch vụ",
  information: "thông tin",
  experience: "kinh nghiệm",
  opportunity: "cơ hội",
  knowledge: "kiến thức",
  skill: "kỹ năng",
  ability: "khả năng",
  quality: "chất lượng",
  impact: "tác động",
  effect: "ảnh hưởng",
  role: "vai trò",
  value: "giá trị",
  cost: "chi phí",
  price: "giá cả",
  rate: "tỷ lệ",
  growth: "sự tăng trưởng",
  people: "mọi người",
  person: "con người",
  human: "con người",
  world: "thế giới",
  country: "đất nước",
  city: "thành phố",
  government: "chính phủ",
  society: "xã hội",
  education: "giáo dục",
  technology: "công nghệ",
  environment: "môi trường",
  health: "sức khỏe",
  economy: "nền kinh tế",
  job: "công việc",
  family: "gia đình",
  children: "trẻ em",
  student: "học sinh, sinh viên",
  students: "sinh viên, học viên",
  teacher: "giáo viên",
  teachers: "giáo viên",
  time: "thời gian",
  life: "cuộc sống",
  money: "tiền bạc",
  habit: "thói quen",
  habits: "thói quen",
  future: "tương lai",
  past: "quá khứ",
  online: "trực tuyến",
  good: "tốt",
  better: "tốt hơn",
  best: "tốt nhất",
  bad: "tệ, chưa tốt",
  worse: "tệ hơn",
  worst: "tệ nhất",
  new: "mới",
  old: "cũ / già",
  young: "trẻ",
  high: "cao",
  low: "thấp",
  big: "lớn",
  large: "rộng lớn",
  small: "nhỏ",
  great: "lớn, đáng kể",
  important: "quan trọng",
  significant: "đáng kể",
  major: "chủ yếu, lớn",
  main: "chính",
  necessary: "cần thiết",
  public: "công cộng",
  social: "xã hội",
  modern: "hiện đại",
  global: "toàn cầu",
  local: "địa phương",
  daily: "hàng ngày",
  simple: "đơn giản",
  different: "khác nhau",
  possible: "có thể",
  impossible: "bất khả thi",
  likely: "có khả năng",
  easy: "dễ dàng",
  difficult: "khó khăn",
  hard: "khó / chăm chỉ",
  useful: "hữu ích",
  helpful: "có ích",
  effective: "hiệu quả",
  efficient: "hiệu suất cao",
  positive: "tích cực",
  negative: "tiêu cực",
  serious: "nghiêm trọng",
  common: "phổ biến",
  popular: "phổ biến",
  similar: "tương tự",
  available: "sẵn có",
  free: "miễn phí / tự do",
  clear: "rõ ràng",
  true: "đúng",
  false: "sai",
  right: "đúng / quyền",
  wrong: "sai",
  early: "sớm",
  late: "muộn",
  short: "ngắn",
  long: "dài",
  strong: "mạnh mẽ",
  real: "thực tế",
  fast: "nhanh",
};

let wordDictCache = {};

const state = {
  currentEssayId: null,
  editingEssayId: null,
  sentences: [],
  totalEssayChars: 0,
  currentSentenceIndex: 0,
  currentWordIndex: 0,
  currentCharIndex: 0,
  flatChars: [],
  renderedSpeechChars: [],
  mode: "mask", // 'ghost' | 'first' | 'mask'
  errMode: "stop", // 'stop' | 'free'
  view: "sentence", // 'sentence' | 'full'
  consecutiveErrors: 0,
  speechRate: 0.9,
  speechLocale: "en-US",
  selectedSpeechText: "",
  startTime: null,
  totalTyped: 0,
  correctTyped: 0,
  hintsUsedCount: 0,
  weakWords: new Set(),
  isCompleted: false,
  savedEssays: [],
};

let prevActiveWordWrapper = null;
let caretRafPending = false;
let selectionRafPending = false;
let breakdownChips = [];
let idleCaretTimer = null;
let toastTimer = null;
let deleteAllArmedTimer = null;
let deleteAllArmed = false;

const inFlightWordTranslations = new Set();
const el = {};

function cacheElements() {
  const ids = {
    studioApp: "studio-app",
    display: "essay-display",
    arena: "typing-wrapper",
    mobileInput: "mobile-typing-input",
    caret: "smooth-caret",
    floatingPill: "floating-word-pill",
    pillVnText: "pill-vn-text",
    pillEnHint: "pill-en-hint",
    progressBar: "essay-progress-bar",
    statWpm: "stat-wpm",
    statAcc: "stat-accuracy",
    statHints: "stat-hints",
    currentSentenceNum: "current-sentence-num",
    totalSentencesNum: "total-sentences-num",
    sentenceProgressPercent: "sentence-progress-percent",
    currentSentenceVn: "current-sentence-vn",
    targetWordEn: "target-word-en",
    targetWordVn: "target-word-vn",
    wordLengthBadge: "word-length-badge",
    wordsBreakdownContainer: "words-breakdown-container",
    readerAccent: "reader-accent",
    readerAccentLabel: "reader-accent-label",
    selectionToolbar: "selection-audio-toolbar",
    selectionPreview: "selection-audio-preview",
    selectionPlay: "selection-play",
    selectionPlaySlow: "selection-play-slow",
    selectionStop: "selection-stop",
    selectionClose: "selection-close",
    appToast: "app-toast",
    btnModeGhost: "mode-ghost",
    btnModeFirst: "mode-first",
    btnModeMask: "mode-mask",
    btnErrStop: "err-mode-stop",
    btnErrFree: "err-mode-free",
    btnViewSentence: "view-sentence",
    btnViewFull: "view-full",
    btnWordHint: "btn-word-hint",
    btnSpeakSentence: "btn-speak-sentence",
    btnSpeakWord: "btn-speak-word",
    btnSpeakVn: "btn-speak-vn",
    btnSpeakRate: "btn-speak-rate",
    rateLabel: "rate-label",
    btnResetSentence: "btn-reset-sentence",
    btnPrevSent: "btn-prev-sent",
    btnNextSent: "btn-next-sent",
    btnToggleWordPeek: "btn-toggle-word-peek",
    btnOpenLibrary: "btn-open-essay-modal",
    currentEssayLabel: "current-essay-label",
    btnStudioTheme: "btn-theme-toggle",
    drawerLibrary: "modal-custom",
    btnCloseLibrary: "btn-close-modal",
    essaySavedList: "essay-saved-list",
    btnClearAllEssays: "btn-clear-all-essays",
    inputEssayTitle: "input-essay-title",
    inputCustomEn: "input-custom-en",
    inputCustomVn: "input-custom-vn",
    btnAutoTranslate: "btn-auto-translate",
    btnCancelEdit: "btn-cancel-edit",
    btnClearForm: "btn-clear-form",
    btnSaveCustom: "btn-save-custom",
    drawerCompletion: "modal-completion",
    finalWpm: "final-wpm",
    finalAcc: "final-acc",
    finalHints: "final-hints",
    weakWordsCount: "weak-words-count",
    weakWordsList: "weak-words-list",
    btnRestartEssay: "btn-restart-essay",
    btnCloseCompletion: "btn-close-completion",
  };

  for (const [k, id] of Object.entries(ids)) {
    el[k] = document.getElementById(id);
  }
}

function initStudio() {
  cacheElements();
  if (!el.studioApp || !el.display) return;

  initStudioTheme();
  loadWordDictCache();
  loadSavedEssaysFromStorage();

  try {
    state.speechLocale =
      localStorage.getItem("essay_speech_locale") === "en-GB" ? "en-GB" : "en-US";
  } catch {}
  if (el.readerAccentLabel) {
    el.readerAccentLabel.textContent = state.speechLocale === "en-GB" ? "UK" : "US";
  }

  setupEventListeners();

  if (state.savedEssays.length > 0) {
    let lastId = null;
    try {
      lastId = localStorage.getItem(STORAGE_LAST_ESSAY_KEY);
    } catch {}
    const initialEssay =
      state.savedEssays.find((item) => item.id === lastId) || state.savedEssays[0];
    loadEssayObject(initialEssay);
  } else {
    clearActiveEssay();
    renderSavedEssaysList();
    el.drawerLibrary.hidden = false;
  }

  window.addEventListener("resize", scheduleCaretUpdate, { passive: true });
  el.arena.addEventListener("scroll", scheduleCaretUpdate, { passive: true });

  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(scheduleCaretUpdate);
    ro.observe(el.display);
    ro.observe(el.arena);
  }
}

function initStudioTheme() {
  try {
    const saved = localStorage.getItem("vocaquill_studio_theme");
    if (saved === "dark") {
      el.studioApp.dataset.studioTheme = "dark";
    }
  } catch {}
}

function toggleStudioTheme() {
  const isDark = el.studioApp.dataset.studioTheme === "dark";
  if (isDark) {
    delete el.studioApp.dataset.studioTheme;
  } else {
    el.studioApp.dataset.studioTheme = "dark";
  }
  try {
    localStorage.setItem("vocaquill_studio_theme", isDark ? "light" : "dark");
  } catch {}
}

function loadWordDictCache() {
  try {
    const raw = localStorage.getItem(STORAGE_WORD_DICT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        wordDictCache = parsed;
      }
    }
  } catch {
    wordDictCache = {};
  }
}

function saveWordDictCache() {
  try {
    const entries = Object.entries(wordDictCache);
    if (entries.length > 2000) {
      wordDictCache = Object.fromEntries(entries.slice(entries.length - 1600));
    }
    localStorage.setItem(STORAGE_WORD_DICT_KEY, JSON.stringify(wordDictCache));
  } catch {}
}

function loadSavedEssaysFromStorage() {
  try {
    const stored = localStorage.getItem(STORAGE_ESSAYS_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            !LEGACY_SAMPLE_IDS.has(item.id) &&
            typeof item.en === "string" &&
            item.en.trim().length > 0
        );
        state.savedEssays = cleaned;
        if (cleaned.length !== parsed.length) {
          saveEssaysToStorage();
        }
        return;
      }
    }
  } catch {}
  state.savedEssays = [];
}

function saveEssaysToStorage() {
  try {
    localStorage.setItem(STORAGE_ESSAYS_KEY, JSON.stringify(state.savedEssays));
  } catch {}
}

function saveLastEssayId(id) {
  try {
    if (id) {
      localStorage.setItem(STORAGE_LAST_ESSAY_KEY, id);
    } else {
      localStorage.removeItem(STORAGE_LAST_ESSAY_KEY);
    }
  } catch {}
}

function normalizeEnglishText(rawEn) {
  return String(rawEn || "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoSentences(rawEn) {
  const normalized = normalizeEnglishText(rawEn);
  if (!normalized) return [];
  const matches = normalized.match(/[^.!?]+(?:[.!?]+|$)/g) || [normalized];
  return matches.map((s) => s.trim()).filter((s) => /[a-zA-Z0-9]/.test(s));
}

function buildAutoTitle(rawEn) {
  const sentences = splitIntoSentences(rawEn);
  const words = normalizeEnglishText(rawEn).split(" ").filter(Boolean);
  const preview = words.slice(0, 5).join(" ");
  const ellipsis = words.length > 5 ? "…" : "";
  const suffix = sentences.length ? ` (${sentences.length} câu)` : "";
  return `${preview || "Bài essay cá nhân"}${ellipsis}${suffix}`;
}

function clearActiveEssay() {
  state.currentEssayId = null;
  state.sentences = [];
  state.totalEssayChars = 1;
  state.flatChars = [];
  state.renderedSpeechChars = [];
  breakdownChips = [];
  resetState();
  saveLastEssayId(null);
  hideSelectionToolbar();

  if (el.currentEssayLabel) el.currentEssayLabel.textContent = "Nhập bài essay";
  el.currentSentenceNum.textContent = "0";
  el.totalSentencesNum.textContent = "0";
  el.sentenceProgressPercent.textContent = "0%";
  el.progressBar.style.transform = "scaleX(0)";
  el.currentSentenceVn.textContent =
    "Chưa có bài viết nào. Dán đoạn tiếng Anh của bạn để tách câu và bắt đầu luyện gõ.";
  el.targetWordEn.textContent = "—";
  el.targetWordVn.textContent = "Chưa có bài viết";
  el.wordLengthBadge.textContent = "0 ký tự";
  el.floatingPill.style.opacity = "0";
  el.pillEnHint.hidden = true;
  el.caret.style.opacity = "0";
  el.wordsBreakdownContainer.replaceChildren();

  renderEmptyArenaState();
}

function renderEmptyArenaState() {
  el.display.replaceChildren();
  const box = document.createElement("div");
  box.className = "st-empty";

  const title = document.createElement("h3");
  title.className = "st-empty__title";
  title.textContent = "Chưa có bài essay nào";

  const desc = document.createElement("p");
  desc.className = "st-empty__desc";
  desc.textContent =
    "Bài mẫu mặc định đã được xóa. Hãy dán bài essay tiếng Anh của bạn để tách câu, dịch nghĩa và luyện gõ từng ký tự.";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "st-ctrl st-ctrl--accent";
  btn.textContent = "Nhập bài essay của bạn";
  btn.addEventListener("click", () => {
    openLibraryDrawer(true);
  });

  box.append(title, desc, btn);
  el.display.appendChild(box);
}

function loadEssayObject(essayObj) {
  if (!essayObj) {
    clearActiveEssay();
    renderSavedEssaysList();
    return;
  }
  state.currentEssayId = essayObj.id;
  saveLastEssayId(essayObj.id);
  if (el.currentEssayLabel) {
    el.currentEssayLabel.textContent = essayObj.title;
  }
  el.caret.style.opacity = "1";
  parseEssayText(essayObj.en, essayObj.vn || []);
  renderSavedEssaysList();
}

function scheduleCaretUpdate() {
  if (caretRafPending) return;
  caretRafPending = true;
  requestAnimationFrame(() => {
    caretRafPending = false;
    updateCaretAndPillPosition();
  });
}

function cleanLookupKey(rawWord) {
  return String(rawWord || "")
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "")
    .replace(/[^a-z0-9'-]/g, "");
}

function sanitizeWordMeaning(meaning, rawWord) {
  const trimmed = String(meaning || "").replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  const cleanWord = cleanLookupKey(rawWord);
  const cleanMeaning = cleanLookupKey(trimmed);
  // Guard against leaking the English spelling as a "meaning"
  if (cleanWord.length >= 2 && cleanMeaning === cleanWord) return "";
  if (cleanWord.length >= 4 && trimmed.toLowerCase() === cleanWord) return "";
  return trimmed;
}

function lookupLocalMeaning(rawWord) {
  const clean = cleanLookupKey(rawWord);
  if (!clean) return "";

  if (wordDictCache[clean]) return sanitizeWordMeaning(wordDictCache[clean], clean);
  if (CORE_DICTIONARY[clean]) return sanitizeWordMeaning(CORE_DICTIONARY[clean], clean);

  const noApos = clean.replace(/'/g, "");
  if (CORE_DICTIONARY[noApos]) return sanitizeWordMeaning(CORE_DICTIONARY[noApos], clean);

  if (clean.includes("-")) {
    const rawParts = clean.split("-").filter(Boolean);
    const translatedParts = rawParts
      .map((p) => wordDictCache[p] || CORE_DICTIONARY[p])
      .filter(Boolean);
    if (rawParts.length > 0 && translatedParts.length === rawParts.length) {
      return sanitizeWordMeaning(translatedParts.join(" "), clean);
    }
  }

  // Lightweight inflection fallback against CORE_DICTIONARY
  const stemCandidates = [];
  if (clean.endsWith("ies") && clean.length > 4) stemCandidates.push(clean.slice(0, -3) + "y");
  if (clean.endsWith("es") && clean.length > 3) stemCandidates.push(clean.slice(0, -2));
  if (clean.endsWith("s") && clean.length > 3) stemCandidates.push(clean.slice(0, -1));
  if (clean.endsWith("ied") && clean.length > 4) stemCandidates.push(clean.slice(0, -3) + "y");
  if (clean.endsWith("ed") && clean.length > 4) {
    stemCandidates.push(clean.slice(0, -2), clean.slice(0, -1));
  }
  if (clean.endsWith("ing") && clean.length > 5) {
    stemCandidates.push(clean.slice(0, -3), clean.slice(0, -3) + "e");
  }
  if (clean.endsWith("ly") && clean.length > 4) stemCandidates.push(clean.slice(0, -2));

  for (const stem of stemCandidates) {
    if (wordDictCache[stem]) return sanitizeWordMeaning(wordDictCache[stem], clean);
    if (CORE_DICTIONARY[stem]) return sanitizeWordMeaning(CORE_DICTIONARY[stem], clean);
  }

  return "";
}

function lookupMeaning(rawWord) {
  return lookupLocalMeaning(rawWord) || "từ vựng ngữ cảnh";
}

async function translateTextGtx(text) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(text)}`,
      { signal: ctrl.signal }
    );
    if (!res.ok) return "";
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return "";
    return data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("");
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

async function translateUnknownWordsForSentence(sIdx) {
  const sent = state.sentences[sIdx];
  if (!sent) return;

  const unknownKeys = [];
  const seen = new Set();
  for (const wObj of sent.words) {
    if (!wObj.isWord || wObj.hasMeaning) continue;
    const key = cleanLookupKey(wObj.text);
    if (!key || !/[a-z]/.test(key) || seen.has(key) || inFlightWordTranslations.has(key)) continue;
    seen.add(key);
    unknownKeys.push(key);
  }

  if (!unknownKeys.length) return;
  unknownKeys.forEach((k) => inFlightWordTranslations.add(k));

  try {
    const translated = await translateTextGtx(unknownKeys.join("\n"));
    if (!translated) return;
    const lines = translated.replace(/\r/g, "").trim().split("\n").map((l) => l.trim());
    if (lines.length !== unknownKeys.length) return;

    let updated = false;
    unknownKeys.forEach((key, idx) => {
      const safe = sanitizeWordMeaning(lines[idx], key);
      if (safe) {
        wordDictCache[key] = safe;
        updated = true;
      }
    });

    if (updated) {
      saveWordDictCache();
      // Refresh meanings across all sentences of current essay
      state.sentences.forEach((sentence) => {
        sentence.words.forEach((wObj) => {
          if (!wObj.isWord || wObj.hasMeaning) return;
          const resolved = lookupLocalMeaning(wObj.text);
          if (resolved) {
            wObj.meaning = resolved;
            wObj.hasMeaning = true;
          }
        });
      });

      if (state.currentSentenceIndex === sIdx) {
        for (let i = 0; i < breakdownChips.length; i++) {
          const item = breakdownChips[i];
          if (item.vnSpan) {
            item.vnSpan.textContent = item.wordObj.meaning || "từ vựng ngữ cảnh";
          }
        }
        updateWordRecognitionCard();
        scheduleCaretUpdate();
      }
    }
  } finally {
    unknownKeys.forEach((k) => inFlightWordTranslations.delete(k));
  }
}

function parseEssayText(rawEn, vnArray = []) {
  const rawSentences = splitIntoSentences(rawEn);
  hideSelectionToolbar();

  if (!rawSentences.length) {
    clearActiveEssay();
    return;
  }

  let totalChars = 0;
  state.sentences = rawSentences.map((trimmedSent, sIdx) => {
    const wordsRaw = trimmedSent.match(/[a-zA-Z0-9'-]+|[^a-zA-Z0-9'\-\s]+/g) || [];

    const wordObjects = wordsRaw.map((wStr) => {
      const isWord = /[a-zA-Z0-9]/.test(wStr);
      const localMeaning = isWord ? lookupLocalMeaning(wStr) : "";
      totalChars += wStr.length;
      return {
        text: wStr,
        isWord,
        meaning: isWord ? localMeaning || "từ vựng ngữ cảnh" : "",
        hasMeaning: !isWord || Boolean(localMeaning),
        hintedCharIndices: new Set(),
        wrongChars: new Map(),
        charStartIndex: 0,
        charEndIndex: 0,
      };
    });

    return {
      text: trimmedSent,
      words: wordObjects,
      charCount: wordObjects.reduce((sum, w) => sum + w.text.length, 0),
      translation: vnArray[sIdx] || `Chưa có bản dịch câu ${sIdx + 1}`,
    };
  });

  state.totalEssayChars = Math.max(1, totalChars);
  resetState();
  buildPreRenderedDOM();
}

function resetState() {
  state.currentSentenceIndex = 0;
  state.currentWordIndex = 0;
  state.currentCharIndex = 0;
  state.consecutiveErrors = 0;
  state.startTime = null;
  state.totalTyped = 0;
  state.correctTyped = 0;
  state.hintsUsedCount = 0;
  state.weakWords.clear();
  state.isCompleted = false;
  prevActiveWordWrapper = null;

  state.sentences.forEach((s) => {
    s.words.forEach((w) => {
      w.hintedCharIndices.clear();
      w.wrongChars.clear();
    });
  });

  el.statWpm.textContent = "0";
  el.statAcc.textContent = "100%";
  el.statHints.textContent = "0";
  el.drawerCompletion.hidden = true;
}

function updateOverallProgress() {
  if (!state.sentences.length) return;
  let completedChars = 0;
  for (let i = 0; i < state.currentSentenceIndex; i++) {
    completedChars += state.sentences[i].charCount;
  }
  completedChars += state.currentCharIndex;
  const ratio = state.isCompleted
    ? 1
    : Math.min(1, Math.max(0, completedChars / state.totalEssayChars));
  const sentenceRatio = state.flatChars.length
    ? Math.round((state.currentCharIndex / state.flatChars.length) * 100)
    : 0;

  el.sentenceProgressPercent.textContent = `${sentenceRatio}%`;
  el.progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

function buildPreRenderedDOM() {
  if (!state.sentences.length) {
    clearActiveEssay();
    return;
  }
  window.getSelection()?.removeAllRanges();
  hideSelectionToolbar();

  el.totalSentencesNum.textContent = String(state.sentences.length);
  el.currentSentenceNum.textContent = String(state.currentSentenceIndex + 1);

  const currentSentence = state.sentences[state.currentSentenceIndex];
  el.currentSentenceVn.textContent = currentSentence ? currentSentence.translation : "";

  el.display.replaceChildren();
  state.flatChars = [];
  state.renderedSpeechChars = [];
  prevActiveWordWrapper = null;

  const sentencesToRender =
    state.view === "sentence"
      ? [{ sentIndex: state.currentSentenceIndex, data: currentSentence }]
      : state.sentences.map((data, sIdx) => ({ sentIndex: sIdx, data }));

  const fragment = document.createDocumentFragment();

  sentencesToRender.forEach(({ sentIndex, data }) => {
    const isCurrentSent = sentIndex === state.currentSentenceIndex;
    const isPastSent = sentIndex < state.currentSentenceIndex;

    const sentenceBlock = document.createElement("span");
    sentenceBlock.className =
      isCurrentSent || isPastSent ? "sentence-block" : "sentence-block is-dim";

    let sourceCursor = 0;
    data.words.forEach((wObj, wIdx) => {
      const locatedAt = data.text.indexOf(wObj.text, sourceCursor);
      const wordStart = locatedAt >= 0 ? locatedAt : sourceCursor;
      sourceCursor = wordStart + wObj.text.length;

      if (isCurrentSent) {
        wObj.charStartIndex = state.flatChars.length;
      }

      const wordWrapper = document.createElement("span");
      const isActiveWord = isCurrentSent && wIdx === state.currentWordIndex;
      wordWrapper.className = isActiveWord ? "word-wrapper active-word" : "word-wrapper";
      wordWrapper.dataset.sentIdx = String(sentIndex);
      wordWrapper.dataset.wordIdx = String(wIdx);
      if (isActiveWord) prevActiveWordWrapper = wordWrapper;

      for (let cIdx = 0; cIdx < wObj.text.length; cIdx++) {
        const targetChar = wObj.text[cIdx];
        const charSpan = document.createElement("span");
        const speechIdx = state.renderedSpeechChars.length;
        charSpan.dataset.speechIdx = String(speechIdx);

        if (isCurrentSent) {
          const flatIdx = state.flatChars.length;
          const preservedWrong = wObj.wrongChars.get(cIdx) || "";
          state.flatChars.push({
            char: targetChar,
            sentIndex,
            wordIndex: wIdx,
            charIndex: cIdx,
            domSpan: charSpan,
            isWord: wObj.isWord,
            wordText: wObj.text,
            typedWrongChar: flatIdx < state.currentCharIndex ? preservedWrong : "",
          });
        }

        state.renderedSpeechChars.push({
          domSpan: charSpan,
          sentIndex,
          offset: wordStart + cIdx,
          char: targetChar,
          charIndex: cIdx,
          wordIndex: wIdx,
          isWord: wObj.isWord,
        });

        wordWrapper.appendChild(charSpan);
      }

      if (isCurrentSent) {
        wObj.charEndIndex = state.flatChars.length;
      }

      sentenceBlock.appendChild(wordWrapper);
      sentenceBlock.appendChild(document.createTextNode(" "));
    });

    fragment.appendChild(sentenceBlock);
  });

  el.display.appendChild(fragment);

  updateCharSpansVisuals();
  updateOverallProgress();
  updateWordRecognitionCard();
  renderSentenceWordsBreakdown();
  scheduleCaretUpdate();
  translateUnknownWordsForSentence(state.currentSentenceIndex);
}

/**
 * Strict invariant: at most ONE single character (strictly at state.currentCharIndex)
 * can ever be displayed as a hint. Never whole-word hints.
 */
function isCharCurrentlyHinted(item, idx, curSentWords) {
  if (!item || idx !== state.currentCharIndex) return false;
  const wordObj = curSentWords[item.wordIndex];
  return Boolean(wordObj && wordObj.hintedCharIndices.has(item.charIndex));
}

function isCharVisibleByMode(item) {
  if (!item) return false;
  if (!item.isWord) return true;
  if (state.mode === "ghost") return true;
  if (state.mode === "first" && item.charIndex === 0) return true;
  return false;
}

function applySingleCharVisual(item, idx, curSentWords) {
  const { char, domSpan, isWord, charIndex, typedWrongChar } = item;

  if (idx < state.currentCharIndex) {
    if (typedWrongChar) {
      domSpan.textContent = typedWrongChar;
      domSpan.className = "char-span char-wrong";
    } else {
      domSpan.textContent = char;
      domSpan.className = "char-span char-correct";
    }
    return;
  }

  if (isCharCurrentlyHinted(item, idx, curSentWords)) {
    domSpan.textContent = char;
    domSpan.className = "char-span char-hinted";
  } else if (!isWord) {
    domSpan.textContent = char;
    domSpan.className = "char-span char-masked";
  } else if (state.mode === "mask") {
    domSpan.textContent = "_";
    domSpan.className = "char-span char-masked";
  } else if (state.mode === "first") {
    if (charIndex === 0) {
      domSpan.textContent = char;
      domSpan.className = "char-span char-first";
    } else {
      domSpan.textContent = "_";
      domSpan.className = "char-span char-masked";
    }
  } else {
    domSpan.textContent = char;
    domSpan.className = "char-span char-ghost";
  }
}

function updateCharSpansVisuals() {
  const curSentence = state.sentences[state.currentSentenceIndex];
  const curSentWords = curSentence ? curSentence.words : [];

  for (let idx = 0; idx < state.flatChars.length; idx++) {
    applySingleCharVisual(state.flatChars[idx], idx, curSentWords);
  }

  if (state.view === "full") {
    for (let i = 0; i < state.renderedSpeechChars.length; i++) {
      const item = state.renderedSpeechChars[i];
      if (item.sentIndex === state.currentSentenceIndex) continue;
      const { domSpan, char, isWord, charIndex, sentIndex } = item;
      if (sentIndex < state.currentSentenceIndex) {
        domSpan.textContent = char;
        domSpan.className = "char-span char-correct";
      } else if (!isWord) {
        domSpan.textContent = char;
        domSpan.className = "char-span char-masked";
      } else if (state.mode === "ghost") {
        domSpan.textContent = char;
        domSpan.className = "char-span char-ghost";
      } else if (state.mode === "first" && charIndex === 0) {
        domSpan.textContent = char;
        domSpan.className = "char-span char-first";
      } else {
        domSpan.textContent = "_";
        domSpan.className = "char-span char-masked";
      }
    }
  }
}

function updateCaretAndPillPosition() {
  if (!state.flatChars.length || !el.arena) {
    if (el.floatingPill) el.floatingPill.style.opacity = "0";
    if (el.caret) el.caret.style.opacity = "0";
    return;
  }

  const isAtEnd = state.currentCharIndex >= state.flatChars.length;
  const targetItem = isAtEnd
    ? state.flatChars[state.flatChars.length - 1]
    : state.flatChars[state.currentCharIndex];

  if (!targetItem || !targetItem.domSpan) return;

  const targetSpan = targetItem.domSpan;
  const activeWordWrapper = targetSpan.parentElement;

  // Phase 1: Batch DOM Reads
  const spanRect = targetSpan.getBoundingClientRect();
  const arenaRect = el.arena.getBoundingClientRect();
  const scrollLeft = el.arena.scrollLeft;
  const scrollTop = el.arena.scrollTop;
  const originLeft = arenaRect.left + el.arena.clientLeft - scrollLeft;
  const originTop = arenaRect.top + el.arena.clientTop - scrollTop;

  const caretX = (isAtEnd ? spanRect.right : spanRect.left) - originLeft;
  const caretY = spanRect.top - originTop + 2;
  const caretH = Math.max(20, spanRect.height - 4);

  let pillX = 0;
  let pillY = 0;
  let showPill = false;

  if (activeWordWrapper) {
    const wordRect = activeWordWrapper.getBoundingClientRect();
    const pillW = el.floatingPill.offsetWidth || 120;
    const pillH = el.floatingPill.offsetHeight || 26;
    const arenaInnerW = el.arena.clientWidth;

    const rawCenterX = wordRect.left + wordRect.width / 2 - originLeft - pillW / 2;
    pillX = Math.min(Math.max(10, rawCenterX), Math.max(10, arenaInnerW - pillW - 10));
    pillY = Math.max(4, wordRect.top - originTop - pillH - 6);
    showPill = true;
  }

  const relBottom = spanRect.bottom - arenaRect.top;
  const relTop = spanRect.top - arenaRect.top;
  const arenaViewH = el.arena.clientHeight;

  // Phase 2: Batch GPU Compositor Writes
  el.caret.style.opacity = "1";
  el.caret.style.transform = `translate3d(${caretX.toFixed(1)}px, ${caretY.toFixed(1)}px, 0)`;
  el.caret.style.height = `${caretH.toFixed(1)}px`;

  if (showPill) {
    el.floatingPill.style.transform = `translate3d(${pillX.toFixed(1)}px, ${pillY.toFixed(1)}px, 0)`;
    el.floatingPill.style.opacity = "1";
  }

  if (activeWordWrapper && activeWordWrapper !== prevActiveWordWrapper) {
    if (prevActiveWordWrapper) prevActiveWordWrapper.classList.remove("active-word");
    activeWordWrapper.classList.add("active-word");
    prevActiveWordWrapper = activeWordWrapper;
  }

  if (state.view === "full" && arenaViewH > 80) {
    if (relBottom > arenaViewH - 28) {
      el.arena.scrollTop += relBottom - arenaViewH + 44;
    } else if (relTop < 32 && scrollTop > 0) {
      el.arena.scrollTop = Math.max(0, scrollTop + relTop - 40);
    }
  }
}

/**
 * Returns true ONLY if every character of the word was typed accurately (no wrong chars).
 */
function isWordCompletedCorrectly(sIdx, wIdx) {
  if (sIdx < state.currentSentenceIndex) return true;
  if (sIdx > state.currentSentenceIndex) return false;
  const word = state.sentences[sIdx]?.words[wIdx];
  if (!word) return false;
  if (state.currentCharIndex < word.charEndIndex) return false;
  for (let i = word.charStartIndex; i < word.charEndIndex; i++) {
    const item = state.flatChars[i];
    if (item && item.typedWrongChar) return false;
  }
  return true;
}

/**
 * Builds a leak-free progressive representation of a word:
 * - Only shows characters already typed correctly
 * - Plus at most the single currently hinted character at state.currentCharIndex
 * - Never leaks un-typed characters in mask/first mode
 */
function getMaskedWordDisplay(wordObj, sIdx, wIdx) {
  if (!wordObj) return "";
  if (state.mode === "ghost" || isWordCompletedCorrectly(sIdx, wIdx)) {
    return wordObj.text;
  }

  const curSentWords = state.sentences[state.currentSentenceIndex]?.words || [];
  let out = "";
  for (let cIdx = 0; cIdx < wordObj.text.length; cIdx++) {
    const flatIdx = wordObj.charStartIndex + cIdx;
    const item = sIdx === state.currentSentenceIndex ? state.flatChars[flatIdx] : null;
    if (item) {
      if (flatIdx < state.currentCharIndex && !item.typedWrongChar) {
        out += item.char;
      } else if (isCharCurrentlyHinted(item, flatIdx, curSentWords)) {
        out += item.char;
      } else if (!item.isWord) {
        out += item.char;
      } else if (state.mode === "first" && cIdx === 0) {
        out += item.char;
      } else {
        out += "•";
      }
    } else if (state.mode === "first" && cIdx === 0) {
      out += wordObj.text[0];
    } else {
      out += "•";
    }
  }
  return out;
}

function updateWordRecognitionCard() {
  const currentSentence = state.sentences[state.currentSentenceIndex];
  if (!currentSentence) return;
  const activeWordObj = currentSentence.words[state.currentWordIndex];
  if (!activeWordObj) return;

  const cleanWord = activeWordObj.text.toLowerCase().replace(/[^a-z0-9]/g, "");
  el.wordLengthBadge.textContent = `${cleanWord.length || activeWordObj.text.length} ký tự`;

  if (activeWordObj.isWord) {
    const meaning = activeWordObj.meaning || lookupMeaning(activeWordObj.text);
    el.pillVnText.textContent = meaning;

    // Floating pill: ONLY show the 1 current hinted character — NEVER the full word!
    const curCharItem = state.flatChars[state.currentCharIndex];
    if (
      curCharItem &&
      curCharItem.wordIndex === state.currentWordIndex &&
      isCharCurrentlyHinted(curCharItem, state.currentCharIndex, currentSentence.words)
    ) {
      el.pillEnHint.textContent = `Chữ: ${curCharItem.char}`;
      el.pillEnHint.hidden = false;
    } else {
      el.pillEnHint.hidden = true;
    }

    el.targetWordEn.textContent = getMaskedWordDisplay(
      activeWordObj,
      state.currentSentenceIndex,
      state.currentWordIndex
    );
    el.targetWordVn.textContent = meaning;
  } else {
    el.pillVnText.textContent = "Dấu câu";
    el.pillEnHint.hidden = true;
    el.targetWordEn.textContent = activeWordObj.text;
    el.targetWordVn.textContent = "Tự động bỏ qua dấu";
  }
}

function renderSentenceWordsBreakdown() {
  el.wordsBreakdownContainer.replaceChildren();
  breakdownChips = [];

  const currentSentence = state.sentences[state.currentSentenceIndex];
  if (!currentSentence) return;

  const fragment = document.createDocumentFragment();

  currentSentence.words.forEach((wObj, idx) => {
    if (!wObj.isWord) return;
    const cleanText = wObj.text.replace(/[^a-zA-Z0-9'-]/g, "");
    const chip = document.createElement("button");
    chip.type = "button";
    chip.dataset.wordIdx = String(idx);
    chip.dataset.cleanText = cleanText;

    const enSpan = document.createElement("span");
    enSpan.className = "st-chip__en";

    const vnSpan = document.createElement("span");
    vnSpan.className = "st-chip__vn";
    vnSpan.textContent = wObj.meaning || "từ vựng ngữ cảnh";

    chip.append(enSpan, vnSpan);
    fragment.appendChild(chip);

    breakdownChips.push({
      chipEl: chip,
      enSpan,
      vnSpan,
      wordIdx: idx,
      wordObj: wObj,
      cleanText,
    });
  });

  el.wordsBreakdownContainer.appendChild(fragment);
  syncBreakdownChipsStatus();
}

function syncBreakdownChipsStatus() {
  let activeChipEl = null;
  for (let i = 0; i < breakdownChips.length; i++) {
    const item = breakdownChips[i];
    const isDone = isWordCompletedCorrectly(state.currentSentenceIndex, item.wordIdx);
    const isActive = item.wordIdx === state.currentWordIndex;

    item.chipEl.className = isActive
      ? "st-chip is-active"
      : isDone
        ? "st-chip is-done"
        : "st-chip";

    if (isActive) activeChipEl = item.chipEl;

    if (isDone) {
      item.enSpan.textContent = `✓ ${item.cleanText}`;
    } else if (state.mode === "ghost") {
      item.enSpan.textContent = item.cleanText;
    } else if (isActive) {
      // Strictly progressive masked display — NEVER reveals the whole active word!
      item.enSpan.textContent = getMaskedWordDisplay(
        item.wordObj,
        state.currentSentenceIndex,
        item.wordIdx
      );
    } else if (state.mode === "first") {
      item.enSpan.textContent = `${item.cleanText[0]}…`;
    } else {
      item.enSpan.textContent = "•••";
    }
  }

  if (activeChipEl) {
    const container = el.wordsBreakdownContainer;
    const cLeft = activeChipEl.offsetLeft - container.offsetLeft;
    const cRight = cLeft + activeChipEl.offsetWidth;
    if (cRight > container.scrollLeft + container.clientWidth) {
      container.scrollLeft = cRight - container.clientWidth + 24;
    } else if (cLeft < container.scrollLeft) {
      container.scrollLeft = Math.max(0, cLeft - 16);
    }
  }
}

function pulseWrongSpan(span, clearWrongAfter) {
  span.classList.remove("char-shake");
  void span.offsetWidth;
  span.classList.add("char-wrong", "char-shake");
  setTimeout(() => {
    span.classList.remove("char-shake");
    if (clearWrongAfter && !span.classList.contains("char-correct")) {
      span.classList.remove("char-wrong");
    }
  }, 190);
}

function handleKeyInput(typedKey) {
  if (state.isCompleted || !state.flatChars.length) return;
  if (!state.startTime) state.startTime = performance.now();

  el.caret.classList.remove("caret-blinking");
  clearTimeout(idleCaretTimer);
  idleCaretTimer = setTimeout(() => {
    el.caret.classList.add("caret-blinking");
  }, 1100);

  let curCharItem = state.flatChars[state.currentCharIndex];
  if (!curCharItem) return;

  if (typedKey === " " && curCharItem.charIndex === 0 && state.currentCharIndex > 0) {
    return;
  }

  while (curCharItem && !curCharItem.isWord) {
    curCharItem.typedWrongChar = "";
    curCharItem.domSpan.textContent = curCharItem.char;
    curCharItem.domSpan.className = "char-span char-correct";
    advanceCharPosition();
    if (state.isCompleted) return;
    curCharItem = state.flatChars[state.currentCharIndex];
  }

  if (!curCharItem) return;

  const curSentence = state.sentences[state.currentSentenceIndex];
  const wordObj = curSentence?.words[curCharItem.wordIndex];
  const expectedChar = curCharItem.char;
  state.totalTyped++;

  const isMatch =
    typedKey.toLowerCase() === expectedChar.toLowerCase() ||
    (typedKey === "'" && expectedChar === "’") ||
    (typedKey === '"' && expectedChar === "“");

  if (isMatch) {
    state.correctTyped++;
    state.consecutiveErrors = 0;
    curCharItem.typedWrongChar = "";
    if (wordObj) {
      wordObj.hintedCharIndices.delete(curCharItem.charIndex);
      wordObj.wrongChars.delete(curCharItem.charIndex);
    }
    curCharItem.domSpan.textContent = expectedChar;
    curCharItem.domSpan.className = "char-span char-correct";
    advanceCharPosition();
  } else {
    state.consecutiveErrors++;
    state.weakWords.add(curCharItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, ""));

    if (state.errMode === "stop") {
      const alreadyHinted = Boolean(wordObj && wordObj.hintedCharIndices.has(curCharItem.charIndex));

      if (state.consecutiveErrors >= 2 && !alreadyHinted && !isCharVisibleByMode(curCharItem)) {
        // Reveal ONLY the single current character — NEVER the whole word
        triggerCharHint(true);
        curCharItem.domSpan.classList.remove("char-shake");
        void curCharItem.domSpan.offsetWidth;
        curCharItem.domSpan.classList.add("char-shake");
        setTimeout(() => curCharItem.domSpan.classList.remove("char-shake"), 190);
      } else {
        pulseWrongSpan(curCharItem.domSpan, alreadyHinted);
      }
    } else {
      curCharItem.typedWrongChar = typedKey;
      if (wordObj) {
        wordObj.wrongChars.set(curCharItem.charIndex, typedKey);
      }
      curCharItem.domSpan.textContent = typedKey;
      curCharItem.domSpan.className = "char-span char-wrong";
      advanceCharPosition();
    }
    updateMetrics();
  }

  updateOverallProgress();
  syncBreakdownChipsStatus();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
}

function handleBackspace() {
  if (state.errMode !== "free" || state.currentCharIndex <= 0) return;

  const curSentence = state.sentences[state.currentSentenceIndex];
  const curSentWords = curSentence ? curSentence.words : [];

  // Step back over trailing punctuation that was auto-consumed
  while (state.currentCharIndex > 0 && !state.flatChars[state.currentCharIndex - 1].isWord) {
    state.currentCharIndex--;
    const punctItem = state.flatChars[state.currentCharIndex];
    punctItem.typedWrongChar = "";
    applySingleCharVisual(punctItem, state.currentCharIndex, curSentWords);
  }

  if (state.currentCharIndex > 0) {
    state.currentCharIndex--;
    const prevItem = state.flatChars[state.currentCharIndex];
    if (prevItem) {
      prevItem.typedWrongChar = "";
      const wObj = curSentWords[prevItem.wordIndex];
      if (wObj) {
        wObj.wrongChars.delete(prevItem.charIndex);
        wObj.hintedCharIndices.delete(prevItem.charIndex);
      }
      applySingleCharVisual(prevItem, state.currentCharIndex, curSentWords);
    }
  }

  state.consecutiveErrors = 0;
  const curItem = state.flatChars[state.currentCharIndex];
  if (curItem) {
    state.currentWordIndex = curItem.wordIndex;
  }

  updateOverallProgress();
  updateMetrics();
  syncBreakdownChipsStatus();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
}

function advanceCharPosition() {
  state.currentCharIndex++;
  state.consecutiveErrors = 0;
  updateMetrics();

  while (
    state.currentCharIndex < state.flatChars.length &&
    !state.flatChars[state.currentCharIndex].isWord
  ) {
    const punctItem = state.flatChars[state.currentCharIndex];
    punctItem.typedWrongChar = "";
    punctItem.domSpan.textContent = punctItem.char;
    punctItem.domSpan.className = "char-span char-correct";
    state.currentCharIndex++;
  }

  const nextCharItem = state.flatChars[state.currentCharIndex];
  if (nextCharItem) {
    if (state.currentWordIndex !== nextCharItem.wordIndex) {
      state.currentWordIndex = nextCharItem.wordIndex;
    }
  } else {
    finishCurrentSentence();
  }
}

function finishCurrentSentence() {
  const finishedSent = state.sentences[state.currentSentenceIndex];
  if (finishedSent) speakText(finishedSent.text);

  if (state.currentSentenceIndex + 1 < state.sentences.length) {
    state.currentSentenceIndex++;
    state.currentWordIndex = 0;
    state.currentCharIndex = 0;
    state.consecutiveErrors = 0;
    buildPreRenderedDOM();
  } else {
    finishEssay();
  }
}

function finishEssay() {
  state.isCompleted = true;
  updateOverallProgress();

  const elapsedMins = state.startTime ? (performance.now() - state.startTime) / 60000 : 1;
  const wpm = Math.round(state.correctTyped / 5 / Math.max(0.02, elapsedMins));
  const acc = Math.round((state.correctTyped / Math.max(1, state.totalTyped)) * 100);

  el.finalWpm.textContent = String(Number.isFinite(wpm) ? wpm : 0);
  el.finalAcc.textContent = `${Number.isFinite(acc) ? acc : 100}%`;
  el.finalHints.textContent = String(state.hintsUsedCount);

  el.weakWordsList.replaceChildren();
  el.weakWordsCount.textContent = `${state.weakWords.size} từ`;

  if (state.weakWords.size === 0) {
    const okMsg = document.createElement("span");
    okMsg.textContent = "Bạn đã hoàn thành toàn bộ bài viết mà không cần mở gợi ý.";
    el.weakWordsList.appendChild(okMsg);
  } else {
    const frag = document.createDocumentFragment();
    state.weakWords.forEach((word) => {
      if (!word) return;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "st-chip";
      const en = document.createElement("span");
      en.className = "st-chip__en";
      en.textContent = word;
      const vn = document.createElement("span");
      vn.className = "st-chip__vn";
      vn.textContent = lookupMeaning(word);
      chip.append(en, vn);
      chip.addEventListener("click", () => speakText(word));
      frag.appendChild(chip);
    });
    el.weakWordsList.appendChild(frag);
  }

  el.drawerCompletion.hidden = false;
}

function updateMetrics() {
  if (!state.startTime) return;
  const elapsedMins = Math.max(0.01, (performance.now() - state.startTime) / 60000);
  const wpm = Math.round(state.correctTyped / 5 / elapsedMins);
  const acc = Math.round((state.correctTyped / Math.max(1, state.totalTyped)) * 100);

  el.statWpm.textContent = String(Number.isFinite(wpm) ? wpm : 0);
  el.statAcc.textContent = `${Number.isFinite(acc) ? acc : 100}%`;
  el.statHints.textContent = String(state.hintsUsedCount);
}

/**
 * Reveals ONLY the single character at state.currentCharIndex.
 * Never reveals whole words; pressing Tab again before typing the current
 * character correctly does NOT reveal the next character.
 */
function triggerCharHint(fromAutoError = false) {
  if (state.isCompleted || !state.flatChars.length) return false;
  const curSentence = state.sentences[state.currentSentenceIndex];
  const curCharItem = state.flatChars[state.currentCharIndex];
  if (!curSentence || !curCharItem || !curCharItem.isWord) return false;

  const wordObj = curSentence.words[curCharItem.wordIndex];
  if (!wordObj) return false;

  if (isCharVisibleByMode(curCharItem)) {
    if (!fromAutoError) {
      showToast("Ký tự này đã hiển thị — hãy gõ đúng để qua ký tự tiếp theo.");
    }
    return false;
  }

  if (wordObj.hintedCharIndices.has(curCharItem.charIndex)) {
    curCharItem.domSpan.classList.remove("char-shake");
    void curCharItem.domSpan.offsetWidth;
    curCharItem.domSpan.classList.add("char-shake");
    setTimeout(() => curCharItem.domSpan.classList.remove("char-shake"), 190);
    if (!fromAutoError) {
      showToast("Gõ đúng ký tự đang hiện trước khi gợi ý ký tự tiếp theo.");
    }
    return false;
  }

  wordObj.hintedCharIndices.add(curCharItem.charIndex);
  state.hintsUsedCount++;
  state.weakWords.add(curCharItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, ""));

  applySingleCharVisual(curCharItem, state.currentCharIndex, curSentence.words);
  updateMetrics();
  syncBreakdownChipsStatus();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
  return true;
}

/* ---------------- O(1) Leak-Free Selection-to-Speech ---------------- */
function findBoundarySpeechIndex(node, offset, isEnd) {
  if (node.nodeType === 3) {
    const span = node.parentElement?.closest("[data-speech-idx]");
    if (span) {
      if (isEnd && offset === 0) return Math.max(0, Number(span.dataset.speechIdx) - 1);
      return Number(span.dataset.speechIdx);
    }
  }
  const elNode = node.nodeType === 1 ? node : node.parentElement;
  if (!elNode || !el.display.contains(elNode)) return -1;
  const direct = elNode.closest("[data-speech-idx]");
  if (direct) return Number(direct.dataset.speechIdx);

  const spans = elNode.querySelectorAll?.("[data-speech-idx]");
  if (spans && spans.length) {
    return Number(spans[isEnd ? spans.length - 1 : 0].dataset.speechIdx);
  }
  return -1;
}

function getTypingSelectionInfo(selection) {
  if (!selection || !selection.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!el.display.contains(range.startContainer) || !el.display.contains(range.endContainer)) {
    return null;
  }

  let iStart = findBoundarySpeechIndex(range.startContainer, range.startOffset, false);
  let iEnd = findBoundarySpeechIndex(range.endContainer, range.endOffset, true);

  if (iStart < 0 || iEnd < 0) {
    const touched = [];
    for (let i = 0; i < state.renderedSpeechChars.length; i++) {
      if (range.intersectsNode(state.renderedSpeechChars[i].domSpan)) touched.push(i);
    }
    if (!touched.length) return null;
    iStart = touched[0];
    iEnd = touched[touched.length - 1];
  }

  if (iStart > iEnd) [iStart, iEnd] = [iEnd, iStart];

  const pieces = [];
  let first = state.renderedSpeechChars[iStart];
  let last = first;
  let hasHiddenChar = false;

  for (let i = iStart; i <= iEnd; i++) {
    const item = state.renderedSpeechChars[i];
    if (!item) continue;

    // Detect if selection includes any unrevealed/untyped character
    if (item.isWord && state.mode !== "ghost") {
      if (item.sentIndex > state.currentSentenceIndex) {
        hasHiddenChar = true;
      } else if (item.sentIndex === state.currentSentenceIndex) {
        const wObj = state.sentences[item.sentIndex]?.words[item.wordIndex];
        const flatIdx = wObj ? wObj.charStartIndex + item.charIndex : -1;
        const flatItem = flatIdx >= 0 ? state.flatChars[flatIdx] : null;
        const isTypedCorrect = flatIdx >= 0 && flatIdx < state.currentCharIndex && !flatItem?.typedWrongChar;
        if (!isTypedCorrect) {
          hasHiddenChar = true;
        }
      }
    }

    if (i > iStart) {
      if (item.sentIndex !== last.sentIndex) {
        const prevSent = state.sentences[first.sentIndex];
        if (prevSent) pieces.push(prevSent.text.slice(first.offset, last.offset + 1));
        pieces.push(" ");
        first = item;
      }
      last = item;
    }
  }
  const finalSent = state.sentences[first.sentIndex];
  if (finalSent) pieces.push(finalSent.text.slice(first.offset, last.offset + 1));

  const text = pieces.join("").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return { text, hasHiddenChar };
}

function showToast(msg) {
  if (!el.appToast) return;
  el.appToast.textContent = msg;
  el.appToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.appToast.hidden = true;
  }, 2800);
}

function speakText(text, lang = state.speechLocale, rate = state.speechRate) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    showToast("Trình duyệt này chưa hỗ trợ đọc giọng nói.");
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = lang;
  utterance.rate = rate;
  const voices = synth.getVoices();
  const exactVoice = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
  if (exactVoice) utterance.voice = exactVoice;
  synth.speak(utterance);
}

function hideSelectionToolbar() {
  if (el.selectionToolbar) el.selectionToolbar.hidden = true;
  state.selectedSpeechText = "";
}

function syncSelectionToolbar() {
  const selection = window.getSelection();
  const info = getTypingSelectionInfo(selection);
  if (!info) {
    hideSelectionToolbar();
    return;
  }
  state.selectedSpeechText = info.text;

  // Never spoil hidden words in the selection popover preview
  if (info.hasHiddenChar) {
    const wordCount = info.text.split(/\s+/).filter(Boolean).length;
    el.selectionPreview.textContent = `Đang ẩn chữ · Nghe phát âm (${wordCount} từ)`;
  } else {
    el.selectionPreview.textContent = info.text;
  }
  el.selectionToolbar.hidden = false;

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  const studioRect = el.studioApp.getBoundingClientRect();

  const barW = el.selectionToolbar.offsetWidth || 320;
  const barH = el.selectionToolbar.offsetHeight || 72;

  const rawLeft = rect.left - studioRect.left + rect.width / 2 - barW / 2;
  const left = Math.max(12, Math.min(studioRect.width - barW - 12, rawLeft));

  let top = rect.top - studioRect.top - barH - 10;
  if (top < 12) top = rect.bottom - studioRect.top + 10;
  top = Math.max(12, Math.min(studioRect.height - barH - 12, top));

  el.selectionToolbar.style.left = `${left.toFixed(1)}px`;
  el.selectionToolbar.style.top = `${top.toFixed(1)}px`;
}

function queueSelectionSync() {
  if (selectionRafPending) return;
  selectionRafPending = true;
  requestAnimationFrame(() => {
    selectionRafPending = false;
    syncSelectionToolbar();
  });
}

function isArenaActive() {
  const active = document.activeElement;
  return (
    active === el.arena ||
    active === el.mobileInput ||
    (active && el.arena.contains(active))
  );
}

function focusTypingArena() {
  if (!el.drawerLibrary.hidden || !el.drawerCompletion.hidden) return;
  if (!state.sentences.length) return;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && el.mobileInput) {
    el.mobileInput.focus({ preventScroll: true });
  } else {
    el.arena.focus({ preventScroll: true });
  }
}

function disarmDeleteAll() {
  deleteAllArmed = false;
  clearTimeout(deleteAllArmedTimer);
  if (el.btnClearAllEssays) {
    el.btnClearAllEssays.classList.remove("is-armed");
    el.btnClearAllEssays.textContent = "Xóa tất cả";
  }
}

function cancelEditMode() {
  state.editingEssayId = null;
  if (el.btnCancelEdit) el.btnCancelEdit.hidden = true;
  if (el.btnSaveCustom) el.btnSaveCustom.textContent = "Lưu và luyện bài này";
}

function clearEssayForm() {
  cancelEditMode();
  el.inputEssayTitle.value = "";
  el.inputCustomEn.value = "";
  el.inputCustomVn.value = "";
}

function openLibraryDrawer(focusInput = false) {
  disarmDeleteAll();
  renderSavedEssaysList();
  el.drawerLibrary.hidden = false;
  if (focusInput && el.inputCustomEn) {
    el.inputCustomEn.focus();
  }
}

function closeLibraryDrawer() {
  disarmDeleteAll();
  cancelEditMode();
  el.drawerLibrary.hidden = true;
  focusTypingArena();
}

function setupEventListeners() {
  // Scoped keyboard handler: intercepts Tab / typing ONLY when typing arena is active
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.selectionToolbar.hidden) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      hideSelectionToolbar();
      return;
    }

    if (e.key === "Escape" && !el.drawerLibrary.hidden) {
      closeLibraryDrawer();
      return;
    }

    if (!el.drawerLibrary.hidden || !el.drawerCompletion.hidden) return;
    if (!isArenaActive()) return;
    if (!state.sentences.length) return;

    const liveSel = window.getSelection();
    if (liveSel && !liveSel.isCollapsed && getTypingSelectionInfo(liveSel)) return;

    if (e.key === "Tab") {
      e.preventDefault();
      triggerCharHint(false);
      return;
    }
    if (e.code === "KeyS" && (e.ctrlKey || e.altKey)) {
      e.preventDefault();
      const curSent = state.sentences[state.currentSentenceIndex];
      if (curSent) speakText(curSent.text);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      resetCurrentSentence();
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      changeSentenceOffset(-1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      changeSentenceOffset(1);
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      handleBackspace();
      return;
    }

    if (
      e.target !== el.mobileInput &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      handleKeyInput(e.key);
    }
  });

  // Mobile / IME input synchronization
  if (el.mobileInput) {
    el.mobileInput.addEventListener("input", () => {
      const val = el.mobileInput.value;
      if (val) {
        for (const ch of val) {
          handleKeyInput(ch);
        }
        el.mobileInput.value = "";
      }
    });
  }

  el.arena.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    if (!e.target.closest("#essay-display")) {
      window.getSelection()?.removeAllRanges();
      hideSelectionToolbar();
      focusTypingArena();
    }
  });

  el.display.addEventListener("pointerup", () => {
    queueSelectionSync();
    if (!window.getSelection()?.toString().trim()) {
      focusTypingArena();
    }
  });

  el.display.addEventListener("dblclick", (e) => {
    const wordNode =
      e.target instanceof Element
        ? e.target.closest(".word-wrapper")
        : e.target.parentElement?.closest(".word-wrapper");
    if (!wordNode) return;
    const sent = state.sentences[Number(wordNode.dataset.sentIdx)];
    const wObj = sent?.words[Number(wordNode.dataset.wordIdx)];
    if (!wObj || !wObj.isWord) return;
    const spans = wordNode.querySelectorAll(".char-span");
    if (!spans.length) return;
    const range = document.createRange();
    range.setStart(spans[0].firstChild || spans[0], 0);
    range.setEnd(spans[spans.length - 1].firstChild || spans[spans.length - 1], 1);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    queueSelectionSync();
  });

  document.addEventListener("selectionchange", queueSelectionSync);

  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("#typing-wrapper, #selection-audio-toolbar")) {
      hideSelectionToolbar();
    }
  });

  // Clicking a vocab chip ONLY speaks pronunciation — NEVER reveals the whole word!
  el.wordsBreakdownContainer.addEventListener("click", (e) => {
    const chipEl = e.target.closest("[data-word-idx]");
    if (!chipEl) return;
    const cleanText = chipEl.dataset.cleanText;
    if (cleanText) {
      speakText(cleanText);
      focusTypingArena();
    }
  });

  el.readerAccent.addEventListener("click", () => {
    state.speechLocale = state.speechLocale === "en-US" ? "en-GB" : "en-US";
    el.readerAccentLabel.textContent = state.speechLocale === "en-GB" ? "UK" : "US";
    try {
      localStorage.setItem("essay_speech_locale", state.speechLocale);
    } catch {}
    focusTypingArena();
  });

  el.selectionPlay.addEventListener("click", () => speakText(state.selectedSpeechText));
  el.selectionPlaySlow.addEventListener("click", () =>
    speakText(state.selectedSpeechText, state.speechLocale, 0.7)
  );
  el.selectionStop.addEventListener("click", () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  });
  el.selectionClose.addEventListener("click", hideSelectionToolbar);

  function setSegmentActive(group, activeBtn) {
    group.forEach((btn) => {
      const on = btn === activeBtn;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  el.btnModeGhost.addEventListener("click", () => {
    state.mode = "ghost";
    setSegmentActive([el.btnModeGhost, el.btnModeFirst, el.btnModeMask], el.btnModeGhost);
    updateCharSpansVisuals();
    syncBreakdownChipsStatus();
    updateWordRecognitionCard();
    scheduleCaretUpdate();
    focusTypingArena();
  });

  el.btnModeFirst.addEventListener("click", () => {
    state.mode = "first";
    setSegmentActive([el.btnModeGhost, el.btnModeFirst, el.btnModeMask], el.btnModeFirst);
    updateCharSpansVisuals();
    syncBreakdownChipsStatus();
    updateWordRecognitionCard();
    scheduleCaretUpdate();
    focusTypingArena();
  });

  el.btnModeMask.addEventListener("click", () => {
    state.mode = "mask";
    setSegmentActive([el.btnModeGhost, el.btnModeFirst, el.btnModeMask], el.btnModeMask);
    updateCharSpansVisuals();
    syncBreakdownChipsStatus();
    updateWordRecognitionCard();
    scheduleCaretUpdate();
    focusTypingArena();
  });

  el.btnErrStop.addEventListener("click", () => {
    state.errMode = "stop";
    setSegmentActive([el.btnErrStop, el.btnErrFree], el.btnErrStop);
    focusTypingArena();
  });

  el.btnErrFree.addEventListener("click", () => {
    state.errMode = "free";
    setSegmentActive([el.btnErrStop, el.btnErrFree], el.btnErrFree);
    focusTypingArena();
  });

  el.btnViewSentence.addEventListener("click", () => {
    state.view = "sentence";
    setSegmentActive([el.btnViewSentence, el.btnViewFull], el.btnViewSentence);
    buildPreRenderedDOM();
    focusTypingArena();
  });

  el.btnViewFull.addEventListener("click", () => {
    state.view = "full";
    setSegmentActive([el.btnViewSentence, el.btnViewFull], el.btnViewFull);
    buildPreRenderedDOM();
    focusTypingArena();
  });

  el.btnWordHint.addEventListener("click", () => {
    triggerCharHint(false);
    focusTypingArena();
  });

  el.btnResetSentence.addEventListener("click", () => {
    resetCurrentSentence();
    focusTypingArena();
  });
  el.btnPrevSent.addEventListener("click", () => {
    changeSentenceOffset(-1);
    focusTypingArena();
  });
  el.btnNextSent.addEventListener("click", () => {
    changeSentenceOffset(1);
    focusTypingArena();
  });

  el.btnSpeakSentence.addEventListener("click", () => {
    const curSent = state.sentences[state.currentSentenceIndex];
    if (curSent) speakText(curSent.text);
    focusTypingArena();
  });

  el.btnSpeakWord.addEventListener("click", () => {
    const wObj = state.sentences[state.currentSentenceIndex]?.words[state.currentWordIndex];
    if (wObj) speakText(wObj.text);
    focusTypingArena();
  });

  el.btnSpeakVn.addEventListener("click", () => {
    const curSent = state.sentences[state.currentSentenceIndex];
    if (curSent) speakText(curSent.translation, "vi-VN");
    focusTypingArena();
  });

  el.btnSpeakRate.addEventListener("click", () => {
    state.speechRate = state.speechRate === 0.9 ? 0.7 : state.speechRate === 0.7 ? 1.0 : 0.9;
    el.rateLabel.textContent = `${state.speechRate}x`;
    focusTypingArena();
  });

  // Inspector peek button strictly hints ONLY 1 current character
  el.btnToggleWordPeek.addEventListener("click", () => {
    triggerCharHint(false);
    focusTypingArena();
  });

  el.btnStudioTheme.addEventListener("click", () => {
    toggleStudioTheme();
    focusTypingArena();
  });

  // Custom Essay Drawer triggers
  el.btnOpenLibrary.addEventListener("click", () => openLibraryDrawer(false));
  document.querySelectorAll("[data-open-library]").forEach((link) => {
    link.addEventListener("click", () => {
      openLibraryDrawer(false);
    });
  });

  el.btnCloseLibrary.addEventListener("click", closeLibraryDrawer);

  if (el.btnClearForm) {
    el.btnClearForm.addEventListener("click", () => {
      clearEssayForm();
      el.inputCustomEn.focus();
    });
  }

  if (el.btnCancelEdit) {
    el.btnCancelEdit.addEventListener("click", () => {
      clearEssayForm();
    });
  }

  if (el.btnClearAllEssays) {
    el.btnClearAllEssays.addEventListener("click", () => {
      if (!deleteAllArmed) {
        deleteAllArmed = true;
        el.btnClearAllEssays.classList.add("is-armed");
        el.btnClearAllEssays.textContent = "Nhấn lại để xóa hết";
        clearTimeout(deleteAllArmedTimer);
        deleteAllArmedTimer = setTimeout(disarmDeleteAll, 3500);
        return;
      }
      disarmDeleteAll();
      state.savedEssays = [];
      saveEssaysToStorage();
      clearEssayForm();
      clearActiveEssay();
      renderSavedEssaysList();
      showToast("Đã xóa toàn bộ bài essay đã lưu.");
      el.inputCustomEn.focus();
    });
  }

  el.btnAutoTranslate.addEventListener("click", handleAutoTranslate);

  el.btnSaveCustom.addEventListener("click", () => {
    const enVal = normalizeEnglishText(el.inputCustomEn.value);
    const vnVal = el.inputCustomVn.value.trim();
    if (!enVal || !splitIntoSentences(enVal).length) {
      el.inputCustomEn.focus();
      showToast("Hãy dán đoạn văn tiếng Anh hợp lệ trước khi lưu.");
      return;
    }

    const title = el.inputEssayTitle.value.trim() || buildAutoTitle(enVal);
    const vnArray = vnVal
      ? vnVal
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
      : [];

    let targetEssay;
    if (state.editingEssayId) {
      const existing = state.savedEssays.find((item) => item.id === state.editingEssayId);
      if (existing) {
        existing.title = title;
        existing.en = enVal;
        existing.vn = vnArray;
        targetEssay = existing;
      }
    }

    if (!targetEssay) {
      targetEssay = {
        id: "essay-" + Date.now(),
        title,
        en: enVal,
        vn: vnArray,
      };
      state.savedEssays.unshift(targetEssay);
    }

    const wasEditing = Boolean(state.editingEssayId);
    saveEssaysToStorage();
    clearEssayForm();
    loadEssayObject(targetEssay);
    el.drawerLibrary.hidden = true;
    showToast(wasEditing ? `Đã cập nhật "${targetEssay.title}".` : `Đã lưu "${targetEssay.title}".`);
    focusTypingArena();
  });

  el.btnRestartEssay.addEventListener("click", () => {
    if (!state.sentences.length) return;
    resetState();
    buildPreRenderedDOM();
    focusTypingArena();
  });

  if (el.btnCloseCompletion) {
    el.btnCloseCompletion.addEventListener("click", () => {
      el.drawerCompletion.hidden = true;
    });
  }
}

function changeSentenceOffset(offset) {
  if (!state.sentences.length) return;
  const newIndex = state.currentSentenceIndex + offset;
  if (newIndex >= 0 && newIndex < state.sentences.length) {
    state.currentSentenceIndex = newIndex;
    state.currentWordIndex = 0;
    state.currentCharIndex = 0;
    state.consecutiveErrors = 0;
    buildPreRenderedDOM();
  }
}

function resetCurrentSentence() {
  if (!state.sentences.length) return;
  state.currentWordIndex = 0;
  state.currentCharIndex = 0;
  state.consecutiveErrors = 0;
  const curSent = state.sentences[state.currentSentenceIndex];
  if (curSent) {
    curSent.words.forEach((w) => {
      w.hintedCharIndices.clear();
      w.wrongChars.clear();
    });
  }
  buildPreRenderedDOM();
}

function deleteSavedEssay(essay) {
  disarmDeleteAll();
  state.savedEssays = state.savedEssays.filter((item) => item.id !== essay.id);
  saveEssaysToStorage();

  if (state.editingEssayId === essay.id) {
    clearEssayForm();
  }

  if (state.currentEssayId === essay.id) {
    if (state.savedEssays.length > 0) {
      loadEssayObject(state.savedEssays[0]);
    } else {
      clearActiveEssay();
      renderSavedEssaysList();
      el.drawerLibrary.hidden = false;
      el.inputCustomEn.focus();
    }
  } else {
    renderSavedEssaysList();
  }

  showToast(`Đã xóa bài "${essay.title}".`);
}

function renderSavedEssaysList() {
  el.essaySavedList.replaceChildren();

  if (el.btnClearAllEssays) {
    el.btnClearAllEssays.hidden = state.savedEssays.length < 2;
  }

  if (!state.savedEssays.length) {
    const emptyNote = document.createElement("div");
    emptyNote.className = "st-saved-empty";
    emptyNote.textContent =
      "Chưa có bài viết nào được lưu. Dán đoạn văn tiếng Anh ở khung bên dưới để tạo bài đầu tiên.";
    el.essaySavedList.appendChild(emptyNote);
    return;
  }

  const frag = document.createDocumentFragment();

  state.savedEssays.forEach((essay) => {
    const wrap = document.createElement("div");
    wrap.className =
      essay.id === state.currentEssayId ? "st-saved-item is-current" : "st-saved-item";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "st-saved-item__load";
    loadBtn.textContent = essay.title;
    loadBtn.addEventListener("click", () => {
      loadEssayObject(essay);
      closeLibraryDrawer();
    });
    wrap.appendChild(loadBtn);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "st-saved-item__edit";
    editBtn.setAttribute("aria-label", `Sửa ${essay.title}`);
    editBtn.title = "Sửa bài này";
    editBtn.textContent = "Sửa";
    editBtn.addEventListener("click", () => {
      state.editingEssayId = essay.id;
      el.inputEssayTitle.value = essay.title;
      el.inputCustomEn.value = essay.en;
      el.inputCustomVn.value = Array.isArray(essay.vn) ? essay.vn.join("\n") : "";
      if (el.btnCancelEdit) el.btnCancelEdit.hidden = false;
      if (el.btnSaveCustom) el.btnSaveCustom.textContent = "Cập nhật và luyện bài này";
      el.inputCustomEn.focus();
    });
    wrap.appendChild(editBtn);

    // Every essay — including the last remaining one — can be deleted
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "st-saved-item__del";
    delBtn.setAttribute("aria-label", `Xóa ${essay.title}`);
    delBtn.title = "Xóa bài này";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => deleteSavedEssay(essay));
    wrap.appendChild(delBtn);

    frag.appendChild(wrap);
  });

  el.essaySavedList.appendChild(frag);
}

async function translateSentenceMyMemory(trimmed) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|vi`,
      { signal: ctrl.signal }
    );
    const data = await res.json();
    return data?.responseData?.translatedText || "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

async function handleAutoTranslate() {
  const sentences = splitIntoSentences(el.inputCustomEn.value);
  if (!sentences.length) {
    el.inputCustomEn.focus();
    showToast("Hãy nhập văn bản tiếng Anh để tách câu và dịch.");
    return;
  }

  const prevLabel = el.btnAutoTranslate.textContent;
  el.btnAutoTranslate.textContent = "Đang dịch từng câu…";
  el.btnAutoTranslate.disabled = true;

  try {
    const results = await Promise.all(
      sentences.map(async (trimmed) => {
        const gtx = await translateTextGtx(trimmed);
        if (gtx) return gtx.replace(/\s+/g, " ").trim();
        const mm = await translateSentenceMyMemory(trimmed);
        return mm || trimmed;
      })
    );
    el.inputCustomVn.value = results.join("\n");
    showToast(`Đã tách và dịch ${sentences.length} câu.`);
  } finally {
    el.btnAutoTranslate.textContent = prevLabel;
    el.btnAutoTranslate.disabled = false;
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStudio, { once: true });
} else {
  initStudio();
}
