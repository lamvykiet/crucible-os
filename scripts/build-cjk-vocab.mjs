#!/usr/bin/env node
/**
 * Sinh kho từ cho bốn thứ tiếng Á Đông: `src/lib/cjk/data/{cmn,cmn-TW,ja,ko}.json`.
 *
 *   node scripts/build-cjk-vocab.mjs <thư-mục-nguồn>
 *
 * Thư mục nguồn (tải tay, KHÔNG đưa vào repo):
 *   hsk.json         drkameleon/complete-hsk-vocabulary  complete.min.json      (MIT)
 *   tocfl.json       PSeitz/tocfl  tocfl_words.json — danh sách chính thức của SC-TOP (Đài Loan)
 *   cvdict.u8        ph0ngp/CVDICT  CVDICT.u8 — CC-CEDICT dịch sang tiếng Việt (CC BY-SA 4.0)
 *   hanvietData.js   ph0ngp/hanviet-pinyin-words  src/hanvietData.js — âm Hán-Việt theo pinyin (MIT)
 *   unihan/          Unicode Unihan.zip (giản → phồn, cách đọc phổ biến nhất)
 *   n1..n5.csv       jamsinclair/open-anki-jlpt-decks  src/n*.csv (MIT, dữ liệu gốc JLPT của J. Waller)
 *   ko.tsv           julienshim/combined_korean_vocabulary_list  results.tsv
 *                    (gộp danh sách từ học tiếng Hàn của Viện Quốc ngữ Quốc gia Hàn Quốc)
 *   tr/*-out.json    nghĩa tiếng Việt cho tiếng Nhật/Hàn — Claude dịch ngày 04/12/2026 từ
 *                    nghĩa tiếng Anh (Nhật) hoặc từ hanja + cụm từ gợi ý (Hàn), vì hai nguồn
 *                    trên không có tiếng Việt.
 *
 * Chỉ lấy DỮ KIỆN: chữ, cách đọc, cấp, chủ đề, nghĩa từ điển. Không chép nội dung
 * bài học của trang nào. VocaPy chỉ là mẫu tính năng.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = process.argv[2];
if (!src) {
  console.error("Thiếu thư mục nguồn. Xem đầu file.");
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "src", "lib", "cjk", "data");
fs.mkdirSync(outDir, { recursive: true });
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");
const SET_SIZE = 30;

// ── Nguồn chung ────────────────────────────────────────────────────────────
const unihan = { trad: new Map(), mandarin: new Map() };
for (const line of read("unihan/Unihan_Variants.txt").split("\n")) {
  const m = line.match(/^U\+([0-9A-F]+)\t(kTraditionalVariant|kJapaneseOldVariant)\t(.+)$/);
  if (!m) continue;
  const self = String.fromCodePoint(parseInt(m[1], 16));
  const vars = m[3].split(/\s+/).map((v) => String.fromCodePoint(parseInt(v.replace(/^U\+/, "").replace(/<.*$/, ""), 16))).filter((c) => c !== self);
  if (!unihan.trad.has(self)) unihan.trad.set(self, []);
  unihan.trad.get(self).push(...vars);
}
for (const line of read("unihan/Unihan_Readings.txt").split("\n")) {
  const m = line.match(/^U\+([0-9A-F]+)\tkMandarin\t(\S+)/);
  if (m) unihan.mandarin.set(String.fromCodePoint(parseInt(m[1], 16)), m[2]);
}

const hv = JSON.parse(read("hanvietData.js").replace(/^[^{]*/, "").replace(/;?\s*$/, ""));

