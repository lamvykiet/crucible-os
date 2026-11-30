/**
 * Ghi nhanh bằng câu cho bảng lệnh ⌘K: "chi 50k cà phê", "thu 18tr lương",
 * "chi 1,2tr điện hôm qua". Thuần hàm, chạy ở trình duyệt, KHÔNG gọi AI — chỉ để
 * xem trước và tạo BẢN NHÁP (`DraftReceipt`), không bao giờ ghi `Transaction`.
 *
 * Luật như `sanitize()` của bot (AGENTS.md): nhóm phải là nhóm CÓ THẬT trong danh
 * mục của người dùng (không khớp thì để trống, người dùng chọn ở bước duyệt); thẻ /
 * tài khoản CHỈ gán khi câu GỌI TÊN nó — mặc định để trống.
 */

export const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();

const UNIT: Record<string, number> = { k: 1e3, nghin: 1e3, ngan: 1e3, tr: 1e6, trieu: 1e6, m: 1e6, ty: 1e9, ti: 1e9 };

interface Group {
  name: string;
  nameVi: string | null;
  children: { name: string; nameVi: string | null }[];
}
interface Account {
  id: string;
  name: string;
  kind: string;
}

/** Từ khoá (đã bỏ dấu) → từ gợi ý tìm trong TÊN nhóm / nhóm phụ (cả tên chuẩn lẫn nhãn Việt). */
const RULES: { re: RegExp; groups: string[]; subs?: string[] }[] = [
  { re: /\b(ca phe|cafe|coffee|tra sua)\b/, groups: ["food", "an uong"], subs: ["coffee", "ca phe"] },
  { re: /\b(an|com|pho|bun|nhau|bia|quan|bua|banh|kem|sang|trua|toi)\b/, groups: ["food", "an uong"] },
  { re: /\b(cho|sieu thi|bach hoa|bhx|rau|thit)\b/, groups: ["grocer", "di cho", "thuc pham"] },
  { re: /\b(xang|grab|be|taxi|gui xe|ve xe|xe bus)\b/, groups: ["transport", "di lai"] },
  { re: /\b(dien|nuoc|wifi|internet|4g|dien thoai)\b/, groups: ["bills", "utilit", "tien ich", "hoa don"] },
  { re: /\b(tro|thue nha|nha)\b/, groups: ["housing", "nha cua", "nha o"] },
  { re: /\b(shopee|lazada|mua|ao|giay)\b/, groups: ["shopping", "mua sam"] },
  { re: /\b(thuoc|kham|pharmacity|gym|benh)\b/, groups: ["health", "suc khoe"] },
  { re: /\b(phim|game|netflix|spotify)\b/, groups: ["entertain", "giai tri"] },
];
const INCOME_RULES: { re: RegExp; groups: string[] }[] = [
  { re: /\b(luong|thuong|salary|bonus|phu cap)\b/, groups: ["main income", "thu nhap chinh", "luong"] },
  { re: /\b(co tuc|lai|dau tu)\b/, groups: ["invest", "dau tu"] },
  { re: /\b(qua|li xi|mung)\b/, groups: ["gift", "qua"] },
];

function pick<T extends { name: string; nameVi: string | null }>(list: T[], wants: string[]): T | null {
  for (const w of wants) {
    const hit = list.find((g) => fold(g.name).includes(w) || fold(g.nameVi ?? "").includes(w));
    if (hit) return hit;
  }
  return null;
}

