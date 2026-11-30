/**
 * Vocaquill 120FPS Typing & Memorization Studio Engine
 * - Pure GPU compositor updates (translate3d & scaleX, zero layout thrashing)
 * - Scoped keyboard handling (preserves native Tab / skip-link navigation outside arena)
 * - Mobile soft-keyboard & IME support via synchronized hidden input
 * - O(1) selection-to-speech mapping & incremental word chip sync
 */

const BUILTIN_ESSAYS = [
  {
    id: "default-1",
    title: "Spending Habits (8 câu)",
    en: "My spending habits were often very bad in the past because I bought many products that I did not really need. For example, when I saw big sales on online shopping apps or cool items in video games, I spent money quickly without thinking carefully. Sometimes, I also spent too much money on fast food, coffee, and hanging out with friends on weekends. For me, that was a waste of money, and I often ran out of cash before the end of the month. However, I am trying to change my habits and learn how to spend money and save money wisely. Now, before I buy anything, I always ask myself if it is truly necessary for my studies or daily life. I also write down what I buy every week. This simple habit helps me control my budget and save money for the future.",
    vn: [
      "Thói quen tiêu dùng của tôi trong quá khứ thường rất tệ vì tôi đã mua nhiều sản phẩm mà bản thân không thực sự cần.",
      "Ví dụ, khi thấy các đợt giảm giá lớn trên ứng dụng mua sắm trực tuyến hoặc đồ xịn trong trò chơi điện tử, tôi đã chi tiền rất nhanh mà không suy nghĩ kỹ.",
      "Đôi khi, tôi cũng tiêu quá nhiều tiền vào thức ăn nhanh, cà phê và đi chơi với bạn bè vào cuối tuần.",
      "Đối với tôi, đó là sự lãng phí tiền bạc, và tôi thường hết tiền mặt trước khi hết tháng.",
      "Tuy nhiên, tôi đang nỗ lực thay đổi thói quen của mình và học cách chi tiêu cũng như tiết kiệm tiền một cách khôn ngoan.",
      "Bây giờ, trước khi mua bất cứ thứ gì, tôi luôn tự hỏi liệu nó có thực sự cần thiết cho việc học hay cuộc sống hàng ngày của tôi hay không.",
      "Tôi cũng ghi chép lại những gì mình đã mua mỗi tuần.",
      "Thói quen đơn giản này giúp tôi kiểm soát ngân sách của mình và tiết kiệm tiền cho tương lai.",
    ],
  },
  {
    id: "default-2",
    title: "Online & Classroom Study (6 câu)",
    en: "Online courses give students great flexibility because they can review recorded lectures at home at any hour. However, studying alone behind a screen requires strong self-discipline to avoid daily distractions. Classroom lessons build clearer speaking habits through direct discussions with teachers and classmates. Many learners combine both methods during the semester to save travel time while keeping real interaction. They watch theory videos before class and spend classroom hours solving practical exercises. This balanced schedule improves long-term memory and exam confidence.",
    vn: [
      "Các khóa học trực tuyến mang lại sự linh hoạt lớn cho sinh viên vì họ có thể xem lại bài giảng ghi hình tại nhà vào bất kỳ giờ nào.",
      "Tuy nhiên, việc tự học một mình trước màn hình đòi hỏi tính kỷ luật tự giác cao để tránh các xao nhãng hàng ngày.",
      "Các buổi học trên lớp xây dựng phản xạ nói rõ ràng hơn thông qua thảo luận trực tiếp với giáo viên và bạn cùng lớp.",
      "Nhiều người học kết hợp cả hai phương pháp trong học kỳ để tiết kiệm thời gian đi lại mà vẫn giữ được tương tác thực tế.",
      "Họ xem video lý thuyết trước buổi học và dành thời gian trên lớp để giải quyết các bài tập thực hành.",
      "Lịch học cân bằng này cải thiện trí nhớ dài hạn và sự tự tin khi đi thi.",
    ],
  },
];

