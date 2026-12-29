// "Cần xem": những việc trong Tài chính đang chờ một hành động, xếp theo độ gấp.
//
// Mỗi mục phải trả lời đủ ba câu: đang thế nào, vì sao đáng nhìn, bấm vào đâu để
// xử lý. Thứ chỉ để biết (tỷ lệ tiết kiệm, tổng nợ) không thuộc danh sách này.
//
// Hàm thuần: không gọi mạng, không đọc ngôn ngữ — `t` và `money` truyền vào.
// Test: scripts/test-attention.mjs.

export type AttentionGo =
  | { tab: "debts" | "accounts" | "budget" | "history" }
  | { open: "review" | "incomplete" }
  | { addOn: string };

export interface AttentionItem {
  key: string;
  tone: "bad" | "warn" | "note";
  title: string;
  detail: string;
  action: string;
  go: AttentionGo;
}

export interface AttentionInput {
  /** Xem tháng cũ thì hạn trả, hoá đơn chờ và ngày trống của hôm nay không liên quan. */
  isCurrentMonth: boolean;
  month: string;
  due: { id: string; card: boolean; name: string; date: string; days: number; amount: number }[];
  /** Nhóm có ngân sách đang vượt. */
  over: { name: string; spent: number; budget: number }[];
  /** Nhóm chưa vượt nhưng sắp hết ngân sách (`budgetMood` = near). */
  near?: { name: string; spent: number; budget: number }[];
  /** Số ngày còn lại của tháng, không tính hôm nay. */
  daysLeft?: number;
  /** Trả nợ / thu nhập của tháng, %. */
  debtRatio: number | null;
  drafts: number;
  blankDays: number[];
  missingSubGroup: number;
  /** Có thẻ đang nợ mà chưa đặt ngày đến hạn, nên không nhắc được. */
  cardWithoutDay?: boolean;
}

type T = (en: string, vi: string) => string;

/** Hạn trả trong bấy nhiêu ngày mới là "cần xem"; xa hơn thì chỉ là lịch. */
export const DUE_SOON = 7;