const TONE_MARKS = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", ü: "ǖǘǚǜ" };
/** "zhōng" → "zhong1", "ma" → "ma5". */
function markedToNumbered(syl) {
  let tone = 5;
  let plain = "";
  for (const ch of syl.normalize("NFC")) {
    let found = false;
    for (const [base, marks] of Object.entries(TONE_MARKS)) {
      const i = marks.indexOf(ch);
      if (i >= 0) {
        tone = i + 1;
        plain += base;
        found = true;
        break;
      }
    }
    if (!found) plain += ch;
  }
  return plain.replace(/ü/g, "u:").toLowerCase() + tone;
}
const stripTones = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[0-9\s'·-]/g, "").replace(/u:/g, "u").replace(/ü/g, "u").toLowerCase();

/** Âm Hán-Việt một chữ: theo pinyin nếu biết, không thì theo cách đọc phổ biến nhất. */
function hvChar(ch, numbered) {
  const forms = [ch, ...(unihan.trad.get(ch) ?? [])];
  for (const c of forms) {
    const entry = hv[c];
    if (!entry) continue;
    if (entry["*"]?.length) return entry["*"][0];
    const key = numbered?.toLowerCase().replace("u:", "v");
    if (key && entry[key]?.length) return entry[key][0];
    if (key && entry[key.replace("v", "u:")]?.length) return entry[key.replace("v", "u:")][0];
    const common = unihan.mandarin.get(c) ?? unihan.mandarin.get(ch);
    if (common) {
      const k = markedToNumbered(common);
      if (entry[k]?.length) return entry[k][0];
    }
    const first = Object.values(entry).find((v) => v.length);
    if (first) return first[0];
  }
  return null;
}
const isHan = (ch) => /\p{Script=Han}/u.test(ch);
/** Âm Hán-Việt cả từ; null nếu có chữ Hán không tra được. Chữ không phải Hán (kana) bỏ qua. */
function hvWord(word, numberedSyllables) {
  const chars = [...word];
  const hanCount = chars.filter(isHan).length;
  if (!hanCount) return null;
  const useSyl = numberedSyllables && numberedSyllables.length === chars.length;
  const out = [];
  chars.forEach((ch, i) => {
    if (!isHan(ch)) return;
    const r = hvChar(ch, useSyl ? numberedSyllables[i] : null);
    out.push(r ?? "?");
  });
  if (out.includes("?")) return null;
  return out.join(" ");
}

// CVDICT: phồn thể → [{simp, pinyin, senses}]
const cv = new Map();
const cvBySimp = new Map();
for (const line of read("cvdict.u8").split("\n")) {
  if (line.startsWith("#")) continue;
  const m = line.match(/^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/);
  if (!m) continue;
  const e = { trad: m[1], simp: m[2], pinyin: m[3], senses: m[4].split("/") };
  if (!cv.has(e.trad)) cv.set(e.trad, []);
  cv.get(e.trad).push(e);
  if (!cvBySimp.has(e.simp)) cvBySimp.set(e.simp, []);
  cvBySimp.get(e.simp).push(e);
}
function cvGloss(entries, pinyinPlain) {
  if (!entries?.length) return null;
  // Ưu tiên: đúng cách đọc, không phải tên riêng (pinyin viết hoa), nhiều nghĩa hơn
  // (mục chính) — mục "dùng trong 自個兒" chỉ là mục phụ của một chữ.
  const minor = (e) => e.senses.every((x) => /^(dùng trong|biến thể|xem |used in|variant)/i.test(x.trim()));
  const score = (e) =>
    (stripTones(e.pinyin) === pinyinPlain ? 100 : 0) + (/^[A-Z]/.test(e.pinyin) ? -50 : 0) + (minor(e) ? -40 : 0) + Math.min(e.senses.length, 10);
  const chosen = entries.slice().sort((a, b) => score(b) - score(a));
  const senses = [];
  for (const e of chosen.slice(0, 2)) {
    for (const s of e.senses) {
      const t = s.trim();
      if (!t || /^(lượng từ|lt:|cl:|biến thể|variant|xem |see |dạng cổ|họ |dùng trong|used in)/i.test(t)) continue;
      if (/^(bính âm|pinyin)/i.test(t)) continue;
      if (!senses.includes(t)) senses.push(t);
    }
  }
  if (!senses.length) return null;
  let out = "";
  for (const s of senses) {
    const next = out ? `${out}; ${s}` : s;
    if (out && (next.length > 70 || out.split("; ").length >= 3)) break;
    out = next;
  }
  return out;
}

// ── Tiếng Trung (đại lục): HSK 3.0 + HSK 2.0 + chủ đề TOCFL đổi sang giản thể ──────
const hsk = JSON.parse(read("hsk.json"));
const tocfl = read("tocfl.json").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const TOPIC_VI = {
  "核心詞": "Từ cốt lõi", "1.個人資料": "Thông tin cá nhân", "2.日常起居": "Sinh hoạt hằng ngày", "3.職業": "Nghề nghiệp",
  "4.休閒、娛樂": "Giải trí", "5.交通、旅遊": "Giao thông, du lịch", "6.社交、人際": "Giao tiếp, quan hệ",
  "7.身體、醫療": "Cơ thể, y tế", "8.教育、學習": "Giáo dục, học tập", "9.購物、商店": "Mua sắm",
  "10.餐飲、烹飪": "Ăn uống, nấu nướng", "11.公共服務": "Dịch vụ công", "12.安全": "An toàn", "13.自然環境": "Thiên nhiên, môi trường",
  "14.社會": "Xã hội", "15.文化": "Văn hoá", "16.情緒、態度": "Cảm xúc, thái độ", "17.科技": "Khoa học, công nghệ",
};

function buildChinese() {
  const words = [];
  const index = new Map();
  const add = (w) => {
    if (index.has(w.w)) return index.get(w.w);
    index.set(w.w, words.length);
    words.push(w);
    return words.length - 1;
  };
  const tradToSimp = new Map();
  const levelLists = {};
  for (const item of hsk) {
    const f = item.f[0];
    const numbered = f.i.n.split(/\s+/);
    const w = {
      w: item.s,
      a: f.t !== item.s ? f.t : undefined,
      r: f.i.y,
      hv: hvWord(f.t, numbered) ?? hvWord(item.s, numbered) ?? undefined,
      vi: cvGloss(cvBySimp.get(item.s), stripTones(f.i.n)) ?? undefined,
      en: f.m.slice(0, 3).join("; "),
      mw: f.c?.length ? f.c.join(", ") : undefined,
      q: item.q,
    };
    tradToSimp.set(f.t, item.s);
    for (const l of item.l) {
      (levelLists[l] ??= []).push(w);
    }
  }
  const paths = [];
  const pushLevelPath = (group, prefix, lv, title, slug) => {
    const list = (levelLists[prefix + lv] ?? []).slice().sort((x, y) => (x.q ?? 1e9) - (y.q ?? 1e9));
    if (!list.length) return;
    const ids = list.map(add);
    paths.push({ id: `${slug}-${lv}`, group, title, level: String(lv), sets: chunk(ids) });
  };
  for (let lv = 1; lv <= 7; lv++) pushLevelPath("HSK 3.0", "n", lv, lv === 7 ? "HSK 3.0 · Cấp 7–9" : `HSK 3.0 · Cấp ${lv}`, "hsk3");
  for (let lv = 1; lv <= 6; lv++) pushLevelPath("HSK 2.0", "o", lv, `HSK ${lv} (2.0)`, "hsk2");

  // Chủ đề: lấy nhóm tình huống của TOCFL, đổi chữ sang giản thể.
  const topics = new Map();
  for (const t of tocfl) {
    const key = t.situation?.trim();
    if (!key || !TOPIC_VI[key] || key === "核心詞" || t.tocfl_level > 5) continue;
    const trad = t.text.replace(/[()（）]/g, "").split("/")[0];
    const simp = tradToSimp.get(trad) ?? cv.get(trad)?.[0]?.simp;
    if (!simp) continue;
    let id = index.get(simp);
    if (id === undefined) {
      const entries = cvBySimp.get(simp);
      const plain = stripTones(t.pinyin);
      const numbered = entries?.find((e) => stripTones(e.pinyin) === plain)?.pinyin.split(/\s+/);
      id = add({ w: simp, a: trad !== simp ? trad : undefined, r: t.pinyin, hv: hvWord(trad, numbered) ?? undefined, vi: cvGloss(entries, plain) ?? undefined });
    }
    if (!topics.has(key)) topics.set(key, []);
    const arr = topics.get(key);
    if (!arr.includes(id)) arr.push(id);
  }
  for (const [key, ids] of topics) {
    paths.push({ id: `topic-${key.split(".")[0]}`, group: "Theo chủ đề", title: TOPIC_VI[key], level: "", sets: chunk(ids) });
  }
  return { words, paths };
}

// ── Tiếng Trung Đài Loan: TOCFL (phồn thể + chú âm) ─────────────────────────
function buildTaiwan() {
  const words = [];
  const index = new Map();
  const byLevel = {};
  const byTopic = new Map();
  for (const t of tocfl) {
    const text = t.text.replace(/[()（）]/g, "");
    const main = text.split("/")[0];
    if (index.has(main)) continue;
    const entries = cv.get(main);
    const plain = stripTones(t.pinyin);
    const match = entries?.find((e) => stripTones(e.pinyin) === plain) ?? entries?.[0];
    const w = {
      w: t.text.split("/")[0],
      a: match && match.simp !== main ? match.simp : undefined,
      r: t.zhuyin,
      p: t.pinyin,
      hv: hvWord(main, match?.pinyin.split(/\s+/)) ?? undefined,
      vi: cvGloss(entries, plain) ?? undefined,
    };
    index.set(main, words.length);
    const id = words.length;
    words.push(w);
    (byLevel[t.tocfl_level] ??= []).push({ id, f: (t.written_per_million ?? 0) + (t.spoken_per_million ?? 0) });
    const key = t.situation?.trim();
    if (key && TOPIC_VI[key] && t.tocfl_level <= 5) {
      if (!byTopic.has(key)) byTopic.set(key, []);
      byTopic.get(key).push(id);
    }
  }
  const LV = { 1: "Cấp 1 · Nhập môn", 2: "Cấp 2 · Căn bản", 3: "Cấp 3 · Tiến cấp", 4: "Cấp 4 · Cao cấp", 5: "Cấp 5 · Lưu loát", 6: "Cấp 6 · Thông thạo", 7: "Cấp 7 · Chuyên sâu" };
  const paths = [];
  for (const lv of Object.keys(byLevel).sort()) {
    const ids = byLevel[lv].sort((x, y) => y.f - x.f).map((x) => x.id);
    paths.push({ id: `tocfl-${lv}`, group: "TOCFL", title: `TOCFL ${LV[lv]}`, level: String(lv), sets: chunk(ids) });
  }
  for (const [key, ids] of byTopic) {
    if (key === "核心詞") continue;
    paths.push({ id: `topic-${key.split(".")[0]}`, group: "Theo chủ đề", title: TOPIC_VI[key], level: "", sets: chunk(ids) });
  }
  return { words, paths };
}

// ── Tiếng Nhật: JLPT N5 → N1 ────────────────────────────────────────────────
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length >= head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
function loadTr(prefix) {
  const out = {};
  for (const f of fs.readdirSync(path.join(src, "tr"))) {
    if (f.startsWith(prefix) && f.endsWith("-out.json")) Object.assign(out, JSON.parse(read(path.join("tr", f))));
  }
  return out;
}
function buildJapanese() {
  const vi = loadTr("ja");
  const words = [];
  const index = new Map();
  const paths = [];
  // id dịch: n5/n4 dùng chung đếm "n<lv>-<thứ tự gộp>", n3 "n3-<thứ tự>" — dựng lại đúng thứ tự đó.
  const seen = new Set();
  let counter45 = 0;
  let counter3 = 0;
  for (const lv of [5, 4, 3, 2, 1]) {
    const ids = [];
    for (const r of parseCsv(read(`n${lv}.csv`))) {
      const key = `${r.expression}|${r.reading}`;
      let trId = null;
      if (!seen.has(key)) {
        seen.add(key);
        if (lv >= 4) trId = `n${lv}-${counter45++}`;
        else if (lv === 3) trId = `n3-${counter3++}`;
      }
      if (index.has(key)) continue;
      index.set(key, words.length);
      ids.push(words.length);
      words.push({
        w: r.expression,
        r: r.reading !== r.expression ? r.reading : undefined,
        p: kanaToRomaji(r.reading),
        hv: hvWord(r.expression) ?? undefined,
        vi: (trId && vi[trId]) || undefined,
        en: r.meaning,
      });
    }
    paths.push({ id: `jlpt-n${lv}`, group: "JLPT", title: `JLPT N${lv}`, level: `N${lv}`, sets: chunk(ids) });
  }
  return { words, paths };
}

// ── Tiếng Hàn: TOPIK I / II theo danh sách của Viện Quốc ngữ ─────────────────
function buildKorean() {
  const tr = loadTr("ko");
  const rows = read("ko.tsv").replace(/\r/g, "").split("\n").filter(Boolean).map((l) => l.split("\t"));
  const head = rows.shift();
  const col = (r, name) => r[head.indexOf(name)] ?? "";
  const words = [];
  const groups = { "초급A": [], "초급B": [], "초급C": [], "초급": [], "중급A": [], "중급B": [], "중급C": [], "중급": [] };
  const seen = new Set();
  rows.forEach((r, i) => {
    const level = col(r, "topik_level");
    if (!level) return;
    const t = tr[`k${i}`];
    const w = col(r, "word").replace(/\d+$/, "");
    const hanja = col(r, "hanja");
    const key = `${w}|${hanja}`;
    if (seen.has(key)) return;
    seen.add(key);
    const id = words.length;
    words.push({
      w,
      p: romanizeHangul(w),
      hj: hanja || undefined,
      hv: hanja ? hvWord(hanja) ?? undefined : undefined,
      vi: t?.vi || undefined,
      en: t?.en || undefined,
      pos: POS_KO[col(r, "part_of_speech")] ?? undefined,
      rank: Number(col(r, "rank")) || 99999,
    });
    const g = groups[level + col(r, "nikl_level")] ?? groups[level];
    g.push(id);
  });
  const paths = [];
  const order = [
    ["topik1-a", "TOPIK I", "TOPIK I · Cơ bản nhất", "1", [...groups["초급A"]]],
    ["topik1-b", "TOPIK I", "TOPIK I · Sơ cấp", "2", [...groups["초급B"], ...groups["초급C"], ...groups["초급"]]],
    ["topik2-b", "TOPIK II", "TOPIK II · Trung cấp", "3", [...groups["중급A"], ...groups["중급B"]]],
    ["topik2-c", "TOPIK II", "TOPIK II · Trung cao cấp", "4", [...groups["중급C"], ...groups["중급"]]],
  ];
  for (const [id, group, title, level, ids] of order) {
    ids.sort((x, y) => words[x].rank - words[y].rank);
    if (ids.length) paths.push({ id, group, title, level, sets: chunk(ids) });
  }
  for (const w of words) delete w.rank;
  return { words, paths };
}
const POS_KO = { "명사": "danh từ", "동사": "động từ", "형용사": "tính từ", "부사": "phó từ", "대명사": "đại từ", "수사": "số từ", "관형사": "định từ", "감탄사": "thán từ", "조사": "trợ từ", "의존명사": "danh từ phụ thuộc", "보조동사": "trợ động từ", "보조형용사": "trợ tính từ", "접사": "phụ tố", "어미": "vĩ tố" };

// ── Phiên âm Latin ──────────────────────────────────────────────────────────
const KANA = {
  あ:"a",い:"i",う:"u",え:"e",お:"o",か:"ka",き:"ki",く:"ku",け:"ke",こ:"ko",さ:"sa",し:"shi",す:"su",せ:"se",そ:"so",
  た:"ta",ち:"chi",つ:"tsu",て:"te",と:"to",な:"na",に:"ni",ぬ:"nu",ね:"ne",の:"no",は:"ha",ひ:"hi",ふ:"fu",へ:"he",ほ:"ho",
  ま:"ma",み:"mi",む:"mu",め:"me",も:"mo",や:"ya",ゆ:"yu",よ:"yo",ら:"ra",り:"ri",る:"ru",れ:"re",ろ:"ro",わ:"wa",ゐ:"wi",ゑ:"we",を:"o",ん:"n",
  が:"ga",ぎ:"gi",ぐ:"gu",げ:"ge",ご:"go",ざ:"za",じ:"ji",ず:"zu",ぜ:"ze",ぞ:"zo",だ:"da",ぢ:"ji",づ:"zu",で:"de",ど:"do",
  ば:"ba",び:"bi",ぶ:"bu",べ:"be",ぼ:"bo",ぱ:"pa",ぴ:"pi",ぷ:"pu",ぺ:"pe",ぽ:"po",ゔ:"vu",
  ぁ:"a",ぃ:"i",ぅ:"u",ぇ:"e",ぉ:"o",
};
const YOON = { ゃ: "ya", ゅ: "yu", ょ: "yo" };
function kanaToRomaji(input) {
  if (!input) return undefined;
  input = input.split(/[;；,、]/)[0].trim();
  const s = [...input].map((c) => {
    const code = c.codePointAt(0);
    return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : c;
  });
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "っ") {
      const next = KANA[s[i + 1]];
      if (next) out += next[0] === "c" ? "t" : next[0];
      continue;
    }
    if (c === "ー") {
      const m = out.match(/[aeiou]$/);
      if (m) out += m[0];
      continue;
    }
    if (YOON[c]) {
      const prev = out.slice(-2);
      if (/(shi|chi|ji)$/.test(out)) out = out.slice(0, -1) + YOON[c].slice(1);
      else if (/i$/.test(prev)) out = out.slice(0, -1) + YOON[c];
      else out += YOON[c];
      continue;
    }
    if (KANA[c] !== undefined) out += KANA[c];
    else if (/[\s・〜～]/.test(c)) out += c === "・" ? " " : c;
    else return undefined; // còn kanji/ký tự lạ — không đoán
  }
  return out;
}