const CORE_DICTIONARY = {
  my: "của tôi",
  spending: "chi tiêu",
  habits: "thói quen",
  were: "đã là",
  often: "thường xuyên",
  very: "rất",
  bad: "tệ, chưa tốt",
  in: "trong",
  the: "mạo từ xác định",
  past: "quá khứ",
  because: "bởi vì",
  i: "tôi",
  bought: "đã mua",
  many: "nhiều",
  products: "sản phẩm",
  that: "mà / điều đó",
  did: "đã (trợ động từ)",
  not: "không",
  really: "thực sự",
  need: "cần",
  for: "cho, đối với",
  example: "ví dụ",
  when: "khi",
  saw: "đã thấy",
  big: "lớn",
  sales: "đợt giảm giá",
  on: "trên / vào",
  online: "trực tuyến",
  shopping: "mua sắm",
  apps: "ứng dụng",
  or: "hoặc",
  cool: "bắt mắt, thú vị",
  items: "món đồ, vật phẩm",
  video: "video",
  games: "trò chơi",
  spent: "đã chi tiêu",
  money: "tiền bạc",
  quickly: "nhanh chóng",
  without: "mà không",
  thinking: "suy nghĩ",
  carefully: "kỹ lưỡng",
  sometimes: "đôi khi",
  also: "cũng",
  too: "quá",
  much: "nhiều",
  fast: "nhanh",
  food: "thức ăn",
  coffee: "cà phê",
  and: "và",
  hanging: "đi chơi, tụ tập",
  out: "ngoài",
  with: "cùng với",
  friends: "bạn bè",
  weekends: "cuối tuần",
  me: "tôi",
  was: "đã là",
  a: "một",
  waste: "sự lãng phí",
  of: "của",
  ran: "đã cạn, hết",
  cash: "tiền mặt",
  before: "trước khi",
  end: "cuối",
  month: "tháng",
  however: "tuy nhiên",
  am: "đang",
  trying: "nỗ lực, cố gắng",
  to: "để",
  change: "thay đổi",
  learn: "học cách",
  how: "như thế nào",
  save: "tiết kiệm",
  wisely: "khôn ngoan",
  now: "bây giờ",
  buy: "mua",
  anything: "bất cứ thứ gì",
  always: "luôn luôn",
  ask: "tự hỏi",
  myself: "chính mình",
  if: "liệu rằng",
  it: "nó",
  is: "là",
  truly: "thật sự",
  necessary: "cần thiết",
  studies: "việc học",
  daily: "hàng ngày",
  life: "cuộc sống",
  write: "ghi chép",
  down: "lại",
  what: "những gì",
  every: "mỗi",
  week: "tuần",
  this: "điều này",
  simple: "đơn giản",
  habit: "thói quen",
  helps: "giúp",
  control: "kiểm soát",
  budget: "ngân sách",
  future: "tương lai",
  courses: "khóa học",
  give: "mang lại",
  students: "sinh viên, học viên",
  great: "lớn, đáng kể",
  flexibility: "sự linh hoạt",
  they: "họ",
  can: "có thể",
  review: "xem lại, ôn tập",
  recorded: "được ghi hình",
  lectures: "bài giảng",
  at: "tại / vào",
  home: "nhà",
  any: "bất kỳ",
  hour: "giờ",
  studying: "việc học",
  alone: "một mình",
  behind: "phía sau, trước",
  screen: "màn hình",
  requires: "đòi hỏi",
  strong: "mạnh mẽ, cao",
  self: "tự thân",
  discipline: "kỷ luật",
  avoid: "tránh",
  distractions: "sự xao nhãng",
  classroom: "lớp học",
  lessons: "bài học",
  build: "xây dựng",
  clearer: "rõ ràng hơn",
  speaking: "kỹ năng nói",
  through: "thông qua",
  direct: "trực tiếp",
  discussions: "cuộc thảo luận",
  teachers: "giáo viên",
  classmates: "bạn cùng lớp",
  learners: "người học",
  combine: "kết hợp",
  both: "cả hai",
  methods: "phương pháp",
  during: "trong suốt",
  semester: "học kỳ",
  travel: "di chuyển",
  time: "thời gian",
  while: "trong khi vẫn",
  keeping: "giữ được",
  real: "thực tế",
  interaction: "sự tương tác",
  watch: "xem",
  theory: "lý thuyết",
  videos: "video bài học",
  class: "buổi học",
  spend: "dành ra",
  hours: "số giờ",
  solving: "giải quyết",
  practical: "thực hành",
  exercises: "bài tập",
  balanced: "cân bằng",
  schedule: "lịch trình",
  improves: "cải thiện",
  long: "dài",
  term: "hạn, kỳ",
  memory: "trí nhớ",
  exam: "kỳ thi",
  confidence: "sự tự tin",
};

