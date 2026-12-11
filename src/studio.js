/**
 * Vocaquill 120FPS Typing & Memorization Studio Engine
 * - Strict single-character hint engine (NEVER reveals whole words; advance only on correct input)
 * - Zero built-in sample essays: user enters, edits, translates, and deletes their own essays
 * - Pure GPU compositor updates (translate3d & scaleX, zero layout thrashing)
 * - Scoped keyboard handling & mobile/IME synchronized input
 * - Leak-free O(1) selection-to-speech & live background word meaning lookup for custom essays
 */

import { initVocabStudio } from "./vocab.js";

const STORAGE_ESSAYS_KEY = "essay_practice_list";
const STORAGE_STUDIO_TAB_KEY = "vocaquill_studio_tab";
const STORAGE_LAST_ESSAY_KEY = "vocaquill_last_essay_id";
const STORAGE_WORD_DICT_KEY = "vocaquill_word_dict_cache";
const STORAGE_PROGRESS_KEY = "vocaquill_essay_progress";
const STORAGE_SPEECH_RATE_KEY = "vocaquill_speech_rate";
const STORAGE_SPEECH_VOICE_KEY = "vocaquill_speech_voice_uri";
const STORAGE_SPEECH_PITCH_KEY = "vocaquill_speech_pitch";
const STORAGE_AUTO_SPEAK_KEY = "vocaquill_auto_speak_done";
const LEGACY_SAMPLE_IDS = new Set(["default-1", "default-2"]);

const SPEECH_RATES = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2];

const ACCENT_PRESETS = [
  { code: "ALL", locale: "en-US", short: "Tất cả", label: "Tất cả" },
  { code: "en-US", locale: "en-US", short: "US", label: "Anh-Mỹ (US)" },
  { code: "en-GB", locale: "en-GB", short: "UK", label: "Anh-Anh (UK)" },
  { code: "en-AU", locale: "en-AU", short: "AU", label: "Anh-Úc (AU)" },
  { code: "en-CA", locale: "en-CA", short: "CA", label: "Canada (CA)" },
  { code: "en-IE", locale: "en-IE", short: "IE", label: "Ireland (IE)" },
  { code: "en-IN", locale: "en-IN", short: "IN", label: "Ấn Độ (IN)" },
];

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
  speechRate: 1,
  speechPitch: 1,
  speechLocale: "en-US",
  speechAccentFilter: "ALL",
  speechVoiceURI: "",
  autoSpeakDone: true,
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
let progressSaveTimer = null;
let deleteAllArmedTimer = null;
let deleteAllArmed = false;
let lastScrolledChipWordIdx = -1;
let lastCompletedToastAt = 0;

let availableVoices = [];
let activeUtterance = null;
let activeSpeakTimer = null;
let speechToken = 0;
let isSpeakingSentence = false;
let activeStudioTab = "essay";
let vocabController = null;
let studioTabs = new Map();
const audioSettingsListeners = new Set();

const lastCaretStyle = { transform: "", height: "", opacity: "" };
const inFlightWordTranslations = new Set();
const el = {};

function cacheElements() {
  const ids = {
    studioApp: "studio-app",
    btnGlobalAudio: "btn-global-audio",
    globalAudioLabel: "global-audio-label",
    display: "essay-display",
    arena: "typing-wrapper",
    mobileInput: "mobile-typing-input",
    caret: "smooth-caret",
    progressBar: "essay-progress-bar",
    statWpm: "stat-wpm",
    statAcc: "stat-accuracy",
    statHints: "stat-hints",
    sentenceStepper: "sentence-stepper",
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
    selectSpeakRate: "select-speak-rate",
    speakSentenceLabel: "speak-sentence-label",
    voiceAudioPopover: "voice-audio-popover",
    btnTestVoice: "btn-test-voice",
    btnCloseAudioPop: "btn-close-audio-pop",
    audioRateChips: "audio-rate-chips",
    audioAccentChips: "audio-accent-chips",
    audioVoiceCount: "audio-voice-count",
    audioVoiceList: "audio-voice-list",
    audioPitchChips: "audio-pitch-chips",
    chkAutoSpeakDone: "chk-auto-speak-done",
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
    btnResetSentence: "btn-reset-sentence",
    btnPrevSent: "btn-prev-sent",
    btnNextSent: "btn-next-sent",
    btnToggleWordPeek: "btn-toggle-word-peek",
    btnOpenLibrary: "btn-open-essay-modal",
    currentEssayLabel: "current-essay-label",
    btnOpenSync: "btn-open-sync",
    drawerSync: "modal-sync",
    btnCloseSync: "btn-close-sync",
    syncDataSummary: "sync-data-summary",
    btnSyncExportFile: "btn-sync-export-file",
    syncFileInput: "sync-file-input",
    btnSyncImportFile: "btn-sync-import-file",
    btnSyncCopyCode: "btn-sync-copy-code",
    chkSyncReplace: "chk-sync-replace",
    inputSyncCode: "input-sync-code",
    btnSyncApplyCode: "btn-sync-apply-code",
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

  studioTabs = new Map(Array.from(document.querySelectorAll("[data-study-tab]"), (button) => [
    button.dataset.studyTab,
    { button, panel: document.getElementById(button.getAttribute("aria-controls")) },
  ]));
  for (const [k, id] of Object.entries(ids)) {
    el[k] = document.getElementById(id);
  }
}

function initStudio() {
  cacheElements();
  if (!el.studioApp || !el.display) return;

  initStudioTheme();
  loadWordDictCache();
  loadAudioPreferences();
  loadSavedEssaysFromStorage();

  setupEventListeners();
  initSpeechVoices();
  renderAudioRateChips();
  renderAudioAccentChips();
  syncAudioControlsUI();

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
  }

  const toggleSharedAudioPopover = (triggerBtn) => {
    if (el.voiceAudioPopover && !el.voiceAudioPopover.hidden) {
      closeAudioPopover(false);
      if (triggerBtn) triggerBtn.setAttribute("aria-expanded", "false");
    } else {
      openAudioPopover();
      if (triggerBtn) triggerBtn.setAttribute("aria-expanded", "true");
    }
  };

  // Initialize Personal Decks + Summit 2 ENT503 Vocabulary Studio (6 Quizlet Modes)
  vocabController = initVocabStudio({
    speakText,
    stopSpeech,
    showToast,
    getSpeechRate: () => state.speechRate,
    setSpeechRate: (r) => setSpeechRate(r, false),
    toggleAudioPopover: toggleSharedAudioPopover,
    isAudioPopoverOpen: () => Boolean(el.voiceAudioPopover && !el.voiceAudioPopover.hidden),
    onAudioSettingsChange: (cb) => {
      audioSettingsListeners.add(cb);
      cb(getCurrentAudioSnapshot());
    },
    getActiveTab: () => activeStudioTab,
    switchTab: setStudioTab,
  });

  // Resolve initial tab strictly among the two retained tabs: "essay" and "vocab"
  const resolveTabFromHashOrStorage = () => {
    const hash = String(window.location.hash || "").replace(/^#/, "").toLowerCase();
    if (hash === "vocab" || hash.startsWith("vocab")) return "vocab";
    if (hash === "essay" || hash.startsWith("essay")) return "essay";
    try {
      const savedTab = localStorage.getItem(STORAGE_STUDIO_TAB_KEY);
      if (savedTab === "vocab" || savedTab === "essay") return savedTab;
    } catch {}
    return "essay";
  };
  setStudioTab(resolveTabFromHashOrStorage(), false);

  window.addEventListener("hashchange", () => {
    const hash = String(window.location.hash || "").replace(/^#/, "").toLowerCase();
    if (hash === "vocab") setStudioTab("vocab", true);
    else if (hash === "essay") setStudioTab("essay", true);
  });

  const syncMobileKeyboardViewport = () => {
    const vv = window.visualViewport;
    if (vv) {
      const kbOpen = vv.height < window.innerHeight * 0.82 && window.innerWidth <= 900;
      document.documentElement.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      document.documentElement.dataset.kbOpen = kbOpen ? "true" : "false";
    }
    scheduleCaretUpdate();
  };

  window.addEventListener("resize", syncMobileKeyboardViewport, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncMobileKeyboardViewport, { passive: true });
    window.visualViewport.addEventListener("scroll", scheduleCaretUpdate, { passive: true });
    syncMobileKeyboardViewport();
  }
  el.arena.addEventListener("scroll", scheduleCaretUpdate, { passive: true });

  // Real-time live sync across multiple open tabs/windows on the same device
  window.addEventListener("storage", handleCrossTabStorageSync);

  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(scheduleCaretUpdate);
    ro.observe(el.display);
    ro.observe(el.arena);
  }
}

