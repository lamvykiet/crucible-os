import { LEVEL_WORDS, NGSL_WORDS } from "./openLists.data";
import type { PackUnit, PackWord, VocabPack } from "./types";

/**
 * Các bộ từ dựng từ danh sách GIẤY PHÉP MỞ (CEFR-J, Octanove C1/C2, NGSL,
 * CMUdict) — xem `scripts/build-vocab-packs.mjs` và đầu `openLists.data.ts`.
 *
 * Thay cho Oxford 3000/5000 và "từ IELTS theo band" của các app khác: cùng là từ
 * đã gắn cấp A1→C2, nhưng danh sách Oxford thuộc bản quyền của OUP. Band IELTS
 * quy từ cấp CEFR theo đúng bảng mà Lộ trình dùng (`LEVEL_BAND`), để hai chỗ
 * không nói hai con số khác nhau.
 *
 * Chỉ có từ, phiên âm (giọng Mỹ), từ loại. Nghĩa và ví dụ do ứng dụng soạn lúc
 * mở tới từng ngày, như bộ theo sách.
 */

const UNIT_SIZE = 20;

const CREDIT_CEFR =
  "Danh sách: CEFR-J Wordlist 1.5 (Yukio Tono, TUFS) và Octanove C1/C2 (CC BY-SA 4.0). Phiên âm Mỹ: CMUdict.";
const CREDIT_NGSL =
  "Danh sách: New General Service List 1.2 (Browne, Culligan, Phillips — CC BY-SA 4.0). Phiên âm Mỹ: CMUdict.";

/** Band IELTS tương đương — khớp `LEVEL_BAND` của Lộ trình, thêm C2. */
const BAND: Record<string, string> = {
  A1: "IELTS ~2.5", A2: "IELTS ~3.5", B1: "IELTS 4.0–5.0", B2: "IELTS 5.5–6.5", C1: "IELTS 7.0–7.5", C2: "IELTS 8.0+",
};

const TOPIC_TITLE: Record<string, string> = {
  travel: "Du lịch",
  food: "Ẩm thực",
  work: "Công việc",
  education: "Giáo dục",
  health: "Sức khoẻ",
  shopping: "Mua sắm",
  home: "Nhà cửa & đồ vật",
  leisure: "Giải trí & sở thích",
  people: "Con người & các mối quan hệ",
  news: "Tin tức & đời sống",
};

interface Row extends PackWord {
  /** Chủ đề (khối cấp) hoặc cấp CEFR (khối NGSL). */
  extra: string[];
}

const parse = (block: string): Row[] =>
  block
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [term, ipa = "", pos = "", extra = ""] = line.split("|");
      return { term, ipa, pos, extra: extra ? extra.split(",") : [] };
    });

const chunk = (rows: PackWord[], title: (i: number) => string, from = 0): PackUnit[] => {
  const units: PackUnit[] = [];
  for (let i = 0; i < rows.length; i += UNIT_SIZE) {
    units.push({
      unit: from + units.length + 1,
      section: "",
      title: title(units.length),
      words: rows.slice(i, i + UNIT_SIZE).map(({ term, ipa, pos }) => ({ term, ipa, pos })),
    });
  }
  return units;
};

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const byLevel = Object.fromEntries(LEVELS.map((lv) => [lv, parse(LEVEL_WORDS[lv] ?? "")]));

/** Mỗi cấp một bộ, xếp theo tần suất (từ hay gặp học trước). */
const levelPacks: VocabPack[] = LEVELS.map((lv) => {
  const rows = byLevel[lv];
  return {
    id: `cefr-${lv.toLowerCase()}`,
    title: `Từ vựng ${lv} · ${BAND[lv]}`,
    langCode: "en",
    level: lv,
    group: "level",
    note: `${rows.length} từ cấp ${lv}, từ hay gặp học trước. ${CREDIT_CEFR}`,
    units: chunk(rows, (i) => `${lv} · phần ${i + 1}`),
  };
});

/**
 * Mỗi chủ đề một bộ, đi từ cấp dễ lên khó. Tên phần mang tên chủ đề — giáo trình
 * dùng tên phần làm gợi ý khi soạn câu ví dụ, nên ví dụ sẽ bám đúng chủ đề.
 */
const topicPacks: VocabPack[] = Object.entries(TOPIC_TITLE).map(([key, title]) => {
  const units: PackUnit[] = [];
  let count = 0;
  for (const lv of LEVELS) {
    const rows = byLevel[lv].filter((r) => r.extra.includes(key));
    if (!rows.length) continue;
    count += rows.length;
    units.push(...chunk(rows, (i) => `${title} · ${lv}${i ? ` (${i + 1})` : ""}`, units.length));
  }
  const levels = LEVELS.filter((lv) => byLevel[lv].some((r) => r.extra.includes(key)));
  return {
    id: `topic-${key}`,
    title: `Chủ đề: ${title}`,
    langCode: "en",
    level: levels.length ? `${levels[0]}–${levels[levels.length - 1]}` : "A1",
    group: "topic",
    note: `${count} từ về ${title.toLowerCase()}, đi từ cấp dễ lên khó. ${CREDIT_CEFR}`,
    units,
  };
});

const ngslRows = parse(NGSL_WORDS);
const ngslPack: VocabPack = {
  id: "ngsl",
  title: "2.800 từ thông dụng nhất",
  langCode: "en",
  level: "A1–B2",
  group: "frequency",
  note: `Phủ khoảng 90% chữ trong văn bản thường gặp, xếp đúng thứ tự tần suất. ${CREDIT_NGSL}`,
  units: chunk(ngslRows, (i) => `Từ ${i * UNIT_SIZE + 1}–${(i + 1) * UNIT_SIZE}`),
};

export const OPEN_LIST_PACKS: VocabPack[] = [...levelPacks, ngslPack, ...topicPacks];