const state = {
  currentEssayId: "default-1",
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
    btnFillWord: "btn-fill-word",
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
    inputEssayTitle: "input-essay-title",
    inputCustomEn: "input-custom-en",
    inputCustomVn: "input-custom-vn",
    btnAutoTranslate: "btn-auto-translate",
    btnLoadDefault: "btn-load-default",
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
  loadSavedEssaysFromStorage();

  try {
    state.speechLocale =
      localStorage.getItem("essay_speech_locale") === "en-GB" ? "en-GB" : "en-US";
  } catch {}
  if (el.readerAccentLabel) {
    el.readerAccentLabel.textContent = state.speechLocale === "en-GB" ? "UK" : "US";
  }

  setupEventListeners();
  loadEssayObject(state.savedEssays[0]);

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

function loadSavedEssaysFromStorage() {
  try {
    const stored = localStorage.getItem("essay_practice_list");
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.savedEssays = parsed;
        if (!state.savedEssays.some((item) => item.id === "default-2")) {
          state.savedEssays.push(BUILTIN_ESSAYS[1]);
        }
        return;
      }
    }
  } catch {}
  state.savedEssays = BUILTIN_ESSAYS.map((item) => ({ ...item }));
  saveEssaysToStorage();
}

function saveEssaysToStorage() {
  try {
    localStorage.setItem("essay_practice_list", JSON.stringify(state.savedEssays));
  } catch {}
}

