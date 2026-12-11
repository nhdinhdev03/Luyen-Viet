/**
 * Personal Deck Bulk Import Parser (Tab, CSV/Comma, Colon, Dash, Auto, Custom)
 * - Retains all original delimiters and EN/VI boundary heuristic
 * - Produces exact per-line error diagnostics (lineNumber, rawLine, reason)
 *   so the UI keeps the user's pasted text intact and points to every line needing fixes.
 */

const VI_DIACRITIC_RE =
  /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

const VI_ASCII_STARTERS = new Set([
  "xin", "theo", "khong", "nguoi", "cong", "viec", "thoi", "quen", "tien", "tieu",
  "hoc", "ngay", "nha", "nhieu", "rat", "nhung", "cac", "cai", "su", "trong", "ngoai",
  "tren", "duoi", "truoc", "sau", "khi", "neu", "tuy", "cho", "cua", "voi", "nhu",
  "thay", "khien", "giup", "tao", "tang", "giam", "giu", "mang", "dua", "gui", "nhan",
  "mua", "tra", "doc", "viet", "nghe", "noi", "xem", "tim", "biet", "hieu", "nghi",
  "chon", "dong", "chay", "dung", "ngoi", "uong", "ngu", "choi", "thich", "yeu",
  "ghet", "muon", "phai", "nen", "dang", "chua", "hoan", "thanh", "phat", "trien",
  "giai", "quyet", "thien", "kiem", "soat", "tiet", "giao", "duc", "kinh", "truong",
  "hoi", "suc", "khoe", "hoa", "gia", "dinh", "cuoc", "song", "thong", "quan",
  "thuong", "xuyen", "luon", "doi", "luoi", "bieng", "thu", "gian", "thoai", "mai",
  "nhanh", "cham", "khac", "giong", "chung", "rieng", "chinh", "phu", "moi", "tot",
  "xau", "vui", "buon", "kho", "cao", "thap", "dai", "ngan", "gan", "sai", "hay",
  "hoac", "va", "la", "co", "di", "lam", "len", "xuong", "vao", "qua", "lai", "tai",
  "boi", "tu", "den", "ve", "mot", "hai", "bon", "bay", "tam", "chin", "muoi", "chao",
]);

export function unescapeCustomSep(str) {
  return String(str || "").replace(/\\t/g, "\t").replace(/\\n/g, "\n");
}

export function splitCsvFirstColumn(line) {
  if (!line.startsWith('"')) {
    const idx = line.indexOf(",");
    if (idx < 0) return { ok: false, reason: "Thiếu dấu phẩy (,) ngăn cách giữa từ và nghĩa." };
    return { ok: true, pair: [line.slice(0, idx), line.slice(idx + 1)] };
  }
  let i = 1;
  let col1 = "";
  let closed = false;
  while (i < line.length) {
    if (line[i] === '"') {
      if (line[i + 1] === '"') {
        col1 += '"';
        i += 2;
        continue;
      }
      i++;
      closed = true;
      break;
    }
    col1 += line[i++];
  }
  if (!closed) {
    return { ok: false, reason: 'Thiếu dấu ngoặc kép (") đóng cho cột đầu tiên.' };
  }
  const restStart = line.indexOf(",", i);
  if (restStart < 0) {
    return { ok: false, reason: "Thiếu dấu phẩy (,) và cột định nghĩa sau cột đầu tiên." };
  }
  let col2 = line.slice(restStart + 1).trim();
  if (col2.startsWith('"')) {
    if (!col2.endsWith('"') || col2.length < 2) {
      return { ok: false, reason: 'Thiếu dấu ngoặc kép (") đóng cho cột định nghĩa.' };
    }
    col2 = col2.slice(1, -1).replace(/""/g, '"');
  }
  return { ok: true, pair: [col1, col2] };
}