const L_INIT = ["g","kk","n","d","tt","r","m","b","pp","s","ss","","j","jj","ch","k","t","p","h"];
const V_MED = ["a","ae","ya","yae","eo","e","yeo","ye","o","wa","wae","oe","yo","u","wo","we","wi","yu","eu","ui","i"];
const T_FIN = ["","k","k","k","n","n","n","t","l","k","m","l","l","l","p","l","m","p","p","t","t","ng","t","t","k","t","p","t"];
/** Romaja quốc ngữ (Revised Romanization), có nối âm cơ bản: phụ âm cuối gặp ㅇ đầu thì đọc nối. */
function romanizeHangul(word) {
  const sy = [...word].map((c) => {
    const code = c.codePointAt(0) - 0xac00;
    if (code < 0 || code > 11171) return { raw: c };
    return { i: Math.floor(code / 588), v: Math.floor((code % 588) / 28), t: code % 28 };
  });
  const FIN_TO_INIT = { 1: 0, 2: 1, 4: 2, 7: 3, 8: 5, 16: 6, 17: 7, 19: 9, 20: 10, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17, 27: 18 };
  let out = "";
  for (let k = 0; k < sy.length; k++) {
    const s = sy[k];
    if (s.raw !== undefined) { out += s.raw === "-" ? "" : s.raw; continue; }
    const next = sy[k + 1];
    let init = L_INIT[s.i];
    if (k === 0 && s.i === 5) init = "r"; // ㄹ đầu từ (từ mượn)
    out += init + V_MED[s.v];
    if (s.t) {
      if (next && next.i === 11 && FIN_TO_INIT[s.t] !== undefined && s.t !== 21) {
        next.i = FIN_TO_INIT[s.t]; // nối âm
        if (s.t === 8) next.i = 5;
      } else out += T_FIN[s.t];
    }
  }
  return out.replace(/^r/, (m) => (word.startsWith("라") || word.startsWith("레") || word.startsWith("로") ? m : "r"));
}

