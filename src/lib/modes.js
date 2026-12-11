/**
 * Canonical 6 study & multiplayer modes from original Vocaquill source
 * (src/vocab.js & src/vocab-multiplayer.js & server.mjs)
 */

export const SOLO_MODES = [
  {
    id: "flashcards",
    name: "Thẻ ghi nhớ",
    shortDesc: "Lật thẻ xem từ loại, nghĩa, ví dụ và đánh dấu Đã nhớ / Cần ôn.",
    group: "solo",
  },
  {
    id: "learn",
    name: "Học",
    shortDesc: "Trắc nghiệm 4 lựa chọn kết hợp gõ từ tiếng Anh, tự lặp lại từ sai.",
    group: "solo",
  },
  {
    id: "test",
    name: "Kiểm tra",
    shortDesc: "Tạo đề theo số câu tùy chọn, chấm điểm và tổng hợp câu sai.",
    group: "solo",
  },
];

export const MULTIPLAYER_MODES = [
  {
    id: "live",
    name: "Quizlet Live",
    shortDesc: "Chia đội và phối hợp chọn nghĩa đúng. Đội đạt điểm mục tiêu trước thắng.",
    group: "multiplayer",
    minItems: 2,
  },
  {
    id: "blast",
    name: "Blast",
    shortDesc: "Chạm mục tiêu đang di chuyển mang đáp án đúng trước khi hết giờ.",
    group: "multiplayer",
    minItems: 2,
  },
  {
    id: "match",
    name: "Chơi nhóm Ghép thẻ",
    shortDesc: "Cả đội cùng ghép cặp từ – nghĩa trên bàn chung, xếp hạng theo thời gian.",
    group: "multiplayer",
    minItems: 2,
  },
];

export const ALL_MODES = [...SOLO_MODES, ...MULTIPLAYER_MODES];

export function getModeMeta(modeId) {
  return ALL_MODES.find((m) => m.id === modeId) || null;
}

export function isSoloMode(modeId) {
  return SOLO_MODES.some((m) => m.id === modeId);
}

export function isMultiplayerMode(modeId) {
  return MULTIPLAYER_MODES.some((m) => m.id === modeId);
}