/* ---------------- Cross-Device Backup & Multi-Tab Live Sync ---------------- */
function collectSyncPayload() {
  let vocabDecks = [];
  let vocabProgress = {};
  let vocabAutoRead = "1";
  let ent503Scope = null;
  let ent503CustomUnits = null;
  try {
    vocabDecks = JSON.parse(localStorage.getItem("vocaquill_vocab_decks") || "[]");
    vocabProgress = JSON.parse(localStorage.getItem("vocaquill_vocab_progress") || "{}");
    vocabAutoRead = localStorage.getItem("vocaquill_vocab_auto_read") ?? "1";
    ent503Scope = JSON.parse(localStorage.getItem("vocaquill_ent503_scope") || "null");
    ent503CustomUnits = JSON.parse(localStorage.getItem("vocaquill_ent503_custom_units") || "null");
  } catch {}

  return {
    app: "vocaquill",
    v: 3,
    exportedAt: new Date().toISOString(),
    essays: state.savedEssays,
    essayProgress: loadAllEssayProgress(),
    vocabDecks: Array.isArray(vocabDecks) ? vocabDecks : [],
    vocabProgress: vocabProgress && typeof vocabProgress === "object" ? vocabProgress : {},
    ent503Scope,
    ent503CustomUnits: Array.isArray(ent503CustomUnits) ? ent503CustomUnits : null,
    wordDictCache,
    prefs: {
      theme: el.studioApp?.dataset.studioTheme === "dark" ? "dark" : "light",
      speechLocale: state.speechLocale,
      speechRate: state.speechRate,
      speechPitch: state.speechPitch,
      autoSpeakDone: state.autoSpeakDone,
      vocabAutoRead,
    },
  };
}

function encodeSyncCode(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return "VQ1:" + btoa(bin);
}

function decodeSyncPayload(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) throw new Error("EMPTY");
  let jsonStr = trimmed;
  if (trimmed.startsWith("VQ1:")) {
    const b64 = trimmed.slice(4).replace(/\s+/g, "");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    jsonStr = new TextDecoder().decode(bytes);
  }
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== "object") throw new Error("INVALID");
  if (!Array.isArray(parsed.essays) && !Array.isArray(parsed.vocabDecks)) {
    throw new Error("INVALID");
  }
  return parsed;
}

function applySyncPayload(payload, replaceMode = false) {
  const incomingEssays = Array.isArray(payload.essays)
    ? payload.essays.filter((it) => it && typeof it.id === "string" && typeof it.en === "string" && it.en.trim())
    : [];
  const incomingDecks = Array.isArray(payload.vocabDecks)
    ? payload.vocabDecks.filter((d) => d && typeof d.id === "string" && Array.isArray(d.items) && d.items.length)
    : [];

  // 1. Essays
  if (replaceMode) {
    state.savedEssays = incomingEssays;
  } else {
    const byId = new Map(state.savedEssays.map((e) => [e.id, e]));
    incomingEssays.forEach((e) => byId.set(e.id, e));
    state.savedEssays = Array.from(byId.values());
  }
  saveEssaysToStorage();

  // 2. Essay progress
  try {
    const nextEssayProg = replaceMode ? {} : loadAllEssayProgress();
    if (payload.essayProgress && typeof payload.essayProgress === "object") {
      Object.assign(nextEssayProg, payload.essayProgress);
    }
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(nextEssayProg));
  } catch {}

  // 3. Vocab decks & progress
  try {
    let existingDecks = [];
    if (!replaceMode) {
      const raw = localStorage.getItem("vocaquill_vocab_decks");
      if (raw) existingDecks = JSON.parse(raw) || [];
    }
    const deckMap = new Map(
      (Array.isArray(existingDecks) ? existingDecks : []).map((d) => [d.id, d])
    );
    incomingDecks.forEach((d) => deckMap.set(d.id, d));
    localStorage.setItem("vocaquill_vocab_decks", JSON.stringify(Array.from(deckMap.values())));

    let nextVocabProg = {};
    if (!replaceMode) {
      const rawP = localStorage.getItem("vocaquill_vocab_progress");
      if (rawP) nextVocabProg = JSON.parse(rawP) || {};
    }
    if (payload.vocabProgress && typeof payload.vocabProgress === "object") {
      Object.assign(nextVocabProg, payload.vocabProgress);
    }
    localStorage.setItem("vocaquill_vocab_progress", JSON.stringify(nextVocabProg));
  } catch {}

  // 4. Dictionary cache
  if (payload.wordDictCache && typeof payload.wordDictCache === "object") {
    Object.assign(wordDictCache, payload.wordDictCache);
    saveWordDictCache();
  }

  // 4b. ENT503 scope & custom re-imported units (if present)
  try {
    if (payload.ent503Scope && typeof payload.ent503Scope === "object") {
      localStorage.setItem("vocaquill_ent503_scope", JSON.stringify(payload.ent503Scope));
    }
    if (Array.isArray(payload.ent503CustomUnits) && payload.ent503CustomUnits.length) {
      localStorage.setItem("vocaquill_ent503_custom_units", JSON.stringify(payload.ent503CustomUnits));
    }
  } catch {}

  // 5. Preferences
  if (payload.prefs && typeof payload.prefs === "object") {
    const p = payload.prefs;
    if (p.theme === "dark") {
      el.studioApp.dataset.studioTheme = "dark";
    } else if (p.theme === "light") {
      delete el.studioApp.dataset.studioTheme;
    }
    try {
      if (p.theme) localStorage.setItem("vocaquill_studio_theme", p.theme);
      if (p.vocabAutoRead === "0" || p.vocabAutoRead === "1") {
        localStorage.setItem("vocaquill_vocab_auto_read", p.vocabAutoRead);
      }
    } catch {}
    if (typeof p.speechLocale === "string" && /^en-[A-Z]{2}$/i.test(p.speechLocale)) {
      state.speechLocale = p.speechLocale;
    }
    if (Number.isFinite(Number(p.speechRate)) && SPEECH_RATES.includes(Number(p.speechRate))) {
      state.speechRate = Number(p.speechRate);
    }
    if (Number.isFinite(Number(p.speechPitch)) && p.speechPitch >= 0.8 && p.speechPitch <= 1.25) {
      state.speechPitch = Number(p.speechPitch);
    }
    if (typeof p.autoSpeakDone === "boolean") {
      state.autoSpeakDone = p.autoSpeakDone;
    }
    saveAudioPreferences();
    syncAudioControlsUI();
  }

  // Live refresh both Essay and Vocab studios
  if (state.savedEssays.length > 0) {
    const keepEssay =
      state.savedEssays.find((e) => e.id === state.currentEssayId) || state.savedEssays[0];
    loadEssayObject(keepEssay, true);
    if (el.drawerLibrary) el.drawerLibrary.hidden = true;
  } else {
    clearActiveEssay();
    renderSavedEssaysList();
  }
  vocabController?.reloadFromStorage();
  updateSyncSummary();
}

function updateSyncSummary() {
  if (!el.syncDataSummary) return;
  const vStats = vocabController?.getStats() || { deckCount: 0, totalWords: 0, ent503Words: 952 };
  el.syncDataSummary.textContent =
    `Hiện có: ${state.savedEssays.length} bài essay · Bộ từ Summit 2 – ENT503 (${vStats.ent503Words || 952} mục) · ${vStats.deckCount} bộ từ cá nhân (${vStats.totalWords} từ)`;
}

function openSyncDrawer() {
  closeAudioPopover(false);
  hideSelectionToolbar();
  updateSyncSummary();
  if (el.drawerSync) el.drawerSync.hidden = false;
}

function closeSyncDrawer() {
  if (el.drawerSync) el.drawerSync.hidden = true;
  focusTypingArena();
}

function handleCrossTabStorageSync(e) {
  if (!e || !e.key) return;
  if (e.key === "vocaquill_studio_theme") {
    if (e.newValue === "dark") el.studioApp.dataset.studioTheme = "dark";
    else delete el.studioApp.dataset.studioTheme;
    return;
  }
  if (
    e.key === "essay_speech_locale" ||
    e.key === STORAGE_SPEECH_RATE_KEY ||
    e.key === STORAGE_SPEECH_VOICE_KEY ||
    e.key === STORAGE_SPEECH_PITCH_KEY ||
    e.key === STORAGE_AUTO_SPEAK_KEY
  ) {
    loadAudioPreferences();
    syncAudioControlsUI();
    renderAudioVoiceList();
    return;
  }
  if (e.key === STORAGE_ESSAYS_KEY || e.key === STORAGE_PROGRESS_KEY) {
    loadSavedEssaysFromStorage();
    if (state.savedEssays.length > 0) {
      const keep =
        state.savedEssays.find((item) => item.id === state.currentEssayId) || state.savedEssays[0];
      loadEssayObject(keep, true);
    } else {
      clearActiveEssay();
      renderSavedEssaysList();
    }
    return;
  }
  if (
    e.key === "vocaquill_vocab_decks" ||
    e.key === "vocaquill_vocab_progress" ||
    e.key === "vocaquill_vocab_auto_read" ||
    e.key === "vocaquill_ent503_scope" ||
    e.key === "vocaquill_ent503_custom_units"
  ) {
    vocabController?.reloadFromStorage();
    return;
  }
}