function loadEssayObject(essayObj) {
  if (!essayObj) return;
  state.currentEssayId = essayObj.id;
  if (el.currentEssayLabel) {
    el.currentEssayLabel.textContent = essayObj.title;
  }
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

function lookupMeaning(rawWord) {
  const clean = rawWord.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (CORE_DICTIONARY[clean]) return CORE_DICTIONARY[clean];
  if (clean.includes("-")) {
    const parts = clean.split("-").map((p) => CORE_DICTIONARY[p]).filter(Boolean);
    if (parts.length) return parts.join(" ");
  }
  return "từ vựng ngữ cảnh";
}

function parseEssayText(rawEn, vnArray = []) {
  const normalizedEn = String(rawEn || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

  const rawSentences = normalizedEn.match(/[^.!?]+(?:[.!?]+|$)/g) || [normalizedEn];
  hideSelectionToolbar();

  let totalChars = 0;
  state.sentences = rawSentences.map((sentText, sIdx) => {
    const trimmedSent = sentText.trim();
    const wordsRaw = trimmedSent.match(/[a-zA-Z0-9'-]+|[^a-zA-Z0-9'\-\s]+/g) || [];

    const wordObjects = wordsRaw.map((wStr) => {
      const isWord = /[a-zA-Z0-9]/.test(wStr);
      totalChars += wStr.length;
      return {
        text: wStr,
        isWord,
        meaning: isWord ? lookupMeaning(wStr) : "",
        isRevealed: false,
        charStartIndex: 0,
        charEndIndex: 0,
      };
    });

    return {
      text: trimmedSent,
      words: wordObjects,
      charCount: wordObjects.reduce((sum, w) => sum + w.text.length, 0),
      translation: vnArray[sIdx] || `Bản dịch câu ${sIdx + 1}`,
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
      w.isRevealed = false;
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
  if (!state.sentences.length) return;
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
          state.flatChars.push({
            char: targetChar,
            sentIndex,
            wordIndex: wIdx,
            charIndex: cIdx,
            domSpan: charSpan,
            isWord: wObj.isWord,
            wordText: wObj.text,
            typedWrongChar: "",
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
}

function applySingleCharVisual(item, idx, curSentWords) {
  const { char, domSpan, isWord, wordIndex, charIndex, typedWrongChar } = item;
  const wordObj = curSentWords[wordIndex];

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

  if (wordObj && wordObj.isRevealed) {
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
  if (!state.flatChars.length || !el.arena) return;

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

function isWordCompleted(sIdx, wIdx) {
  if (sIdx !== state.currentSentenceIndex) return sIdx < state.currentSentenceIndex;
  const word = state.sentences[sIdx]?.words[wIdx];
  if (!word) return false;
  return state.currentCharIndex >= word.charEndIndex;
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

    if (activeWordObj.isRevealed || state.consecutiveErrors >= 2) {
      el.pillEnHint.textContent = activeWordObj.text;
      el.pillEnHint.hidden = false;
    } else {
      el.pillEnHint.hidden = true;
    }

    if (
      state.mode === "ghost" ||
      activeWordObj.isRevealed ||
      isWordCompleted(state.currentSentenceIndex, state.currentWordIndex)
    ) {
      el.targetWordEn.textContent = activeWordObj.text;
    } else if (state.mode === "first") {
      el.targetWordEn.textContent =
        activeWordObj.text[0] + "•".repeat(Math.max(0, cleanWord.length - 1));
    } else {
      el.targetWordEn.textContent = "•".repeat(Math.max(1, cleanWord.length));
    }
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
    vnSpan.textContent = wObj.meaning || "từ vựng";

    chip.append(enSpan, vnSpan);
    fragment.appendChild(chip);

    breakdownChips.push({
      chipEl: chip,
      enSpan,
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
    const isDone = isWordCompleted(state.currentSentenceIndex, item.wordIdx);
    const isActive = item.wordIdx === state.currentWordIndex;

    item.chipEl.className = isActive
      ? "st-chip is-active"
      : isDone
        ? "st-chip is-done"
        : "st-chip";

    if (isActive) activeChipEl = item.chipEl;

    if (isDone || state.mode === "ghost" || isActive || item.wordObj.isRevealed) {
      item.enSpan.textContent = isDone ? `✓ ${item.cleanText}` : item.cleanText;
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
    curCharItem.domSpan.textContent = expectedChar;
    curCharItem.domSpan.className = "char-span char-correct";
    advanceCharPosition();
  } else {
    state.consecutiveErrors++;
    state.weakWords.add(curCharItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, ""));

    if (state.errMode === "stop") {
      curCharItem.domSpan.classList.remove("char-shake");
      void curCharItem.domSpan.offsetWidth;
      curCharItem.domSpan.classList.add("char-wrong", "char-shake");
      setTimeout(() => curCharItem.domSpan.classList.remove("char-shake"), 190);

      if (state.consecutiveErrors >= 2) {
        const wordObj = state.sentences[state.currentSentenceIndex]?.words[state.currentWordIndex];
        if (wordObj && !wordObj.isRevealed) {
          wordObj.isRevealed = true;
          state.hintsUsedCount++;
          updateCharSpansVisuals();
          syncBreakdownChipsStatus();
        }
      }
    } else {
      curCharItem.typedWrongChar = typedKey;
      curCharItem.domSpan.textContent = typedKey;
      curCharItem.domSpan.className = "char-span char-wrong";
      advanceCharPosition();
    }
    updateMetrics();
  }

  updateOverallProgress();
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
      applySingleCharVisual(prevItem, state.currentCharIndex, curSentWords);
    }
  }

  const curItem = state.flatChars[state.currentCharIndex];
  if (curItem && state.currentWordIndex !== curItem.wordIndex) {
    state.currentWordIndex = curItem.wordIndex;
    syncBreakdownChipsStatus();
  }

  updateOverallProgress();
  updateMetrics();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
}

function advanceCharPosition() {
  state.currentCharIndex++;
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
      syncBreakdownChipsStatus();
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

function triggerWordHint() {
  const currentSentence = state.sentences[state.currentSentenceIndex];
  if (!currentSentence) return;
  const wordObj = currentSentence.words[state.currentWordIndex];
  if (!wordObj) return;

  if (!wordObj.isRevealed) {
    wordObj.isRevealed = true;
    state.hintsUsedCount++;
  }
  const curCharItem = state.flatChars[state.currentCharIndex];
  if (curCharItem) {
    state.weakWords.add(curCharItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, ""));
  }
  updateMetrics();
  updateCharSpansVisuals();
  syncBreakdownChipsStatus();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
}

function fillCurrentWord() {
  const curCharItem = state.flatChars[state.currentCharIndex];
  if (!curCharItem) return;
  if (!state.startTime) state.startTime = performance.now();

  const currentSentence = state.sentences[state.currentSentenceIndex];
  const wordObj = currentSentence?.words[state.currentWordIndex];
  if (!wordObj) return;

  wordObj.isRevealed = true;
  state.hintsUsedCount++;
  state.weakWords.add(curCharItem.wordText.toLowerCase().replace(/[^a-z0-9'-]/g, ""));

  while (
    state.currentCharIndex < state.flatChars.length &&
    state.flatChars[state.currentCharIndex].wordIndex === state.currentWordIndex
  ) {
    const c = state.flatChars[state.currentCharIndex];
    c.typedWrongChar = "";
    c.domSpan.textContent = c.char;
    c.domSpan.className = "char-span char-correct";
    state.correctTyped++;
    state.totalTyped++;
    state.currentCharIndex++;
  }

  while (
    state.currentCharIndex < state.flatChars.length &&
    !state.flatChars[state.currentCharIndex].isWord
  ) {
    const punct = state.flatChars[state.currentCharIndex];
    punct.typedWrongChar = "";
    punct.domSpan.textContent = punct.char;
    punct.domSpan.className = "char-span char-correct";
    state.currentCharIndex++;
  }

  const nextCharItem = state.flatChars[state.currentCharIndex];
  if (nextCharItem) {
    state.currentWordIndex = nextCharItem.wordIndex;
    syncBreakdownChipsStatus();
  } else {
    finishCurrentSentence();
    return;
  }

  updateOverallProgress();
  updateMetrics();
  updateWordRecognitionCard();
  scheduleCaretUpdate();
}

/* ---------------- O(1) Selection-to-Speech ---------------- */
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

function getTypingSelectionText(selection) {
  if (!selection || !selection.rangeCount || selection.isCollapsed) return "";
  const range = selection.getRangeAt(0);
  if (!el.display.contains(range.startContainer) || !el.display.contains(range.endContainer)) {
    return "";
  }

  let iStart = findBoundarySpeechIndex(range.startContainer, range.startOffset, false);
  let iEnd = findBoundarySpeechIndex(range.endContainer, range.endOffset, true);

  if (iStart < 0 || iEnd < 0) {
    const touched = [];
    for (let i = 0; i < state.renderedSpeechChars.length; i++) {
      if (range.intersectsNode(state.renderedSpeechChars[i].domSpan)) touched.push(i);
    }
    if (!touched.length) return "";
    iStart = touched[0];
    iEnd = touched[touched.length - 1];
  }

  if (iStart > iEnd) [iStart, iEnd] = [iEnd, iStart];

  const pieces = [];
  let first = state.renderedSpeechChars[iStart];
  let last = first;

  for (let i = iStart + 1; i <= iEnd; i++) {
    const item = state.renderedSpeechChars[i];
    if (!item) continue;
    if (item.sentIndex !== last.sentIndex) {
      const prevSent = state.sentences[first.sentIndex];
      if (prevSent) pieces.push(prevSent.text.slice(first.offset, last.offset + 1));
      pieces.push(" ");
      first = item;
    }
    last = item;
  }
  const finalSent = state.sentences[first.sentIndex];
  if (finalSent) pieces.push(finalSent.text.slice(first.offset, last.offset + 1));

  return pieces.join("").replace(/\s+/g, " ").trim();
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
  const text = getTypingSelectionText(selection);
  if (!text) {
    hideSelectionToolbar();
    return;
  }
  state.selectedSpeechText = text;
  el.selectionPreview.textContent = text;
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
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse && el.mobileInput) {
    el.mobileInput.focus({ preventScroll: true });
  } else {
    el.arena.focus({ preventScroll: true });
  }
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
      el.drawerLibrary.hidden = true;
      focusTypingArena();
      return;
    }

    if (!el.drawerLibrary.hidden || !el.drawerCompletion.hidden) return;
    if (!isArenaActive()) return;

    const liveSel = window.getSelection();
    if (liveSel && !liveSel.isCollapsed && getTypingSelectionText(liveSel)) return;

    if (e.key === "Tab") {
      e.preventDefault();
      triggerWordHint();
      return;
    }
    if (e.code === "Space" && e.shiftKey) {
      e.preventDefault();
      fillCurrentWord();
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

  el.wordsBreakdownContainer.addEventListener("click", (e) => {
    const chipEl = e.target.closest("[data-word-idx]");
    if (!chipEl) return;
    const wordIdx = Number(chipEl.dataset.wordIdx);
    const cleanText = chipEl.dataset.cleanText;
    const wObj = state.sentences[state.currentSentenceIndex]?.words[wordIdx];
    if (wObj) {
      speakText(cleanText);
      wObj.isRevealed = true;
      updateCharSpansVisuals();
      syncBreakdownChipsStatus();
      updateWordRecognitionCard();
      scheduleCaretUpdate();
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
    triggerWordHint();
    focusTypingArena();
  });
  el.btnFillWord.addEventListener("click", () => {
    fillCurrentWord();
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

  el.btnToggleWordPeek.addEventListener("click", () => {
    const wObj = state.sentences[state.currentSentenceIndex]?.words[state.currentWordIndex];
    if (wObj) {
      wObj.isRevealed = true;
      updateCharSpansVisuals();
      syncBreakdownChipsStatus();
      updateWordRecognitionCard();
      scheduleCaretUpdate();
    }
    focusTypingArena();
  });

  el.btnStudioTheme.addEventListener("click", () => {
    toggleStudioTheme();
    focusTypingArena();
  });

  // Essay Library Drawer triggers (including nav link [data-open-library])
  const openLibrary = () => {
    renderSavedEssaysList();
    el.drawerLibrary.hidden = false;
  };
  el.btnOpenLibrary.addEventListener("click", openLibrary);
  document.querySelectorAll("[data-open-library]").forEach((link) => {
    link.addEventListener("click", () => {
      openLibrary();
    });
  });

  el.btnCloseLibrary.addEventListener("click", () => {
    el.drawerLibrary.hidden = true;
    focusTypingArena();
  });

  el.btnLoadDefault.addEventListener("click", () => {
    const sample = BUILTIN_ESSAYS[0];
    el.inputEssayTitle.value = sample.title;
    el.inputCustomEn.value = sample.en;
    el.inputCustomVn.value = sample.vn.join("\n");
  });

  el.btnAutoTranslate.addEventListener("click", handleAutoTranslate);

  el.btnSaveCustom.addEventListener("click", () => {
    const title = el.inputEssayTitle.value.trim() || "Bài essay cá nhân";
    const enVal = el.inputCustomEn.value.trim();
    const vnVal = el.inputCustomVn.value.trim();
    if (!enVal) {
      el.inputCustomEn.focus();
      showToast("Hãy dán đoạn văn tiếng Anh trước khi lưu.");
      return;
    }

    const vnArray = vnVal
      ? vnVal
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
      : [];
    const newEssay = {
      id: "essay-" + Date.now(),
      title,
      en: enVal,
      vn: vnArray,
    };

    state.savedEssays.push(newEssay);
    saveEssaysToStorage();
    loadEssayObject(newEssay);
    el.drawerLibrary.hidden = true;
    focusTypingArena();
  });

  el.btnRestartEssay.addEventListener("click", () => {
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
  state.currentWordIndex = 0;
  state.currentCharIndex = 0;
  state.consecutiveErrors = 0;
  const curSent = state.sentences[state.currentSentenceIndex];
  if (curSent) curSent.words.forEach((w) => (w.isRevealed = false));
  buildPreRenderedDOM();
}

function renderSavedEssaysList() {
  el.essaySavedList.replaceChildren();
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
      el.drawerLibrary.hidden = true;
      focusTypingArena();
    });
    wrap.appendChild(loadBtn);

    if (state.savedEssays.length > 1) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "st-saved-item__del";
      delBtn.setAttribute("aria-label", `Xóa ${essay.title}`);
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => {
        state.savedEssays = state.savedEssays.filter((item) => item.id !== essay.id);
        saveEssaysToStorage();
        if (state.currentEssayId === essay.id) {
          loadEssayObject(state.savedEssays[0]);
        } else {
          renderSavedEssaysList();
        }
      });
      wrap.appendChild(delBtn);
    }

    frag.appendChild(wrap);
  });

  el.essaySavedList.appendChild(frag);
}

async function handleAutoTranslate() {
  const enText = el.inputCustomEn.value.trim();
  if (!enText) {
    el.inputCustomEn.focus();
    showToast("Hãy nhập văn bản tiếng Anh để tách câu và dịch.");
    return;
  }

  const prevLabel = el.btnAutoTranslate.textContent;
  el.btnAutoTranslate.textContent = "Đang dịch từng câu…";
  el.btnAutoTranslate.disabled = true;

  const sentences = enText.match(/[^.!?]+(?:[.!?]+|$)/g) || [enText];

  try {
    const results = await Promise.all(
      sentences.map(async (sent) => {
        const trimmed = sent.trim();
        if (!trimmed) return "";
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        try {
          const res = await fetch(
            `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|vi`,
            { signal: ctrl.signal }
          );
          const data = await res.json();
          return data?.responseData?.translatedText || trimmed;
        } catch {
          return trimmed;
        } finally {
          clearTimeout(timer);
        }
      })
    );
    el.inputCustomVn.value = results.join("\n");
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