export interface QuickLog {
  kind: "Expense" | "Income";
  amount: number;
  /** Phần còn lại của câu (bỏ số tiền và cụm ngày) — thành Ghi chú. */
  memo: string;
  /** YYYY-MM-DD, giờ máy người dùng. */
  date: string;
  /** Nhãn ngày để hiện trong chip: hôm nay / hôm qua / 15/11. */
  dayLabel: { key: "today" | "yesterday" | "other"; text: string };
  categoryGroup: string | null;
  /** Nhãn hiển thị của nhóm (Việt nếu có). */
  categoryLabel: string | null;
  subGroup: string | null;
  accountId: string | null;
  accountName: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseQuickLog(
  raw: string,
  ctx: { expenseGroups: Group[]; incomeGroups: Group[]; accounts: Account[]; now?: Date; vi?: boolean },
): QuickLog | null {
  const tk = raw.trim().split(/\s+/);
  if (tk.length < 2) return null;
  const head = fold(tk[0]);
  if (head !== "chi" && head !== "thu") return null;
  const income = head === "thu";

  const m = fold(tk[1]).match(/^(\d+(?:[.,]\d+)*)(k|nghin|ngan|tr|trieu|m|ty|ti|d|dong)?$/);
  if (!m) return null;
  let used = 2;
  let unit = m[2];
  if (!unit && tk[2] && /^(k|nghin|ngan|tr|trieu|m|ty|ti)$/.test(fold(tk[2]))) {
    unit = fold(tk[2]);
    used = 3;
  }
  let v = /^\d{1,3}(\.\d{3})+$/.test(m[1]) ? Number(m[1].replace(/\./g, "")) : parseFloat(m[1].replace(",", "."));
  if (unit && UNIT[unit]) v *= UNIT[unit];
  else if (!unit && v < 1000) v *= 1e3; // "chi 50 cà phê" = 50 nghìn; số xem trước ngay bên dưới để người dùng kiểm
  const amount = Math.round(v);
  if (!(amount > 0)) return null;

  // Ngày: "hôm qua", "hôm kia", "dd/mm". Mặc định hôm nay.
  const now = ctx.now ?? new Date();
  let rest = tk.slice(used).join(" ");
  let day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let key: "today" | "yesterday" | "other" = "today";
  const strip = (re: RegExp) => {
    rest = rest.replace(re, " ").replace(/\s+/g, " ").trim();
  };
  const f = fold(rest);
  if (/\bhom qua\b/.test(f)) {
    day = new Date(day.getTime() - 86_400_000);
    key = "yesterday";
    strip(/h[ôo]m\s+qua/i);
  } else if (/\bhom kia\b/.test(f)) {
    day = new Date(day.getTime() - 2 * 86_400_000);
    key = "other";
    strip(/h[ôo]m\s+kia/i);
  } else if (/\bhom nay\b/.test(f)) {
    strip(/h[ôo]m\s+nay/i);
  } else {
    const dm = rest.match(/\b(\d{1,2})[/-](\d{1,2})\b/);
    if (dm) {
      const dd = Number(dm[1]);
      const mm = Number(dm[2]);
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        let d = new Date(now.getFullYear(), mm - 1, dd);
        if (d.getTime() > now.getTime() + 86_400_000) d = new Date(now.getFullYear() - 1, mm - 1, dd);
        day = d;
        key = "other";
        strip(/\b\d{1,2}[/-]\d{1,2}\b/);
      }
    }
  }
  const memo = rest;
  const nm = fold(memo);

  // Nhóm: chỉ khi khớp một nhóm CÓ THẬT trong danh mục.
  const groups = income ? ctx.incomeGroups : ctx.expenseGroups;
  let group: Group | null = null;
  let subName: string | null = null;
  if (income) {
    const r = INCOME_RULES.find((x) => x.re.test(nm));
    if (r) group = pick(groups, r.groups);
  } else {
    for (const r of RULES) {
      if (!r.re.test(nm)) continue;
      const g = pick(groups, r.groups);
      if (!g) continue;
      group = g;
      if (r.subs) subName = pick(g.children, r.subs)?.name ?? null;
      break;
    }
  }

  // Tài khoản: CHỈ khi câu gọi tên nó (tên đủ dài, đúng ranh giới từ). "tiền mặt" chỉ
  // khi có đúng một tài khoản tiền mặt.
  let account: Account | null = null;
  const named = ctx.accounts.filter((a) => {
    const n = fold(a.name).trim();
    return n.length >= 3 && new RegExp(`(^|\\s)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(nm);
  });
  if (named.length === 1) account = named[0];
  else if (named.length === 0 && /\btien mat\b/.test(nm)) {
    const cash = ctx.accounts.filter((a) => a.kind === "cash");
    if (cash.length === 1) account = cash[0];
  }

  const vi = ctx.vi ?? true;
  const dayText =
    key === "today" ? (vi ? "hôm nay" : "today") : key === "yesterday" ? (vi ? "hôm qua" : "yesterday") : `${pad(day.getDate())}/${pad(day.getMonth() + 1)}`;
  return {
    kind: income ? "Income" : "Expense",
    amount,
    memo,
    date: iso(day),
    dayLabel: { key, text: dayText },
    categoryGroup: group?.name ?? null,
    categoryLabel: group ? (vi ? group.nameVi || group.name : group.name) : null,
    subGroup: subName,
    accountId: account?.id ?? null,
    accountName: account?.name ?? null,
  };
}
