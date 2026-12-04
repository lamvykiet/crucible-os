// Dựng từ điển bộ gõ pinyin (gõ chữ Hán không cần bộ gõ của hệ điều hành) từ kho từ
// đã có trong src/lib/cjk/data — không cần nguồn ngoài.
//
//   node scripts/build-pinyin-ime.mjs
//
// Ra public/ime/pinyin-cmn.json (giản thể) và public/ime/pinyin-cmn-TW.json (phồn thể):
// { "<pinyin không dấu, viết liền>": ["ứng viên", …] }, ứng viên xếp theo độ thông dụng.
// Độ thông dụng = thứ tự từ trong kho (kho xếp theo cấp HSK/TOCFL, cấp thấp = hay gặp).
// Chữ đơn lấy thêm từ các từ ghép có số âm tiết bằng số chữ (们 trong 我们), xếp theo
// từ thông dụng nhất chứa nó.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const plain = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ü|u:|v/g, "u").replace(/[^a-z\s]/g, " ");
const HAN = /^[㐀-鿿]+$/;

for (const code of ["cmn", "cmn-TW"]) {
  const data = JSON.parse(fs.readFileSync(path.join(root, "src/lib/cjk/data", `${code}.json`), "utf8"));
  /** key → Map<candidate, rank> */
  const dict = new Map();
  const put = (key, cand, rank) => {
    if (!key || !cand) return;
    let m = dict.get(key);
    if (!m) dict.set(key, (m = new Map()));
    if (!m.has(cand) || m.get(cand) > rank) m.set(cand, rank);
  };
  data.words.forEach((w, i) => {
    const word = String(w.w ?? "").trim();
    const pin = String(code === "cmn" ? (w.r ?? w.p ?? "") : (w.p ?? w.r ?? "")).split(/[;,／/]/)[0];
    if (!HAN.test(word) || !pin) return;
    const syl = plain(pin).split(/\s+/).filter(Boolean);
    const key = syl.join("");
    put(key, word, i);
    const chars = Array.from(word);
    if (chars.length > 1 && syl.length === chars.length) {
      // Chữ đơn rút từ từ ghép xếp sau từ đơn cùng âm có thật trong kho.
      chars.forEach((c, k) => put(syl[k], c, i + 20000));
    }
  });
  const out = {};
  for (const [key, m] of [...dict.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    out[key] = [...m.entries()].sort((a, b) => a[1] - b[1]).map(([c]) => c).slice(0, 80);
  }
  const dir = path.join(root, "public/ime");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `pinyin-${code}.json`);
  fs.writeFileSync(file, JSON.stringify(out));
  const singles = Object.values(out).flat().filter((c) => c.length === 1).length;
  console.log(code, "keys", Object.keys(out).length, "single-char candidates", singles, (fs.statSync(file).size / 1024).toFixed(0) + " KB");
}