function setStudioTab(tab, persist = true) {
  const nextTab = studioTabs.has(tab) ? tab : "essay";
  if (nextTab !== activeStudioTab) {
    stopSpeech();
    closeAudioPopover(false);
    hideSelectionToolbar();
    if (activeStudioTab === "vocab") {
      vocabController?.onTabDeactivated?.();
    }
  }
  activeStudioTab = nextTab;
  for (const [key, { button, panel }] of studioTabs) {
    const selected = key === nextTab;
    panel.hidden = !selected;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  const { button, panel } = studioTabs.get(nextTab);
  panel.dispatchEvent(new Event("study-activate"));
  const tabBar = button.parentElement;
  if (tabBar) {
    const offset = button.getBoundingClientRect().left - tabBar.getBoundingClientRect().left;
    if (offset < 0) tabBar.scrollLeft += offset;
    else if (offset + button.offsetWidth > tabBar.clientWidth) {
      tabBar.scrollLeft += offset + button.offsetWidth - tabBar.clientWidth;
    }
  }
  if (persist) {
    window.scrollTo({ top: 0, behavior: "instant" });
    try {
      localStorage.setItem(STORAGE_STUDIO_TAB_KEY, nextTab);
      if (window.location.hash !== `#${nextTab}`) {
        history.replaceState(null, "", `#${nextTab}`);
      }
    } catch {}
  }

  if (nextTab === "vocab") {
    vocabController?.onTabActivated();
  } else if (nextTab === "essay") {
    scheduleCaretUpdate();
    focusTypingArena();
  }
}

function getCurrentAudioSnapshot() {
  const pinnedVoice = state.speechVoiceURI
    ? availableVoices.find((v) => v.voiceURI === state.speechVoiceURI) || null
    : null;
  const accentShort = pinnedVoice
    ? getAccentShortFromLang(pinnedVoice.lang)
    : getAccentShortFromLang(state.speechLocale);
  const voiceBadge = pinnedVoice
    ? `${accentShort} · ${formatVoiceDisplayName(pinnedVoice).split(/\s+/)[0]}`
    : accentShort;
  return {
    rate: state.speechRate,
    locale: state.speechLocale,
    voiceBadge,
  };
}

function initStudioTheme() {
  try {
    const saved = localStorage.getItem("vocaquill_studio_theme");
    if (saved === "dark") {
      el.studioApp.dataset.studioTheme = "dark";
      document.documentElement.dataset.studyTheme = "dark";
    }
  } catch {}
}

function toggleStudioTheme() {
  const isDark = el.studioApp.dataset.studioTheme === "dark";
  if (isDark) {
    delete el.studioApp.dataset.studioTheme;
    delete document.documentElement.dataset.studyTheme;
  } else {
    el.studioApp.dataset.studioTheme = "dark";
    document.documentElement.dataset.studyTheme = "dark";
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

function loadAllEssayProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return {};
}

function saveEssayProgressNow() {
  clearTimeout(progressSaveTimer);
  if (!state.currentEssayId || !state.sentences.length) return;
  try {
    const all = loadAllEssayProgress();
    all[state.currentEssayId] = {
      currentSentenceIndex: state.currentSentenceIndex,
      sentences: state.sentences.map((s) => ({
        isCompleted: Boolean(s.isCompleted),
        typedCharIndex: s.isCompleted ? s.charCount : Math.min(s.charCount, s.typedCharIndex || 0),
        typedWordIndex: s.typedWordIndex || 0,
        wrongChars: s.words
          .map((w, wIdx) => (w.wrongChars.size ? [wIdx, Array.from(w.wrongChars.entries())] : null))
          .filter(Boolean),
      })),
    };
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(all));
  } catch {}
}

function scheduleEssayProgressSave() {
  clearTimeout(progressSaveTimer);
  progressSaveTimer = setTimeout(saveEssayProgressNow, 260);
}

function clearEssayProgress(essayId) {
  if (!essayId) return;
  try {
    const all = loadAllEssayProgress();
    if (essayId in all) {
      delete all[essayId];
      localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(all));
    }
  } catch {}
}

function syncCurrentSentenceProgress(saveImmediately = false) {
  const curSent = state.sentences[state.currentSentenceIndex];
  if (!curSent) return;
  curSent.typedCharIndex = Math.min(curSent.charCount, Math.max(0, state.currentCharIndex));
  curSent.typedWordIndex = Math.min(
    Math.max(0, curSent.words.length - 1),
    Math.max(0, state.currentWordIndex)
  );
  if (curSent.charCount > 0 && curSent.typedCharIndex >= curSent.charCount) {
    curSent.isCompleted = true;
  }
  if (saveImmediately) {
    saveEssayProgressNow();
  } else {
    scheduleEssayProgressSave();
  }
}