function chunk(ids) {
  const sets = [];
  for (let i = 0; i < ids.length; i += SET_SIZE) sets.push(ids.slice(i, i + SET_SIZE));
  // Bộ cuối quá lẻ (< 10 từ) thì gộp vào bộ trước.
  if (sets.length > 1 && sets[sets.length - 1].length < 10) sets[sets.length - 2].push(...sets.pop());
  return sets;
}

const SOURCES = {
  cmn: ["HSK 2.0/3.0: drkameleon/complete-hsk-vocabulary (MIT)", "Nghĩa tiếng Việt: CVDICT của Phong Phan (CC BY-SA 4.0)", "Âm Hán-Việt: ph0ngp/hanviet-pinyin-words (MIT)", "Chủ đề: danh sách TOCFL của SC-TOP"],
  "cmn-TW": ["TOCFL: danh sách từ chính thức của SC-TOP (Đài Loan), qua PSeitz/tocfl", "Nghĩa tiếng Việt: CVDICT của Phong Phan (CC BY-SA 4.0)", "Âm Hán-Việt: ph0ngp/hanviet-pinyin-words (MIT)"],
  ja: ["JLPT: jamsinclair/open-anki-jlpt-decks (MIT, dữ liệu của Jonathan Waller)", "Nghĩa tiếng Việt N5–N3: Claude dịch từ nghĩa tiếng Anh (04/12/2026)", "Âm Hán-Việt: ph0ngp/hanviet-pinyin-words (MIT)"],
  ko: ["Danh sách từ học tiếng Hàn của Viện Quốc ngữ Quốc gia Hàn Quốc, qua julienshim/combined_korean_vocabulary_list (MIT)", "Nghĩa tiếng Việt: Claude dịch từ hanja + cụm từ gợi ý (04/12/2026)", "Âm Hán-Việt từ hanja: ph0ngp/hanviet-pinyin-words (MIT)"],
};

const builders = { cmn: buildChinese, "cmn-TW": buildTaiwan, ja: buildJapanese, ko: buildKorean };
for (const [code, build] of Object.entries(builders)) {
  const { words, paths } = build();
  for (const w of words) for (const k of Object.keys(w)) if (w[k] === undefined || w[k] === "") delete w[k];
  for (const w of words) delete w.q;
  const data = { code, sources: SOURCES[code], words, paths };
  fs.writeFileSync(path.join(outDir, `${code}.json`), JSON.stringify(data));
  const withVi = words.filter((w) => w.vi).length;
  const withHv = words.filter((w) => w.hv).length;
  console.log(`${code}: ${words.length} từ, ${paths.length} lộ trình, ${paths.reduce((n, p) => n + p.sets.length, 0)} bộ; có nghĩa Việt ${withVi}, có Hán-Việt ${withHv}`);
}