function splitEnViBoundary(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;

  const viFlags = tokens.map((t) => VI_DIACRITIC_RE.test(t));
  const firstViIdx = viFlags.indexOf(true);
  const lastViIdx = viFlags.lastIndexOf(true);
  const firstClean = tokens[0].replace(/[^a-zA-Z]/g, "").toLowerCase();
  const startsWithVi =
    firstViIdx === 0 ||
    (firstViIdx === 1 && Boolean(firstClean) && VI_ASCII_STARTERS.has(firstClean));

  if (startsWithVi && lastViIdx >= 0 && lastViIdx < tokens.length - 1) {
    let splitIdx = lastViIdx + 1;
    while (splitIdx < tokens.length - 1) {
      const cur = tokens[splitIdx].replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (cur && VI_ASCII_STARTERS.has(cur)) splitIdx++;
      else break;
    }
    return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
  }

  if (firstViIdx >= 1) {
    let splitIdx = firstViIdx;
    while (splitIdx > 1) {
      const prev = tokens[splitIdx - 1];
      const cleanPrev = prev.replace(/[^a-zA-Z]/g, "").toLowerCase();
      if (/^[A-Z]/.test(prev) && prev !== "I") {
        splitIdx--;
        break;
      }
      if (cleanPrev && VI_ASCII_STARTERS.has(cleanPrev)) splitIdx--;
      else break;
    }
    return [tokens.slice(0, splitIdx).join(" "), tokens.slice(splitIdx).join(" ")];
  }

  for (let i = 1; i < tokens.length; i++) {
    const clean = tokens[i].replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (clean && VI_ASCII_STARTERS.has(clean)) {
      return [tokens.slice(0, i).join(" "), tokens.slice(i).join(" ")];
    }
  }
  return [tokens[0], tokens.slice(1).join(" ")];
}

export function smartSplitLine(rawLine) {
  const cleaned = rawLine.replace(/^\s*(?:\d+[.)]\s+|[•*]\s+|-\s+)/, "");
  const trimmed = cleaned.trim();
  if (!trimmed) return null;

  const tabIdx = cleaned.indexOf("\t");
  if (tabIdx > 0) return [cleaned.slice(0, tabIdx), cleaned.slice(tabIdx + 1)];

  const dashMatch = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
  if (dashMatch && dashMatch[1].trim() && dashMatch[2].trim()) {
    return [dashMatch[1], dashMatch[2]];
  }

  const colonMatch = trimmed.match(/^([^:]+?)\s*:\s+(.+)$/);
  if (colonMatch) return [colonMatch[1], colonMatch[2]];

  const pipeEqMatch = trimmed.match(/^([^|=]+?)\s*[|=]\s*(.+)$/);
  if (pipeEqMatch && pipeEqMatch[1].trim() && pipeEqMatch[2].trim()) {
    return [pipeEqMatch[1], pipeEqMatch[2]];
  }

  const multiSpaceMatch = trimmed.match(/^(.*?)\s{2,}(.+)$/);
  if (multiSpaceMatch && multiSpaceMatch[1].trim() && multiSpaceMatch[2].trim()) {
    return [multiSpaceMatch[1], multiSpaceMatch[2]];
  }

  if (trimmed.includes(",")) {
    const csvRes = splitCsvFirstColumn(trimmed);
    if (csvRes.ok && csvRes.pair[0].trim() && csvRes.pair[1].trim()) {
      return [csvRes.pair[0].trim(), csvRes.pair[1].trim()];
    }
  }

  return splitEnViBoundary(trimmed);
}

/**
 * Parse raw pasted or uploaded text into vocabulary items + explicit per-line errors.
 *
 * @param {string} rawText
 * @param {object} options
 * @param {"auto"|"tab"|"comma"|"colon"|"dash"|"custom"} [options.termMode="auto"]
 * @param {"newline"|"semicolon"|"custom"} [options.cardMode="newline"]
 * @param {string} [options.customTermSep="|"]
 * @param {string} [options.customCardSep="\\n\\n"]
 * @param {boolean} [options.swapCols=false]
 */