export function buildAttention(d: AttentionInput, t: T, money: (n: number) => string): AttentionItem[] {
  const out: AttentionItem[] = [];
  const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  if (d.isCurrentMonth) {
    for (const r of [...d.due].filter((x) => x.days <= DUE_SOON).sort((a, b) => a.days - b.days)) {
      const n = Math.abs(r.days);
      const when =
        r.days < 0
          ? t(`${n} day${n > 1 ? "s" : ""} past the planned date`, `đã qua ngày dự kiến ${n} ngày`)
          : r.days === 0
            ? t("due today", "đến hạn hôm nay")
            : t(`due in ${n} day${n > 1 ? "s" : ""}`, `còn ${n} ngày`);
      out.push({
        key: `due:${r.card ? "c" : "d"}:${r.id}`,
        tone: r.days <= 0 ? "bad" : "warn",
        title: `${r.name}: ${when}`,
        detail: `${dm(r.date)} · ${r.card ? t("card balance", "dư nợ thẻ") : t("estimated payment", "kỳ trả tạm tính")} ${money(r.amount)}`,
        action: t("Open", "Mở"),
        go: { tab: r.card ? "accounts" : "debts" },
      });
    }
  }

  const over = [...d.over]
    .filter((b) => b.budget > 0 && b.spent > b.budget)
    .sort((a, b) => b.spent - b.budget - (a.spent - a.budget));
  if (over.length > 0) {
    const top = over[0];
    const rest = over.length - 1;
    out.push({
      key: "over",
      tone: "bad",
      title: t(`${top.name} is ${money(top.spent - top.budget)} over budget`, `${top.name} vượt ngân sách ${money(top.spent - top.budget)}`),
      detail:
        t(`Spent ${money(top.spent)} of ${money(top.budget)}`, `Đã chi ${money(top.spent)} trên ${money(top.budget)}`) +
        (rest > 0 ? t(` · ${rest} more group${rest > 1 ? "s" : ""} over`, ` · ${rest} nhóm khác cũng vượt`) : ""),
      action: t("Budget", "Ngân sách"),
      go: { tab: "budget" },
    });
  }

  const near = d.isCurrentMonth ? [...(d.near ?? [])].sort((a, b) => a.budget - a.spent - (b.budget - b.spent)) : [];
  if (near.length > 0) {
    const top = near[0], rest = near.length - 1, days = d.daysLeft ?? 0;
    out.push({
      key: "near",
      tone: "warn",
      title: t(`${top.name} is close to its budget, ${money(top.budget - top.spent)} left`, `${top.name} sắp hết ngân sách, còn ${money(top.budget - top.spent)}`),
      detail:
        t(`Spent ${money(top.spent)} of ${money(top.budget)}, ${days} day${days === 1 ? "" : "s"} to go.`, `Đã chi ${money(top.spent)} trên ${money(top.budget)}, tháng còn ${days} ngày.`) +
        (rest > 0 ? t(` ${rest} more group${rest > 1 ? "s" : ""} close too.`, ` ${rest} nhóm khác cũng sắp hết.`) : ""),
      action: t("Budget", "Ngân sách"),
      go: { tab: "budget" },
    });
  }

  if (d.debtRatio !== null && d.debtRatio > 100) {
    out.push({
      key: "ratio",
      tone: "bad",
      title: t("Debt payments exceed income", "Tiền trả nợ vượt thu nhập"),
      detail: t(`${d.debtRatio}% of this month's income`, `${d.debtRatio}% thu nhập của tháng`),
      action: t("Debts", "Khoản nợ"),
      go: { tab: "debts" },
    });
  }

  if (d.isCurrentMonth && d.drafts > 0) {
    out.push({
      key: "drafts",
      tone: "warn",
      title: t(`${d.drafts} receipt${d.drafts > 1 ? "s" : ""} waiting for review`, `${d.drafts} hoá đơn chờ duyệt`),
      detail: t("Not in the ledger yet, so not in any total here", "Chưa vào sổ, nên chưa nằm trong tổng nào ở đây"),
      action: t("Review", "Duyệt"),
      go: { open: "review" },
    });
  }

  if (d.isCurrentMonth && d.cardWithoutDay) {
    out.push({
      key: "cardday",
      tone: "note",
      title: t("A card with a balance has no due day", "Có thẻ đang nợ chưa đặt ngày đến hạn"),
      detail: t("Until it is set, its due date cannot be shown here", "Chưa đặt thì hạn của thẻ đó không hiện được ở đây"),
      action: t("Accounts", "Tài khoản"),
      go: { tab: "accounts" },
    });
  }

  if (d.isCurrentMonth && d.blankDays.length > 0) {
    const n = d.blankDays.length;
    const last = d.blankDays[n - 1];
    const shown = d.blankDays.slice(-6).join(", ");
    out.push({
      key: "blank",
      tone: "note",
      title: t(`${n} day${n > 1 ? "s" : ""} with nothing recorded`, `${n} ngày chưa ghi khoản nào`),
      detail: t(`Day ${n > 6 ? "… " : ""}${shown}. Skip this if you spent nothing.`, `Ngày ${n > 6 ? "… " : ""}${shown}. Nếu hôm đó không chi thì bỏ qua.`),
      action: t("Add", "Ghi thêm"),
      go: { addOn: `${d.month}-${String(last).padStart(2, "0")}` },
    });
  }

  if (d.isCurrentMonth && d.missingSubGroup > 0) {
    out.push({
      key: "sub",
      tone: "note",
      title: t(`${d.missingSubGroup} entries without a sub-category`, `${d.missingSubGroup} khoản thiếu danh mục con`),
      detail: t("Across the whole ledger", "Tính trên toàn bộ sổ"),
      action: t("Fill in", "Bổ sung"),
      go: { open: "incomplete" },
    });
  }

  return out;
}
