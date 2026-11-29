#!/usr/bin/env node
/**
 * Sinh `src/lib/vocabPacks/openLists.data.ts` từ các danh sách từ GIẤY PHÉP MỞ.
 *
 *   node scripts/build-vocab-packs.mjs <thư-mục-nguồn>
 *
 * Thư mục nguồn phải có (tải tay, không đưa vào repo):
 *   cefrj.csv       https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/cefrj-vocabulary-profile-1.5.csv
 *   octanove.csv    https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv
 *   ngsl_stats.csv  https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv
 *   cmudict.dict    https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
 *
 * Vì sao không dùng Oxford 3000/5000: danh sách đó do Oxford University Press
 * giữ bản quyền. CEFR-J (cho phép dùng cả thương mại, phải trích nguồn) và
 * Octanove C1/C2 (CC BY-SA 4.0) cho cùng một thứ: từ đã gắn cấp A1→C2. NGSL
 * (CC BY-SA 4.0) cho thứ hạng tần suất để xếp thứ tự học. CMUdict (BSD) cho
 * phiên âm — giọng Mỹ, đổi từ ARPAbet sang IPA.
 *
 * Chỉ lấy TỪ, CẤP, TỪ LOẠI, CHỦ ĐỀ, PHIÊN ÂM — là dữ kiện. Nghĩa và câu ví dụ
 * do ứng dụng soạn lúc học (xem `api/learning/vocab-course`).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = process.argv[2];
if (!src) {
  console.error("Thiếu thư mục nguồn. Xem đầu file.");
  process.exit(1);
}
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");

// ── CSV có ngoặc kép ─────────────────────────────────────────────────────
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

// ── ARPAbet → IPA (giọng Mỹ) ─────────────────────────────────────────────
const VOWEL = {
  AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", ER: "ɝ",
  EY: "eɪ", IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u",
};
const CONS = {
  B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ", K: "k",
  L: "l", M: "m", N: "n", NG: "ŋ", P: "p", R: "r", S: "s", SH: "ʃ", T: "t",
  TH: "θ", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
// Cụm phụ âm đầu âm tiết hợp lệ — để đặt dấu nhấn trước cả cụm "st", "pl"…
const ONSET2 = new Set([
  "pl", "pr", "bl", "br", "tr", "dr", "kl", "kr", "ɡl", "ɡr", "fl", "fr", "θr",
  "ʃr", "sp", "st", "sk", "sm", "sn", "sl", "sw", "tw", "kw", "dw", "pj", "bj",
  "kj", "fj", "mj", "vj", "hj",
]);

function arpaToIpa(phones) {
  const out = phones.map((p) => {
    const m = p.match(/^([A-Z]+)([012])?$/);
    if (!m) return { s: "", v: false };
    const [, base, stress] = m;
    if (VOWEL[base]) {
      let s = VOWEL[base];
      if (base === "AH" && stress === "0") s = "ə";
      if (base === "ER" && stress === "0") s = "ɚ";
      return { s, v: true, stress };
    }
    return { s: CONS[base] ?? "", v: false };
  });
  const vowels = out.filter((x) => x.v).length;
  let res = "";
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    if (x.v && vowels > 1 && (x.stress === "1" || x.stress === "2")) {
      // Lùi về đầu âm tiết: lấy tối đa hai phụ âm đứng trước nếu thành cụm hợp lệ.
      const mark = x.stress === "1" ? "ˈ" : "ˌ";
      let back = 0;
      const prev1 = out[i - 1], prev2 = out[i - 2];
      if (prev1 && !prev1.v) {
        back = 1;
        if (prev2 && !prev2.v && ONSET2.has(prev2.s + prev1.s)) back = 2;
      }
      const cut = res.length - out.slice(i - back, i).reduce((n, y) => n + y.s.length, 0);
      res = res.slice(0, cut) + mark + res.slice(cut);
    }
    res += x.s;
  }
  return res;
}

const cmu = new Map();
for (const line of read("cmudict.dict").split("\n")) {
  const parts = line.split("#")[0].trim().split(/\s+/);
  if (parts.length < 2) continue;
  const w = parts[0];
  if (/\(\d+\)$/.test(w)) continue; // chỉ lấy cách đọc đầu tiên
  cmu.set(w.toLowerCase(), arpaToIpa(parts.slice(1)));
}
const ipaOf = (term) => {
  const toks = term.toLowerCase().split(/\s+/);
  const got = toks.map((t) => cmu.get(t) ?? cmu.get(t.replace(/[^a-z']/g, "")));
  return got.every(Boolean) ? got.join(" ") : "";
};

// ── Từ loại: rút gọn kiểu từ điển ────────────────────────────────────────
const POS = {
  noun: "n", verb: "v", adjective: "adj", adverb: "adv", preposition: "prep",
  pronoun: "pron", determiner: "det", conjunction: "conj", interjection: "interj",
  number: "num", "modal verb": "modal", "auxiliary verb": "aux", "be-verb": "v",
  "do-verb": "v", "have-verb": "v", "infinitive-to": "", article: "det",
};
const posAbbr = (p) => (p in POS ? POS[p] : p.toLowerCase().split(/\s+/)[0]);

// ── Chủ đề CEFR-J → nhóm tiếng Việt ──────────────────────────────────────
const TOPIC = {
  "Travel and services vocab": "travel", Travel: "travel",
  "Food and drink": "food",
  "Work and Jobs": "work",
  Education: "education",
  "Health and body care": "health",
  "Things in the town, shops and shopping": "shopping", Shopping: "shopping",
  "House and home, environment": "home", "Objects and rooms": "home",
  "Free time, entertainment": "leisure", "Hobbies and pastimes": "leisure", "Leisure activities": "leisure",
  "Personal identification": "people", "Family life": "people", "Relations with other people": "people",
  "News, lifestyles and current affairs": "news", Media: "news",
};

// ── Gộp danh sách ────────────────────────────────────────────────────────
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const words = new Map(); // term → {term, level, pos:Set, topics:Set, order}
let order = 0;
function add(rows) {
  for (const r of rows) {
    const term = r.headword.split("/")[0].trim();
    const level = r.CEFR;
    if (!term || !LEVELS.includes(level)) continue;
    const key = term.toLowerCase();
    const cur = words.get(key) ?? { term, level, pos: new Set(), topics: new Set(), order: order++ };
    if (LEVELS.indexOf(level) < LEVELS.indexOf(cur.level)) cur.level = level;
    const p = posAbbr(r.pos ?? "");
    if (p) cur.pos.add(p);
    for (const k of ["CoreInventory 1", "CoreInventory 2", "Threshold"]) {
      const t = TOPIC[r[k]];
      if (t) cur.topics.add(t);
    }
    words.set(key, cur);
  }
}
add(parseCsv(read("cefrj.csv")));
add(parseCsv(read("octanove.csv")));

const rank = new Map();
for (const r of parseCsv(read("ngsl_stats.csv"))) rank.set(r.Lemma.toLowerCase(), Number(r["SFI Rank"]));

// Từ có thứ hạng NGSL đi trước theo tần suất; từ ngoài NGSL giữ thứ tự gốc.
const byFreq = (a, b) => {
  const ra = rank.get(a.term.toLowerCase()) ?? 1e9;
  const rb = rank.get(b.term.toLowerCase()) ?? 1e9;
  return ra - rb || a.order - b.order;
};

const line = (w) => [w.term, ipaOf(w.term), [...w.pos].join(","), [...w.topics].join(",")].join("|");

const levelBlocks = {};
for (const lv of LEVELS) {
  levelBlocks[lv] = [...words.values()].filter((w) => w.level === lv).sort(byFreq).map(line);
}

// NGSL: đúng thứ tự tần suất, cấp lấy từ CEFR-J nếu có.
const ngsl = [...rank.entries()]
  .sort((a, b) => a[1] - b[1])
  .map(([lemma]) => {
    const w = words.get(lemma) ?? { term: lemma, level: "", pos: new Set(), topics: new Set() };
    return [w.term, ipaOf(w.term), [...w.pos].join(","), w.level].join("|");
  });

const esc = (s) => s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
const block = (arr) => "`\n" + esc(arr.join("\n")) + "\n`";

const out = `// TỰ SINH bởi scripts/build-vocab-packs.mjs — đừng sửa tay, chạy lại script.
//
// Nguồn (dữ kiện về từ, không có nghĩa hay ví dụ):
//  - The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of
//    Foreign Studies. Retrieved from http://www.cefr-j.org/download.html — qua
//    Open Language Profiles (github.com/openlanguageprofiles/olp-en-cefrj).
//    Dùng được cả thương mại, bắt buộc trích nguồn như trên.
//  - Octanove Vocabulary Profile C1/C2 1.0, Octanove Labs — CC BY-SA 4.0.
//  - New General Service List 1.2 by Browne, C., Culligan, B., and Phillips, J. — CC BY-SA 4.0.
//  - CMU Pronouncing Dictionary — BSD; phiên âm giọng Mỹ, đổi ARPAbet → IPA.
//
// Mỗi dòng: từ|IPA|từ loại|chủ đề (khối cấp) hoặc từ|IPA|từ loại|cấp (khối NGSL).

export const LEVEL_WORDS: Record<string, string> = {
${LEVELS.map((lv) => `  ${lv}: ${block(levelBlocks[lv])},`).join("\n")}
};

export const NGSL_WORDS = ${block(ngsl)};
`;

// ── IPA cho DẠNG ĐÃ CHIA (plural, -ed, -ing, so sánh) của các từ trong danh sách ──
// Gõ câu cần phiên âm từng chữ như nó đứng trong câu ("summers", "stopped"), mà
// danh sách chỉ có dạng gốc. Lấy cách đọc của chính dạng đó trong CMUdict.
function baseForms(w) {
  const out = [];
  if (w.endsWith("ies")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("es")) out.push(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) out.push(w.slice(0, -1));
  if (w.endsWith("ied")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("ed")) out.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith("ing")) out.push(w.slice(0, -3), w.slice(0, -3) + "e");
  if (w.endsWith("iest")) out.push(w.slice(0, -4) + "y");
  if (w.endsWith("ier")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("er")) out.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith("est")) out.push(w.slice(0, -3), w.slice(0, -2));
  for (const f of [...out]) if (/([b-df-hj-np-tv-z])\1$/.test(f)) out.push(f.slice(0, -1));
  return out.filter((f) => f.length >= 2);
}
const inflected = [];
for (const [w, ipa] of cmu) {
  if (!/^[a-z']+$/.test(w) || words.has(w)) continue;
  const base = baseForms(w).find((b) => words.has(b));
  if (!base) continue;
  const b = words.get(base);
  // Từ loại của dạng chia: -ing/-ed thường là động từ (hoặc tính từ), -s giữ loại gốc.
  const pos = /(ed|ing)$/.test(w) && b.pos.has("v") ? "v" : [...b.pos].join(",");
  inflected.push(`${w}|${ipa}|${pos}`);
}
inflected.sort();
fs.writeFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src/lib/wordIpa.data.ts"),
  `// TỰ SINH bởi scripts/build-vocab-packs.mjs — đừng sửa tay.\n` +
    `// IPA giọng Mỹ (CMUdict, BSD) cho dạng đã chia của các từ trong danh sách CEFR-J/Octanove.\n` +
    `// Mỗi dòng: chữ|IPA|từ loại.\n\nexport const INFLECTED_WORDS = ${block(inflected)};\n`
);
console.log(`Dạng đã chia có IPA: ${inflected.length}`);

const target = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src/lib/vocabPacks/openLists.data.ts");
fs.writeFileSync(target, out);
const withIpa = [...words.values()].filter((w) => ipaOf(w.term)).length;
console.log(
  `Đã ghi ${target}\n` +
  LEVELS.map((lv) => `${lv}: ${levelBlocks[lv].length}`).join(" · ") +
  `\nNGSL: ${ngsl.length} · có IPA: ${withIpa}/${words.size}`
);