export function parseImportText(rawText, options = {}) {
  const {
    termMode = "auto",
    cardMode = "newline",
    customTermSep = "|",
    customCardSep = "\\n\\n",
    swapCols = false,
  } = options;

  const normalized = String(rawText || "").replace(/\r\n?/g, "\n");
  if (!normalized.trim()) {
    return { items: [], errors: [], skipped: 0, duplicates: 0, termMode };
  }

  let termSep = "\t";
  if (termMode === "comma") termSep = ",";
  else if (termMode === "colon") termSep = ":";
  else if (termMode === "dash") termSep = " - ";
  else if (termMode === "custom") {
    termSep = unescapeCustomSep(customTermSep || "|") || "|";
  }

  let cardSep = "\n";
  if (cardMode === "semicolon") cardSep = ";";
  else if (cardMode === "custom") {
    cardSep = unescapeCustomSep(customCardSep || "\\n\\n") || "\n";
  }

  // Split cards while tracking starting 1-based line number for every card
  const segments = [];
  let cursor = 0;
  let lineCounter = 1;
  while (cursor <= normalized.length) {
    const sepIdx = normalized.indexOf(cardSep, cursor);
    const chunk = sepIdx < 0 ? normalized.slice(cursor) : normalized.slice(cursor, sepIdx);
    segments.push({ text: chunk, lineNumber: lineCounter });
    if (sepIdx < 0) break;
    const consumed = normalized.slice(cursor, sepIdx + cardSep.length);
    lineCounter += (consumed.match(/\n/g) || []).length;
    cursor = sepIdx + cardSep.length;
  }

  const items = [];
  const errors = [];
  const seenPairs = new Set();
  let duplicates = 0;

  segments.forEach(({ text: rawLine, lineNumber }, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    let left = "";
    let right = "";
    let parseErr = "";

    if (termMode === "auto") {
      // Check malformed quoted CSV explicitly even in auto mode
      if (trimmed.startsWith('"') && trimmed.includes(",")) {
        const csvRes = splitCsvFirstColumn(trimmed);
        if (!csvRes.ok) {
          parseErr = csvRes.reason;
        } else {
          [left, right] = csvRes.pair;
        }
      } else {
        const pair = smartSplitLine(rawLine);
        if (!pair) {
          parseErr = "Không tách được cặp Từ và Nghĩa (cần ít nhất 2 phần hoặc dấu ngăn cách).";
        } else {
          [left, right] = pair;
        }
      }
    } else if (termMode === "comma") {
      const csvRes = splitCsvFirstColumn(trimmed);
      if (!csvRes.ok) {
        parseErr = csvRes.reason;
      } else {
        [left, right] = csvRes.pair;
      }
    } else if (termMode === "dash") {
      const m = trimmed.match(/^(.*?)\s+[-–—]\s+(.*)$/);
      if (!m) {
        parseErr = 'Thiếu dấu gạch ngang có khoảng trắng " - " ngăn cách giữa từ và nghĩa.';
      } else {
        left = m[1];
        right = m[2];
      }
    } else {
      const splitIdx = rawLine.indexOf(termSep);
      if (splitIdx < 0) {
        const label =
          termMode === "tab"
            ? "ký tự Tab"
            : termMode === "colon"
              ? 'dấu hai chấm ":"'
              : `ký tự phân cách "${termSep}"`;
        parseErr = `Không tìm thấy ${label} giữa từ và nghĩa.`;
      } else {
        left = rawLine.slice(0, splitIdx);
        right = rawLine.slice(splitIdx + termSep.length);
      }
    }

    if (parseErr) {
      errors.push({ lineNumber, raw: trimmed.slice(0, 120), reason: parseErr });
      return;
    }

    const cleanLeft = left.replace(/\s+/g, " ").trim();
    const cleanRight = right.replace(/\s+/g, " ").trim();
    if (!cleanLeft || !cleanRight) {
      errors.push({
        lineNumber,
        raw: trimmed.slice(0, 120),
        reason: !cleanLeft ? "Cột thuật ngữ đang bị trống." : "Cột định nghĩa đang bị trống.",
      });
      return;
    }

    const term = swapCols ? cleanRight : cleanLeft;
    const meaning = swapCols ? cleanLeft : cleanRight;
    const pairSig = `${term.toLowerCase()}||${meaning.toLowerCase()}`;
    if (seenPairs.has(pairSig)) {
      duplicates++;
      return;
    }
    seenPairs.add(pairSig);

    items.push({
      id: `pv-${idx}-${term.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`,
      term,
      meaning,
    });
  });

  return {
    items,
    errors,
    skipped: errors.length,
    duplicates,
    termMode,
  };
}