function restoreEssayProgress(essayId) {
  if (!essayId || !state.sentences.length) return;
  const saved = loadAllEssayProgress()[essayId];
  if (!saved || !Array.isArray(saved.sentences) || saved.sentences.length !== state.sentences.length) {
    return;
  }

  saved.sentences.forEach((entry, sIdx) => {
    const sent = state.sentences[sIdx];
    if (!sent || !entry) return;
    sent.isCompleted = Boolean(entry.isCompleted);
    sent.typedCharIndex = sent.isCompleted
      ? sent.charCount
      : Math.min(sent.charCount, Math.max(0, Number(entry.typedCharIndex) || 0));
    sent.typedWordIndex = Math.min(
      Math.max(0, sent.words.length - 1),
      Math.max(0, Number(entry.typedWordIndex) || 0)
    );
    if (Array.isArray(entry.wrongChars)) {
      entry.wrongChars.forEach(([wIdx, pairs]) => {
        const wObj = sent.words[wIdx];
        if (!wObj || !Array.isArray(pairs)) return;
        pairs.forEach(([cIdx, ch]) => {
          if (typeof cIdx === "number" && typeof ch === "string") {
            wObj.wrongChars.set(cIdx, ch);
          }
        });
      });
    }
  });

  const savedIdx = Math.min(
    state.sentences.length - 1,
    Math.max(0, Number(saved.currentSentenceIndex) || 0)
  );
  state.currentSentenceIndex = savedIdx;
  const activeSent = state.sentences[savedIdx];
  state.currentCharIndex = activeSent.isCompleted ? activeSent.charCount : activeSent.typedCharIndex;
  state.currentWordIndex = activeSent.typedWordIndex;
  state.isCompleted = state.sentences.every((s) => s.isCompleted);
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
  if (el.sentenceStepper) el.sentenceStepper.classList.remove("is-done");
  if (el.btnPrevSent) el.btnPrevSent.disabled = true;
  if (el.btnNextSent) el.btnNextSent.disabled = true;
  if (el.btnWordHint) el.btnWordHint.disabled = true;
  if (el.btnToggleWordPeek) el.btnToggleWordPeek.disabled = true;
  el.currentSentenceNum.textContent = "0";
  el.totalSentencesNum.textContent = "0";
  el.sentenceProgressPercent.textContent = "0%";
  el.progressBar.style.transform = "scaleX(0)";
  el.currentSentenceVn.textContent =
    "Chưa có bài viết nào. Dán đoạn tiếng Anh của bạn để tách câu và bắt đầu luyện gõ.";
  el.targetWordEn.textContent = "—";
  el.targetWordVn.textContent = "Chưa có bài viết";
  el.wordLengthBadge.textContent = "0 ký tự";
  el.caret.hidden = true;
  el.caret.style.opacity = "0";
  lastCaretStyle.opacity = "0";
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
    "Dán bài essay tiếng Anh của bạn để tách câu, dịch nghĩa và luyện gõ từng ký tự.";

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

function loadEssayObject(essayObj, shouldRestoreProgress = true) {
  if (!essayObj) {
    clearActiveEssay();
    renderSavedEssaysList();
    return;
  }
  stopSpeech();
  state.currentEssayId = essayObj.id;
  saveLastEssayId(essayObj.id);
  if (el.currentEssayLabel) {
    el.currentEssayLabel.textContent = essayObj.title;
  }
  parseEssayText(essayObj.en, essayObj.vn || [], shouldRestoreProgress ? essayObj.id : null);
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

function parseEssayText(rawEn, vnArray = [], restoreEssayId = null) {
  const rawSentences = splitIntoSentences(rawEn);
  hideSelectionToolbar();

  if (!rawSentences.length) {
    clearActiveEssay();
    return;
  }

  let totalChars = 0;
  state.sentences = rawSentences.map((trimmedSent, sIdx) => {
    const wordsRaw = trimmedSent.match(/[a-zA-Z0-9'-]+|[^a-zA-Z0-9'\-\s]+/g) || [];
    let sentCharCursor = 0;

    const wordObjects = wordsRaw.map((wStr) => {
      const isWord = /[a-zA-Z0-9]/.test(wStr);
      const localMeaning = isWord ? lookupLocalMeaning(wStr) : "";
      const sentCharStart = sentCharCursor;
      sentCharCursor += wStr.length;
      totalChars += wStr.length;
      return {
        text: wStr,
        isWord,
        meaning: isWord ? localMeaning || "từ vựng ngữ cảnh" : "",
        hasMeaning: !isWord || Boolean(localMeaning),
        hintedCharIndices: new Set(),
        wrongChars: new Map(),
        sentCharStart,
        sentCharEnd: sentCharCursor,
        charStartIndex: sentCharStart,
        charEndIndex: sentCharCursor,
      };
    });

    return {
      text: trimmedSent,
      words: wordObjects,
      charCount: sentCharCursor,
      translation: vnArray[sIdx] || `Chưa có bản dịch câu ${sIdx + 1}`,
      isCompleted: false,
      typedCharIndex: 0,
      typedWordIndex: 0,
    };
  });

  state.totalEssayChars = Math.max(1, totalChars);
  resetState();
  if (restoreEssayId) {
    restoreEssayProgress(restoreEssayId);
  }
  buildPreRenderedDOM(false);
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
  lastScrolledChipWordIdx = -1;

  state.sentences.forEach((s) => {
    s.isCompleted = false;
    s.typedCharIndex = 0;
    s.typedWordIndex = 0;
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
  for (let i = 0; i < state.sentences.length; i++) {
    const s = state.sentences[i];
    if (i === state.currentSentenceIndex) {
      completedChars += s.isCompleted ? s.charCount : state.currentCharIndex;
    } else {
      completedChars += s.isCompleted ? s.charCount : s.typedCharIndex || 0;
    }
  }

  const curSent = state.sentences[state.currentSentenceIndex];
  const isSentDone = Boolean(curSent && curSent.isCompleted);
  const ratio = state.isCompleted
    ? 1
    : Math.min(1, Math.max(0, completedChars / state.totalEssayChars));
  const sentenceRatio = isSentDone
    ? 100
    : state.flatChars.length
      ? Math.round((state.currentCharIndex / state.flatChars.length) * 100)
      : 0;

  if (el.sentenceStepper) {
    el.sentenceStepper.classList.toggle("is-done", isSentDone);
  }
  el.sentenceProgressPercent.textContent = isSentDone ? "✓ Đã gõ" : `${sentenceRatio}%`;
  el.progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

function triggerSentenceTransition() {
  if (!el.display) return;
  el.display.classList.remove("is-transitioning");
  void el.display.offsetWidth;
  el.display.classList.add("is-transitioning");
}

function buildPreRenderedDOM(animateTransition = false) {
  if (!state.sentences.length) {
    clearActiveEssay();
    return;
  }
  window.getSelection()?.removeAllRanges();
  hideSelectionToolbar();

  const currentSentence = state.sentences[state.currentSentenceIndex];
  const isCurrentSentDone = Boolean(currentSentence && currentSentence.isCompleted);

  el.totalSentencesNum.textContent = String(state.sentences.length);
  el.currentSentenceNum.textContent = String(state.currentSentenceIndex + 1);
  if (el.btnPrevSent) el.btnPrevSent.disabled = state.currentSentenceIndex <= 0;
  if (el.btnNextSent) el.btnNextSent.disabled = state.currentSentenceIndex >= state.sentences.length - 1;
  el.currentSentenceVn.textContent = currentSentence ? currentSentence.translation : "";

  el.display.replaceChildren();
  state.flatChars = [];
  state.renderedSpeechChars = [];
  prevActiveWordWrapper = null;
  lastScrolledChipWordIdx = -1;

  const sentencesToRender =
    state.view === "sentence"
      ? [{ sentIndex: state.currentSentenceIndex, data: currentSentence }]
      : state.sentences.map((data, sIdx) => ({ sentIndex: sIdx, data }));

  const fragment = document.createDocumentFragment();

  sentencesToRender.forEach(({ sentIndex, data }) => {
    const isCurrentSent = sentIndex === state.currentSentenceIndex;

    const sentenceBlock = document.createElement("span");
    sentenceBlock.className = isCurrentSent
      ? "sentence-block"
      : data.isCompleted
        ? "sentence-block is-done-block"
        : "sentence-block is-dim";

    let sourceCursor = 0;
    let sentCharIdx = 0;
    data.words.forEach((wObj, wIdx) => {
      const locatedAt = data.text.indexOf(wObj.text, sourceCursor);
      const wordStart = locatedAt >= 0 ? locatedAt : sourceCursor;
      sourceCursor = wordStart + wObj.text.length;

      if (isCurrentSent) {
        wObj.charStartIndex = state.flatChars.length;
      }

      const wordWrapper = document.createElement("span");
      const isActiveWord = isCurrentSent && !data.isCompleted && wIdx === state.currentWordIndex;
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
            typedWrongChar:
              data.isCompleted || flatIdx < state.currentCharIndex ? preservedWrong : "",
          });
        }

        state.renderedSpeechChars.push({
          domSpan: charSpan,
          sentIndex,
          sentCharIdx,
          offset: wordStart + cIdx,
          char: targetChar,
          charIndex: cIdx,
          wordIndex: wIdx,
          isWord: wObj.isWord,
        });

        sentCharIdx++;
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

  if (state.view === "sentence" && isCurrentSentDone) {
    const doneBanner = document.createElement("div");
    doneBanner.className = "st-sent-done-banner";

    const msg = document.createElement("span");
    msg.textContent = "✓ Đã gõ xong câu này";

    const acts = document.createElement("div");
    acts.className = "st-sent-done-banner__acts";

    const redoBtn = document.createElement("button");
    redoBtn.type = "button";
    redoBtn.className = "st-ctrl";
    redoBtn.textContent = "Gõ lại câu này";
    redoBtn.addEventListener("click", () => {
      resetCurrentSentence();
      focusTypingArena();
    });
    acts.appendChild(redoBtn);

    if (state.currentSentenceIndex + 1 < state.sentences.length) {
      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "st-ctrl st-ctrl--accent";
      nextBtn.textContent = "Câu tiếp theo ›";
      nextBtn.addEventListener("click", () => {
        changeSentenceOffset(1);
        focusTypingArena();
      });
      acts.appendChild(nextBtn);
    }

    doneBanner.append(msg, acts);
    fragment.appendChild(doneBanner);
  }

  el.display.appendChild(fragment);
  if (animateTransition) triggerSentenceTransition();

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
      const { domSpan, char, isWord, charIndex, sentIndex, sentCharIdx, wordIndex } = item;
      const sent = state.sentences[sentIndex];
      const wObj = sent?.words[wordIndex];
      const isTyped = Boolean(sent && (sent.isCompleted || sentCharIdx < (sent.typedCharIndex || 0)));

      if (isTyped) {
        const wrongCh = wObj?.wrongChars?.get(charIndex) || "";
        if (wrongCh) {
          domSpan.textContent = wrongCh;
          domSpan.className = "char-span char-wrong";
        } else {
          domSpan.textContent = char;
          domSpan.className = "char-span char-correct";
        }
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

function setCaretAndPillHidden() {
  if (el.caret) {
    el.caret.hidden = true;
    if (lastCaretStyle.opacity !== "0") {
      el.caret.style.opacity = "0";
      lastCaretStyle.opacity = "0";
    }
  }
  if (prevActiveWordWrapper) {
    prevActiveWordWrapper.classList.remove("active-word");
    prevActiveWordWrapper = null;
  }
}

function updateCaretAndPillPosition() {
  const curSent = state.sentences[state.currentSentenceIndex];
  if (!state.flatChars.length || !el.arena || (curSent && curSent.isCompleted)) {
    setCaretAndPillHidden();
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

  const relBottom = spanRect.bottom - arenaRect.top;
  const relTop = spanRect.top - arenaRect.top;
  const arenaViewH = el.arena.clientHeight;

  // Phase 2: Dirty-checked GPU Compositor Writes
  const nextCaretTransform = `translate3d(${caretX.toFixed(1)}px, ${caretY.toFixed(1)}px, 0)`;
  const nextCaretHeight = `${caretH.toFixed(1)}px`;

  el.caret.hidden = false;
  if (lastCaretStyle.opacity !== "1") {
    el.caret.style.opacity = "1";
    lastCaretStyle.opacity = "1";
  }
  if (lastCaretStyle.transform !== nextCaretTransform) {
    el.caret.style.transform = nextCaretTransform;
    lastCaretStyle.transform = nextCaretTransform;
  }
  if (lastCaretStyle.height !== nextCaretHeight) {
    el.caret.style.height = nextCaretHeight;
    lastCaretStyle.height = nextCaretHeight;
  }

  if (activeWordWrapper && activeWordWrapper !== prevActiveWordWrapper) {
    if (prevActiveWordWrapper) prevActiveWordWrapper.classList.remove("active-word");
    activeWordWrapper.classList.add("active-word");
    prevActiveWordWrapper = activeWordWrapper;
  }

  if (arenaViewH > 60) {
    if (relBottom > arenaViewH - 24) {
      el.arena.scrollTop += relBottom - arenaViewH + 40;
    } else if (relTop < 24 && scrollTop > 0) {
      el.arena.scrollTop = Math.max(0, scrollTop + relTop - 32);
    }
  }
  if (el.mobileInput) {
    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const clampedTop = Math.max(48, Math.min(vvH - 36, Math.round(spanRect.top)));
    el.mobileInput.style.top = `${clampedTop}px`;
  }
}

/**
 * Returns true ONLY if every character of the word was typed accurately (no wrong chars).
 */
function isWordCompletedCorrectly(sIdx, wIdx) {
  const sent = state.sentences[sIdx];
  const word = sent?.words[wIdx];
  if (!sent || !word) return false;

  if (sIdx === state.currentSentenceIndex) {
    if (!sent.isCompleted && state.currentCharIndex < word.charEndIndex) return false;
    for (let i = word.charStartIndex; i < word.charEndIndex; i++) {
      const item = state.flatChars[i];
      if (item && item.typedWrongChar) return false;
    }
    return word.wrongChars.size === 0;
  }

  if (!sent.isCompleted && (sent.typedCharIndex || 0) < word.sentCharEnd) return false;
  return word.wrongChars.size === 0;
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

  const isSentDone = Boolean(currentSentence.isCompleted);
  if (el.btnWordHint) el.btnWordHint.disabled = isSentDone;
  if (el.btnToggleWordPeek) el.btnToggleWordPeek.disabled = isSentDone;

  if (isSentDone) {
    const wordCount = currentSentence.words.filter((w) => w.isWord).length;
    el.wordLengthBadge.textContent = `${wordCount} từ đã gõ`;
    el.targetWordEn.textContent = "✓ Đã gõ xong";
    el.targetWordVn.textContent =
      "Câu này đã hoàn thành. Nhấn › để tiếp tục hoặc Làm lại (Esc) nếu muốn gõ lại.";
    return;
  }

  const activeWordObj = currentSentence.words[state.currentWordIndex];
  if (!activeWordObj) return;

  const cleanWord = activeWordObj.text.toLowerCase().replace(/[^a-z0-9]/g, "");
  el.wordLengthBadge.textContent = `${cleanWord.length || activeWordObj.text.length} ký tự`;

  if (activeWordObj.isWord) {
    const meaning = activeWordObj.meaning || lookupMeaning(activeWordObj.text);
    el.targetWordEn.textContent = getMaskedWordDisplay(
      activeWordObj,
      state.currentSentenceIndex,
      state.currentWordIndex
    );
    el.targetWordVn.textContent = meaning;
  } else {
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

function syncBreakdownChipsStatus(forceScroll = false) {
  const curSent = state.sentences[state.currentSentenceIndex];
  const isSentDone = Boolean(curSent && curSent.isCompleted);
  let activeChipEl = null;

  for (let i = 0; i < breakdownChips.length; i++) {
    const item = breakdownChips[i];
    const isDone = isWordCompletedCorrectly(state.currentSentenceIndex, item.wordIdx);
    const isActive = !isSentDone && item.wordIdx === state.currentWordIndex;

    const nextClass = isActive
      ? "st-chip is-active"
      : isDone
        ? "st-chip is-done"
        : "st-chip";

    if (item.chipEl.className !== nextClass) {
      item.chipEl.className = nextClass;
    }

    if (isActive) activeChipEl = item.chipEl;

    let nextText;
    if (isDone) {
      nextText = `✓ ${item.cleanText}`;
    } else if (state.mode === "ghost") {
      nextText = item.cleanText;
    } else if (isActive) {
      // Strictly progressive masked display — NEVER reveals the whole active word!
      nextText = getMaskedWordDisplay(
        item.wordObj,
        state.currentSentenceIndex,
        item.wordIdx
      );
    } else if (state.mode === "first") {
      nextText = `${item.cleanText[0]}…`;
    } else {
      nextText = "•••";
    }

    if (item.enSpan.textContent !== nextText) {
      item.enSpan.textContent = nextText;
    }
  }

  // Only read layout & scroll chip strip when active word actually changes (zero per-keystroke reflow)
  if (activeChipEl && (forceScroll || lastScrolledChipWordIdx !== state.currentWordIndex)) {
    lastScrolledChipWordIdx = state.currentWordIndex;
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
  if (!state.flatChars.length) return;

  const activeSent = state.sentences[state.currentSentenceIndex];
  if (activeSent && activeSent.isCompleted) {
    const now = performance.now();
    if (now - lastCompletedToastAt > 2000) {
      lastCompletedToastAt = now;
      showToast("Câu này đã gõ xong — nhấn Làm lại (Esc) để gõ lại hoặc › để sang câu tiếp.");
    }
    return;
  }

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
    if (state.sentences[state.currentSentenceIndex]?.isCompleted || state.isCompleted) return;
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

  let sentenceAdvanced = false;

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
    sentenceAdvanced = advanceCharPosition();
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
      sentenceAdvanced = advanceCharPosition();
    }
    updateMetrics();
  }

  if (!sentenceAdvanced) {
    syncCurrentSentenceProgress(false);
    updateOverallProgress();
    syncBreakdownChipsStatus();
    updateWordRecognitionCard();
    scheduleCaretUpdate();
  }
}

function handleBackspace() {
  if (state.errMode !== "free" || state.currentCharIndex <= 0) return;

  const curSentence = state.sentences[state.currentSentenceIndex];
  const curSentWords = curSentence ? curSentence.words : [];
  const wasCompleted = Boolean(curSentence && curSentence.isCompleted);

  if (curSentence && curSentence.isCompleted) {
    curSentence.isCompleted = false;
    state.isCompleted = false;
  }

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

  syncCurrentSentenceProgress(false);
  if (wasCompleted) {
    buildPreRenderedDOM(false);
    return;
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
    return false;
  }

  finishCurrentSentence();
  return true;
}

function findNextUncompletedSentenceIndex(fromIndex) {
  for (let i = fromIndex + 1; i < state.sentences.length; i++) {
    if (!state.sentences[i].isCompleted) return i;
  }
  for (let i = 0; i < fromIndex; i++) {
    if (!state.sentences[i].isCompleted) return i;
  }
  return -1;
}

function finishCurrentSentence() {
  const finishedSent = state.sentences[state.currentSentenceIndex];
  if (finishedSent) {
    finishedSent.isCompleted = true;
    finishedSent.typedCharIndex = finishedSent.charCount;
    finishedSent.typedWordIndex = Math.max(0, finishedSent.words.length - 1);
    if (state.autoSpeakDone) {
      speakText(finishedSent.text);
    }
  }

  const nextUnfinished = findNextUncompletedSentenceIndex(state.currentSentenceIndex);
  if (nextUnfinished >= 0) {
    const wrappedBack = nextUnfinished < state.currentSentenceIndex;
    state.currentSentenceIndex = nextUnfinished;
    const nextSent = state.sentences[nextUnfinished];
    state.currentCharIndex = Math.min(nextSent.charCount, nextSent.typedCharIndex || 0);
    state.currentWordIndex = nextSent.typedWordIndex || 0;
    state.consecutiveErrors = 0;
    saveEssayProgressNow();
    buildPreRenderedDOM(true);
    if (wrappedBack) {
      showToast(`Chuyển sang câu ${nextUnfinished + 1} chưa hoàn thành.`);
    }
  } else {
    saveEssayProgressNow();
    buildPreRenderedDOM(false);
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
  const curSentence = state.sentences[state.currentSentenceIndex];
  if (!curSentence || curSentence.isCompleted || !state.flatChars.length) return false;
  const curCharItem = state.flatChars[state.currentCharIndex];
  if (!curCharItem || !curCharItem.isWord) return false;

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
      const sent = state.sentences[item.sentIndex];
      const wObj = sent?.words[item.wordIndex];
      if (!sent) {
        hasHiddenChar = true;
      } else if (item.sentIndex === state.currentSentenceIndex) {
        const flatIdx = wObj ? wObj.charStartIndex + item.charIndex : -1;
        const flatItem = flatIdx >= 0 ? state.flatChars[flatIdx] : null;
        const isTypedCorrect =
          sent.isCompleted
            ? !wObj?.wrongChars?.has(item.charIndex)
            : flatIdx >= 0 && flatIdx < state.currentCharIndex && !flatItem?.typedWrongChar;
        if (!isTypedCorrect) {
          hasHiddenChar = true;
        }
      } else {
        const isTypedOther =
          (sent.isCompleted || item.sentCharIdx < (sent.typedCharIndex || 0)) &&
          !wObj?.wrongChars?.has(item.charIndex);
        if (!isTypedOther) {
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

/* ---------------- Multi-Speed & Multi-Voice Audio Engine ---------------- */
function loadAudioPreferences() {
  try {
    const savedLocale = localStorage.getItem("essay_speech_locale");
    if (savedLocale && /^en-[A-Z]{2}$/i.test(savedLocale)) {
      state.speechLocale = savedLocale;
    }
    const savedRate = parseFloat(localStorage.getItem(STORAGE_SPEECH_RATE_KEY));
    if (Number.isFinite(savedRate) && SPEECH_RATES.includes(savedRate)) {
      state.speechRate = savedRate;
    }
    const savedVoice = localStorage.getItem(STORAGE_SPEECH_VOICE_KEY);
    if (typeof savedVoice === "string") {
      state.speechVoiceURI = savedVoice;
    }
    const savedPitch = parseFloat(localStorage.getItem(STORAGE_SPEECH_PITCH_KEY));
    if (Number.isFinite(savedPitch) && savedPitch >= 0.8 && savedPitch <= 1.25) {
      state.speechPitch = savedPitch;
    }
    const savedAuto = localStorage.getItem(STORAGE_AUTO_SPEAK_KEY);
    if (savedAuto === "0") {
      state.autoSpeakDone = false;
    }
  } catch {}
}

function saveAudioPreferences() {
  try {
    localStorage.setItem("essay_speech_locale", state.speechLocale);
    localStorage.setItem(STORAGE_SPEECH_RATE_KEY, String(state.speechRate));
    localStorage.setItem(STORAGE_SPEECH_VOICE_KEY, state.speechVoiceURI);
    localStorage.setItem(STORAGE_SPEECH_PITCH_KEY, String(state.speechPitch));
    localStorage.setItem(STORAGE_AUTO_SPEAK_KEY, state.autoSpeakDone ? "1" : "0");
  } catch {}
}

function formatRateLabel(rate) {
  return Number.isInteger(rate) ? `${rate}.0x` : `${rate}x`;
}

function getAccentShortFromLang(lang) {
  const norm = String(lang || "en-US").replace("_", "-").toLowerCase();
  if (norm.startsWith("en-gb") || norm.startsWith("en-uk")) return "UK";
  if (norm.startsWith("en-us")) return "US";
  if (norm.startsWith("en-au")) return "AU";
  if (norm.startsWith("en-ca")) return "CA";
  if (norm.startsWith("en-ie")) return "IE";
  if (norm.startsWith("en-in")) return "IN";
  if (norm.startsWith("en-nz")) return "NZ";
  if (norm.startsWith("en-za")) return "ZA";
  if (norm.startsWith("en-sg")) return "SG";
  const parts = norm.split("-");
  return (parts[1] || "EN").toUpperCase();
}

function normalizeLangTag(lang) {
  const parts = String(lang || "en-US").replace("_", "-").split("-");
  if (parts.length >= 2) {
    return `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`;
  }
  return parts[0].toLowerCase();
}

function scoreVoiceQuality(voice, preferredLang) {
  const name = String(voice.name || "");
  const lang = normalizeLangTag(voice.lang);
  let score = 0;

  if (/natural|neural/i.test(name)) score += 120;
  else if (/google/i.test(name)) score += 95;
  else if (/enhanced|premium|samantha|daniel|karen|moira|tessa|serena|oliver|allison|ava|aria|guy|sonia|ryan|jenny|natasha|hoaimy|namminh/i.test(name)) {
    score += 78;
  }

  if (voice.localService === false) score += 32;
  if (voice.default) score += 8;
  if (/espeak|compact|eloquence/i.test(name)) score -= 40;

  if (preferredLang) {
    const target = normalizeLangTag(preferredLang);
    if (lang === target) score += 45;
    else if (lang.split("-")[0] === target.split("-")[0]) score += 10;
  }

  return score;
}

function isHighQualityVoice(voice) {
  const name = String(voice.name || "");
  return (
    /natural|neural|google|enhanced|premium/i.test(name) ||
    voice.localService === false
  );
}

function formatVoiceDisplayName(voice) {
  let name = String(voice.name || "Giọng hệ thống").trim();
  name = name
    .replace(/^Microsoft\s+/i, "")
    .replace(/\s+Online\s*\(Natural\)/i, "")
    .replace(/\s*\(Natural\)/i, "")
    .replace(/\s*Desktop\b/i, "")
    .replace(/\s*-\s*English\s*\([^)]+\)\s*$/i, "")
    .replace(/\s*\(English[^)]*\)\s*$/i, "")
    .trim();
  return name || voice.name;
}

function getVoiceGenderTag(voice) {
  const name = String(voice.name || "");
  if (/\bfemale\b|zira|aria|jenny|sonia|hazel|libby|maisie|natasha|clara|emily|neerja|samantha|karen|moira|tessa|serena|allison|ava|victoria|kate|susan|ana|michelle|emma|ava/i.test(name)) {
    return "Nữ";
  }
  if (/\bmale\b|david|mark|guy|ryan|george|andrew|brian|christopher|eric|roger|steffan|william|liam|connor|prabhat|daniel|oliver|alex|fred|tom|richard|james/i.test(name)) {
    return "Nam";
  }
  return "";
}

function getEnglishVoices() {
  return availableVoices
    .filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")))
    .slice()
    .sort((a, b) => scoreVoiceQuality(b, state.speechLocale) - scoreVoiceQuality(a, state.speechLocale));
}

function resolveBestVoice(lang = state.speechLocale, explicitVoice = null) {
  if (explicitVoice) return explicitVoice;
  const voices = availableVoices.length
    ? availableVoices
    : "speechSynthesis" in window
      ? window.speechSynthesis.getVoices()
      : [];
  if (!voices.length) return null;

  const isVietnamese = /^vi\b/i.test(lang);
  if (isVietnamese) {
    const viVoices = voices
      .filter((v) => /^vi([-_]|$)/i.test(String(v.lang || "")))
      .sort((a, b) => scoreVoiceQuality(b, "vi-VN") - scoreVoiceQuality(a, "vi-VN"));
    return viVoices[0] || null;
  }

  if (state.speechVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === state.speechVoiceURI);
    if (exact) return exact;
  }

  const target = normalizeLangTag(lang);
  const enVoices = voices.filter((v) => /^en([-_]|$)/i.test(String(v.lang || "")));
  if (!enVoices.length) return null;

  const sameLocale = enVoices
    .filter((v) => normalizeLangTag(v.lang) === target)
    .sort((a, b) => scoreVoiceQuality(b, target) - scoreVoiceQuality(a, target));
  if (sameLocale.length) return sameLocale[0];

  // If user requested a non-US accent that has no dedicated OS voice, let browser handle target lang if possible
  if (target !== "en-US") return null;

  return enVoices.sort((a, b) => scoreVoiceQuality(b, target) - scoreVoiceQuality(a, target))[0];
}

function setSpeakingSentenceUI(speaking) {
  isSpeakingSentence = speaking;
  if (el.btnSpeakSentence) {
    el.btnSpeakSentence.classList.toggle("is-speaking", speaking);
  }
  if (el.speakSentenceLabel) {
    el.speakSentenceLabel.textContent = speaking ? "Dừng đọc" : "Nghe câu";
  }
}

function stopSpeech() {
  speechToken++;
  clearTimeout(activeSpeakTimer);
  activeUtterance = null;
  setSpeakingSentenceUI(false);
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function speakText(text, langOrOpts = state.speechLocale, rateOverride = null) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    showToast("Trình duyệt này chưa hỗ trợ đọc giọng nói.");
    return;
  }

  const opts =
    typeof langOrOpts === "object" && langOrOpts !== null
      ? langOrOpts
      : { lang: langOrOpts, rate: rateOverride };

  const lang = opts.lang || state.speechLocale;
  const isVi = /^vi\b/i.test(lang);
  const rate = Number.isFinite(opts.rate)
    ? opts.rate
    : isVi
      ? Math.min(1.5, Math.max(0.75, state.speechRate))
      : state.speechRate;
  const pitch = Number.isFinite(opts.pitch) ? opts.pitch : isVi ? 1 : state.speechPitch;
  const chosenVoice = resolveBestVoice(lang, opts.voice || null);

  const synth = window.speechSynthesis;
  const needsCancel = synth.speaking || synth.pending;
  const myToken = ++speechToken;
  clearTimeout(activeSpeakTimer);
  if (needsCancel) {
    synth.cancel();
  }

  const startSpeak = () => {
    if (myToken !== speechToken) return;
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = chosenVoice ? normalizeLangTag(chosenVoice.lang) : lang;
    utterance.rate = Math.min(2, Math.max(0.5, rate));
    utterance.pitch = Math.min(1.4, Math.max(0.7, pitch));
    if (chosenVoice) utterance.voice = chosenVoice;

    activeUtterance = utterance;
    if (opts.isSentenceButton) {
      setSpeakingSentenceUI(true);
    }

    const cleanup = () => {
      if (myToken !== speechToken) return;
      activeUtterance = null;
      if (opts.isSentenceButton) setSpeakingSentenceUI(false);
    };
    utterance.onend = cleanup;
    utterance.onerror = cleanup;
    synth.speak(utterance);
  };

  if (needsCancel) {
    activeSpeakTimer = setTimeout(startSpeak, 24);
  } else {
    startSpeak();
  }
}

function setSpeechRate(newRate, announce = false) {
  const num = Number(newRate);
  if (!Number.isFinite(num)) return;
  state.speechRate = Math.min(2, Math.max(0.5, num));
  saveAudioPreferences();
  syncAudioControlsUI();
  if (announce) {
    showToast(`Tốc độ đọc: ${formatRateLabel(state.speechRate)}`);
  }
}

function syncAudioControlsUI() {
  const pinnedVoice = state.speechVoiceURI
    ? availableVoices.find((v) => v.voiceURI === state.speechVoiceURI) || null
    : null;
  const accentShort = pinnedVoice
    ? getAccentShortFromLang(pinnedVoice.lang)
    : getAccentShortFromLang(state.speechLocale);

  if (el.readerAccentLabel) {
    if (pinnedVoice) {
      const shortName = formatVoiceDisplayName(pinnedVoice).split(/\s+/)[0];
      el.readerAccentLabel.textContent = `${accentShort} · ${shortName}`;
    } else {
      el.readerAccentLabel.textContent = accentShort;
    }
  }

  if (el.globalAudioLabel) {
    el.globalAudioLabel.textContent = `${accentShort} · ${formatRateLabel(state.speechRate)}`;
  }

  if (el.selectSpeakRate) {
    const valStr = String(state.speechRate);
    if (el.selectSpeakRate.value !== valStr) {
      el.selectSpeakRate.value = valStr;
    }
  }

  if (el.audioRateChips) {
    el.audioRateChips.querySelectorAll("[data-rate]").forEach((btn) => {
      const on = Number(btn.dataset.rate) === state.speechRate;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  if (el.audioAccentChips) {
    el.audioAccentChips.querySelectorAll("[data-accent]").forEach((btn) => {
      const on = btn.dataset.accent === state.speechAccentFilter;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  if (el.audioPitchChips) {
    el.audioPitchChips.querySelectorAll("[data-pitch]").forEach((btn) => {
      const on = Math.abs(Number(btn.dataset.pitch) - state.speechPitch) < 0.02;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  if (el.chkAutoSpeakDone) {
    el.chkAutoSpeakDone.checked = state.autoSpeakDone;
  }

  const snap = getCurrentAudioSnapshot();
  audioSettingsListeners.forEach((cb) => cb(snap));
}

function renderAudioRateChips() {
  if (!el.audioRateChips) return;
  el.audioRateChips.replaceChildren();
  const frag = document.createDocumentFragment();
  SPEECH_RATES.forEach((rate) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = rate === state.speechRate ? "st-audio-chip is-active" : "st-audio-chip";
    btn.dataset.rate = String(rate);
    btn.textContent = formatRateLabel(rate);
    btn.addEventListener("click", () => {
      setSpeechRate(rate, false);
    });
    frag.appendChild(btn);
  });
  el.audioRateChips.appendChild(frag);
}

function renderAudioAccentChips() {
  if (!el.audioAccentChips) return;
  el.audioAccentChips.replaceChildren();

  const enVoices = getEnglishVoices();
  const availableLocales = new Set(enVoices.map((v) => normalizeLangTag(v.lang)));

  const frag = document.createDocumentFragment();
  ACCENT_PRESETS.forEach((preset) => {
    // Always show ALL, US, UK, AU; show CA/IE/IN if voices exist or no voices loaded yet
    const keepAlways = preset.code === "ALL" || preset.code === "en-US" || preset.code === "en-GB" || preset.code === "en-AU";
    if (!keepAlways && availableLocales.size > 0 && !availableLocales.has(preset.code)) {
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      preset.code === state.speechAccentFilter ? "st-audio-chip is-active" : "st-audio-chip";
    btn.dataset.accent = preset.code;
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state.speechAccentFilter = preset.code;
      if (preset.code !== "ALL") {
        state.speechLocale = preset.locale;
        // Clear pinned voice if it doesn't belong to the newly chosen accent
        if (state.speechVoiceURI) {
          const curVoice = availableVoices.find((v) => v.voiceURI === state.speechVoiceURI);
          if (!curVoice || normalizeLangTag(curVoice.lang) !== preset.locale) {
            state.speechVoiceURI = "";
          }
        }
        saveAudioPreferences();
      }
      syncAudioControlsUI();
      renderAudioVoiceList();
    });
    frag.appendChild(btn);
  });
  el.audioAccentChips.appendChild(frag);
}

function renderAudioVoiceList() {
  if (!el.audioVoiceList) return;
  el.audioVoiceList.replaceChildren();

  const allEn = getEnglishVoices();
  const filtered =
    state.speechAccentFilter === "ALL"
      ? allEn
      : allEn.filter((v) => normalizeLangTag(v.lang) === state.speechAccentFilter);

  const frag = document.createDocumentFragment();

  // Auto-best option at top
  const autoRow = document.createElement("div");
  autoRow.className = !state.speechVoiceURI ? "st-voice-row is-active" : "st-voice-row";
  const autoPick = document.createElement("button");
  autoPick.type = "button";
  autoPick.className = "st-voice-row__pick";
  const autoName = document.createElement("span");
  autoName.className = "st-voice-row__name";
  autoName.textContent = `Tự động chọn giọng hay nhất (${getAccentShortFromLang(state.speechLocale)})`;
  const autoTag = document.createElement("span");
  autoTag.className = "st-voice-tag st-voice-tag--pro";
  autoTag.textContent = "Đề xuất";
  autoPick.append(autoName, autoTag);
  autoPick.addEventListener("click", () => {
    state.speechVoiceURI = "";
    saveAudioPreferences();
    syncAudioControlsUI();
    renderAudioVoiceList();
  });
  autoRow.appendChild(autoPick);
  frag.appendChild(autoRow);

  if (el.audioVoiceCount) {
    el.audioVoiceCount.textContent = filtered.length
      ? `${filtered.length} giọng khả dụng`
      : "Dùng giọng mặc định hệ thống";
  }

  if (!filtered.length && state.speechAccentFilter !== "ALL") {
    const note = document.createElement("div");
    note.className = "st-saved-empty";
    note.textContent = `Trình duyệt hiện chưa có giọng ${getAccentShortFromLang(state.speechAccentFilter)} cài sẵn — đang dùng giọng hệ thống theo chuẩn ${getAccentShortFromLang(state.speechAccentFilter)} hoặc chọn "Tất cả".`;
    frag.appendChild(note);
  }

  filtered.slice(0, 28).forEach((voice) => {
    const isSelected = state.speechVoiceURI === voice.voiceURI;
    const row = document.createElement("div");
    row.className = isSelected ? "st-voice-row is-active" : "st-voice-row";

    const pickBtn = document.createElement("button");
    pickBtn.type = "button";
    pickBtn.className = "st-voice-row__pick";

    const nameSpan = document.createElement("span");
    nameSpan.className = "st-voice-row__name";
    nameSpan.textContent = formatVoiceDisplayName(voice);

    const accentTag = document.createElement("span");
    accentTag.className = "st-voice-tag";
    accentTag.textContent = getAccentShortFromLang(voice.lang);

    pickBtn.append(nameSpan, accentTag);

    const genderLabel = getVoiceGenderTag(voice);
    if (genderLabel) {
      const genderTag = document.createElement("span");
      genderTag.className = "st-voice-tag";
      genderTag.textContent = genderLabel;
      pickBtn.appendChild(genderTag);
    }

    if (isHighQualityVoice(voice)) {
      const proTag = document.createElement("span");
      proTag.className = "st-voice-tag st-voice-tag--pro";
      proTag.textContent = "Tự nhiên";
      pickBtn.appendChild(proTag);
    }

    pickBtn.addEventListener("click", () => {
      state.speechVoiceURI = voice.voiceURI;
      state.speechLocale = normalizeLangTag(voice.lang);
      saveAudioPreferences();
      syncAudioControlsUI();
      renderAudioVoiceList();
      const preview =
        state.sentences[state.currentSentenceIndex]?.text ||
        "Clear pronunciation helps you remember every word naturally.";
      speakText(preview, { voice, lang: voice.lang });
    });

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "st-voice-row__play";
    playBtn.textContent = "Thử";
    playBtn.setAttribute("aria-label", `Nghe thử giọng ${formatVoiceDisplayName(voice)}`);
    playBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      speakText("Practice makes perfect. Listen carefully to the natural rhythm.", {
        voice,
        lang: voice.lang,
      });
    });

    row.append(pickBtn, playBtn);
    frag.appendChild(row);
  });

  el.audioVoiceList.appendChild(frag);
}

function refreshAvailableVoices() {
  if (!("speechSynthesis" in window)) return;
  const list = window.speechSynthesis.getVoices();
  if (Array.isArray(list)) {
    availableVoices = list;
  }
  renderAudioAccentChips();
  renderAudioVoiceList();
  syncAudioControlsUI();
}

function initSpeechVoices() {
  if (!("speechSynthesis" in window)) return;
  refreshAvailableVoices();
  if (typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", refreshAvailableVoices);
  } else {
    window.speechSynthesis.onvoiceschanged = refreshAvailableVoices;
  }
}

function openAudioPopover() {
  if (!el.voiceAudioPopover) return;
  hideSelectionToolbar();
  refreshAvailableVoices();
  el.voiceAudioPopover.hidden = false;
  if (el.readerAccent) el.readerAccent.setAttribute("aria-expanded", "true");
}

function closeAudioPopover(refocusArena = false) {
  if (!el.voiceAudioPopover || el.voiceAudioPopover.hidden) return;
  el.voiceAudioPopover.hidden = true;
  if (el.readerAccent) el.readerAccent.setAttribute("aria-expanded", "false");
  if (el.btnGlobalAudio) el.btnGlobalAudio.setAttribute("aria-expanded", "false");
  const vcVoiceBtn = document.getElementById("vc-btn-voice");
  if (vcVoiceBtn) vcVoiceBtn.setAttribute("aria-expanded", "false");
  if (refocusArena && activeStudioTab === "essay") focusTypingArena();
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
  if (activeStudioTab !== "essay") return;
  if (!el.drawerLibrary.hidden || !el.drawerCompletion.hidden) return;
  if (el.drawerSync && !el.drawerSync.hidden) return;
  if (el.voiceAudioPopover && !el.voiceAudioPopover.hidden) return;
  if (!state.sentences.length) return;
  const coarse =
    window.matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 0 && window.innerWidth <= 900);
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
  closeAudioPopover(false);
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
  const tabBar = document.getElementById("study-tabs");
  tabBar.addEventListener("click", (e) => {
    const button = e.target.closest("[data-study-tab]");
    if (button) setStudioTab(button.dataset.studyTab);
  });
  tabBar.addEventListener("keydown", (e) => {
    const keys = Array.from(studioTabs.keys());
    const index = keys.indexOf(e.target.dataset.studyTab);
    if (index < 0) return;
    let next;
    switch (e.key) {
      case "ArrowRight": next = (index + 1) % keys.length; break;
      case "ArrowLeft": next = (index + keys.length - 1) % keys.length; break;
      case "Home": next = 0; break;
      case "End": next = keys.length - 1; break;
      default: return;
    }
    e.preventDefault();
    setStudioTab(keys[next]);
    studioTabs.get(keys[next]).button.focus({ preventScroll: true });
  });
  document.querySelectorAll("[data-nav-brand]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      setStudioTab("essay");
    });
  });

  // Scoped keyboard handler: intercepts Tab / typing ONLY when Essay tab & arena are active
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el.drawerSync && !el.drawerSync.hidden) {
      e.preventDefault();
      closeSyncDrawer();
      return;
    }

    if (e.key === "Escape" && el.voiceAudioPopover && !el.voiceAudioPopover.hidden) {
      e.preventDefault();
      closeAudioPopover(true);
      return;
    }

    if (activeStudioTab !== "essay") return;
    if (el.drawerSync && !el.drawerSync.hidden) return;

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
    if (el.voiceAudioPopover && !el.voiceAudioPopover.hidden) return;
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
      toggleSpeakCurrentSentence();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      resetCurrentSentence();
      return;
    }
    if (e.key === "Enter") {
      const curSent = state.sentences[state.currentSentenceIndex];
      if (curSent && curSent.isCompleted && state.currentSentenceIndex + 1 < state.sentences.length) {
        e.preventDefault();
        changeSentenceOffset(1);
        return;
      }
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

  // Mobile / IME input synchronization (Android Gboard / iOS Safari Backspace & composition safe)
  if (el.mobileInput) {
    el.mobileInput.addEventListener("beforeinput", (e) => {
      if (e.inputType === "deleteContentBackward") {
        e.preventDefault();
        handleBackspace();
      }
    });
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

  el.arena.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    if (!window.getSelection()?.toString().trim()) {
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
    if (
      el.voiceAudioPopover &&
      !el.voiceAudioPopover.hidden &&
      !e.target.closest('#voice-audio-popover, #reader-accent, #btn-global-audio, [data-open-audio-pop]')
    ) {
      closeAudioPopover(false);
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
    if (el.voiceAudioPopover && !el.voiceAudioPopover.hidden) {
      closeAudioPopover(true);
    } else {
      openAudioPopover();
    }
  });

  if (el.btnGlobalAudio) {
    el.btnGlobalAudio.addEventListener("click", () => {
      if (el.voiceAudioPopover && !el.voiceAudioPopover.hidden) {
        closeAudioPopover(false);
      } else {
        openAudioPopover();
        el.btnGlobalAudio.setAttribute("aria-expanded", "true");
      }
    });
  }

  if (el.btnCloseAudioPop) {
    el.btnCloseAudioPop.addEventListener("click", () => closeAudioPopover(true));
  }

  if (el.btnTestVoice) {
    el.btnTestVoice.addEventListener("click", () => {
      const sample =
        state.sentences[state.currentSentenceIndex]?.text ||
        "Listening to clear English voices helps you remember vocabulary and sentence rhythm.";
      speakText(sample);
    });
  }

  if (el.selectSpeakRate) {
    el.selectSpeakRate.addEventListener("change", () => {
      setSpeechRate(parseFloat(el.selectSpeakRate.value), false);
      focusTypingArena();
    });
  }

  if (el.audioPitchChips) {
    el.audioPitchChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pitch]");
      if (!btn) return;
      const pitch = parseFloat(btn.dataset.pitch);
      if (Number.isFinite(pitch)) {
        state.speechPitch = pitch;
        saveAudioPreferences();
        syncAudioControlsUI();
      }
    });
  }

  if (el.chkAutoSpeakDone) {
    el.chkAutoSpeakDone.addEventListener("change", () => {
      state.autoSpeakDone = el.chkAutoSpeakDone.checked;
      saveAudioPreferences();
    });
  }

  el.selectionPlay.addEventListener("click", () => speakText(state.selectedSpeechText));
  el.selectionPlaySlow.addEventListener("click", () =>
    speakText(state.selectedSpeechText, { lang: state.speechLocale, rate: 0.5 })
  );
  el.selectionStop.addEventListener("click", stopSpeech);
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
    toggleSpeakCurrentSentence();
    focusTypingArena();
  });

  el.btnSpeakWord.addEventListener("click", () => {
    const curSent = state.sentences[state.currentSentenceIndex];
    if (!curSent) return;
    if (curSent.isCompleted) {
      speakText(curSent.text);
    } else {
      const wObj = curSent.words[state.currentWordIndex];
      if (wObj) speakText(wObj.text);
    }
    focusTypingArena();
  });

  el.btnSpeakVn.addEventListener("click", () => {
    const curSent = state.sentences[state.currentSentenceIndex];
    if (curSent) speakText(curSent.translation, "vi-VN");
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

  // Cross-Device Sync & Backup Drawer listeners
  el.btnOpenSync?.addEventListener("click", openSyncDrawer);
  el.btnCloseSync?.addEventListener("click", closeSyncDrawer);

  el.btnSyncExportFile?.addEventListener("click", () => {
    const payload = collectSyncPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vocaquill-sync-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Đã tải tệp đồng bộ Vocaquill (.json).");
  });

  el.btnSyncImportFile?.addEventListener("click", () => el.syncFileInput?.click());
  el.syncFileInput?.addEventListener("change", () => {
    const file = el.syncFileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = decodeSyncPayload(String(reader.result || ""));
        const replaceMode = Boolean(el.chkSyncReplace?.checked);
        applySyncPayload(parsed, replaceMode);
        closeSyncDrawer();
        showToast("Đã đồng bộ dữ liệu thành công từ tệp sao lưu.");
      } catch {
        showToast("Tệp không đúng định dạng sao lưu Vocaquill.");
      }
    };
    reader.readAsText(file, "utf-8");
    el.syncFileInput.value = "";
  });

  el.btnSyncCopyCode?.addEventListener("click", async () => {
    try {
      const code = encodeSyncCode(collectSyncPayload());
      if (el.inputSyncCode) el.inputSyncCode.value = code;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else if (el.inputSyncCode) {
        el.inputSyncCode.select();
        document.execCommand("copy");
      }
      showToast("Đã sao chép mã đồng bộ — dán lên thiết bị khác để đồng bộ!");
    } catch {
      showToast("Đã tạo mã trong ô bên dưới — hãy sao chép thủ công.");
    }
  });

  el.btnSyncApplyCode?.addEventListener("click", () => {
    const raw = el.inputSyncCode?.value || "";
    try {
      const parsed = decodeSyncPayload(raw);
      const replaceMode = Boolean(el.chkSyncReplace?.checked);
      applySyncPayload(parsed, replaceMode);
      if (el.inputSyncCode) el.inputSyncCode.value = "";
      closeSyncDrawer();
      showToast("Đã đồng bộ toàn bộ bài essay, từ vựng và tiến độ!");
    } catch {
      showToast("Mã đồng bộ không hợp lệ — hãy kiểm tra lại mã VQ1 hoặc JSON.");
    }
  });

  // Custom Essay Drawer triggers
  el.btnOpenLibrary.addEventListener("click", () => openLibraryDrawer(false));
  document.querySelectorAll("[data-open-library]").forEach((link) => {
    link.addEventListener("click", () => {
      setStudioTab("essay");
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
      state.savedEssays.forEach((item) => clearEssayProgress(item.id));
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
    if (wasEditing) {
      clearEssayProgress(targetEssay.id);
    }
    saveEssaysToStorage();
    clearEssayForm();
    loadEssayObject(targetEssay, false);
    el.drawerLibrary.hidden = true;
    showToast(wasEditing ? `Đã cập nhật "${targetEssay.title}".` : `Đã lưu "${targetEssay.title}".`);
    focusTypingArena();
  });

  el.btnRestartEssay.addEventListener("click", () => {
    if (!state.sentences.length) return;
    clearEssayProgress(state.currentEssayId);
    resetState();
    buildPreRenderedDOM(true);
    focusTypingArena();
  });

  if (el.btnCloseCompletion) {
    el.btnCloseCompletion.addEventListener("click", () => {
      el.drawerCompletion.hidden = true;
    });
  }
}

function toggleSpeakCurrentSentence() {
  if (isSpeakingSentence) {
    stopSpeech();
    return;
  }
  const curSent = state.sentences[state.currentSentenceIndex];
  if (curSent) {
    speakText(curSent.text, { isSentenceButton: true });
  }
}

function changeSentenceOffset(offset) {
  if (!state.sentences.length) return;
  const newIndex = state.currentSentenceIndex + offset;
  if (newIndex < 0 || newIndex >= state.sentences.length) return;

  // Save current sentence's exact progress before navigating away
  syncCurrentSentenceProgress(true);
  stopSpeech();

  state.currentSentenceIndex = newIndex;
  const nextSent = state.sentences[newIndex];
  state.currentCharIndex = nextSent.isCompleted
    ? nextSent.charCount
    : Math.min(nextSent.charCount, nextSent.typedCharIndex || 0);
  state.currentWordIndex = nextSent.isCompleted
    ? Math.max(0, nextSent.words.length - 1)
    : Math.min(Math.max(0, nextSent.words.length - 1), nextSent.typedWordIndex || 0);
  state.consecutiveErrors = 0;

  saveEssayProgressNow();
  buildPreRenderedDOM(true);
}

function resetCurrentSentence() {
  if (!state.sentences.length) return;
  stopSpeech();
  state.currentWordIndex = 0;
  state.currentCharIndex = 0;
  state.consecutiveErrors = 0;
  state.isCompleted = false;
  const curSent = state.sentences[state.currentSentenceIndex];
  if (curSent) {
    curSent.isCompleted = false;
    curSent.typedCharIndex = 0;
    curSent.typedWordIndex = 0;
    curSent.words.forEach((w) => {
      w.hintedCharIndices.clear();
      w.wrongChars.clear();
    });
  }
  saveEssayProgressNow();
  buildPreRenderedDOM(false);
}

function deleteSavedEssay(essay) {
  disarmDeleteAll();
  clearEssayProgress(essay.id);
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
