/**
 * Bộ gõ pinyin dựng sẵn trong app (kiểu VocaPy) — gõ chữ Hán khi máy không cài bộ gõ
 * tiếng Trung. Từ điển dựng bằng `scripts/build-pinyin-ime.mjs` từ kho từ HSK/TOCFL,
 * nằm ở `public/ime/` và chỉ tải khi bộ gõ bật lần đầu.
 *
 * Ứng viên cho chuỗi đang gõ:
 *   1. khớp trọn chuỗi (vd "xuesheng" → 学生),
 *   2. các từ bắt đầu bằng chuỗi (gõ dở "xues" vẫn thấy 学生),
 *   3. không khớp trọn thì thử sửa lỗi mờ: zh↔z, ch↔c, sh↔s, l↔n, ing↔in, eng↔en, ang↔an (tối đa 2 lần),
 *   4. khớp phần đầu dài nhất (gõ liền "nihao" → chọn 你 trước, còn lại "hao").
 */

export type ImeDict = Record<string, string[]>;
export type ImeCode = "cmn" | "cmn-TW";
export interface Candidate { text: string; /** Số chữ cái của chuỗi gõ mà ứng viên này dùng hết. */ consumed: number }

export const PAGE = 5;
export const imeCodeOf = (code: string): ImeCode | null => (code === "cmn" || code === "cmn-TW" ? code : null);

const cache = new Map<ImeCode, Promise<ImeDict>>();
export function loadIme(code: ImeCode): Promise<ImeDict> {
  let p = cache.get(code);
  if (!p) {
    p = fetch(`/ime/pinyin-${code}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("ime"))));
    p.catch(() => cache.delete(code));
    cache.set(code, p);
  }
  return p;
}

/** Chuẩn hoá chuỗi gõ: chữ thường, v/ü → u, bỏ dấu nháy tách âm. */
export const normKey = (s: string) => s.toLowerCase().replace(/ü|u:|v/g, "u").replace(/[^a-z]/g, "");

const FUZZY: [string, string][] = [
  ["zh", "z"], ["ch", "c"], ["sh", "s"], ["l", "n"], ["ing", "in"], ["eng", "en"], ["ang", "an"],
];

function fuzzyVariants(key: string): string[] {
  const out = new Set<string>();
  let frontier = [key];
  for (let round = 0; round < 2; round++) {
    const next: string[] = [];
    for (const k of frontier) {
      for (const [a, b] of FUZZY) {
        for (const [from, to] of [[a, b], [b, a]]) {
          let i = k.indexOf(from);
          while (i >= 0) {
            const v = k.slice(0, i) + to + k.slice(i + from.length);
            if (v !== key && !out.has(v)) {
              out.add(v);
              next.push(v);
            }
            i = k.indexOf(from, i + 1);
          }
        }
      }
    }
    frontier = next;
  }
  return [...out];
}

/** Các khoá theo thứ tự chữ cái, để tìm nhanh khoá bắt đầu bằng một chuỗi. */
const sortedKeys = new WeakMap<ImeDict, string[]>();
function keysOf(dict: ImeDict) {
  let k = sortedKeys.get(dict);
  if (!k) sortedKeys.set(dict, (k = Object.keys(dict).sort()));
  return k;
}

function withPrefix(dict: ImeDict, prefix: string, limit: number): string[] {
  const keys = keysOf(dict);
  let lo = 0;
  let hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  const out: string[] = [];
  for (let i = lo; i < keys.length && keys[i].startsWith(prefix) && out.length < limit; i++) {
    if (keys[i] !== prefix) out.push(keys[i]);
  }
  return out.sort((a, b) => a.length - b.length);
}

export function candidates(dict: ImeDict, raw: string, max = 80): Candidate[] {
  const buf = normKey(raw);
  if (!buf) return [];
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (text: string, consumed: number) => {
    if (out.length >= max || seen.has(text)) return;
    seen.add(text);
    out.push({ text, consumed });
  };
  const full = raw.length;

  for (const c of dict[buf] ?? []) add(c, full);
  if (buf.length >= 2) {
    for (const k of withPrefix(dict, buf, 30)) for (const c of (dict[k] ?? []).slice(0, 2)) add(c, full);
  }
  // Không khớp trọn chuỗi → thử sửa lỗi mờ trước khi cắt phần đầu (gõ "zongguo" ra 中国, không ra 总).
  if (!out.length) {
    for (const v of fuzzyVariants(buf)) for (const c of dict[v] ?? []) add(c, full);
  }
  // Phần đầu dài nhất có trong từ điển (gõ liền nhiều âm tiết).
  for (let L = buf.length - 1; L >= 1; L--) {
    const hit = dict[buf.slice(0, L)];
    if (hit) {
      // `consumed` tính trên chuỗi gốc: đếm đủ L chữ cái (bỏ qua dấu nháy).
      let n = 0;
      let used = 0;
      while (used < raw.length && n < L) {
        if (/[a-zA-Züv:]/.test(raw[used])) n++;
        used++;
      }
      for (const c of hit) add(c, used);
      break;
    }
  }
  return out;
}

/** Dấu câu gõ khi bộ gõ bật → dấu câu tiếng Trung. */
export const FULL_WIDTH: Record<string, string> = { ",": "，", ".": "。", "?": "？", "!": "！", ";": "；", ":": "：" };
