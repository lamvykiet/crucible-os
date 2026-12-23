export type Source = "cards" | "debts";
export type Row = {
  id: string; card: boolean; name: string; date: string; days: number;
  amount: number; period: number; extra: number;
};
export type Result = {
  state: "loading" | "complete" | "partial" | "error" | "forbidden";
  rows: Row[];
  missingDay?: boolean;
};
export type Sources = Record<Source, Result>;
export const DAY = 86400000;
const text = (s: unknown): s is string => typeof s === "string" && !!s.trim();
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

export function validDay(s: unknown): s is string {
  return text(s) && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s))
    && new Date(s).toISOString().slice(0, 10) === s;
}

function nextCardDate(day: string, due: number) {
  const [year, month] = day.split("-").map(Number);
  const inMonth = (m: number) => {
    const last = new Date(Date.UTC(year, m, 0));
    last.setUTCDate(Math.min(due, last.getUTCDate()));
    return last.toISOString().slice(0, 10);
  };
  const current = inMonth(month);
  return current < day ? inMonth(month + 1) : current;
}

function truncated(meta: Record<string, unknown>, count: number): boolean {
  return meta.complete === false || !!meta.hasMore || !!meta.nextPageToken || !!meta.nextCursor
    || !!meta.nextPage || meta.truncated === true || (finite(meta.total) && meta.total > count)
    || (record(meta.pagination) && truncated(meta.pagination, count));
}

export function parseDue(source: Source, day: string, payload: unknown): Result {
  if (!record(payload) || payload.success !== true || !record(payload.data)) throw Error("Invalid response");
  const data = payload.data;
  const card = source === "cards";
  const items = card ? data.accounts : data.items;
  if (!Array.isArray(items) || (!card && data.day !== day)) throw Error("Invalid source");
  let partial = (!card && data.complete !== true) || truncated(data, items.length) || truncated(payload, items.length);
  let missingDay = false;
  const byId = new Map<string, Row>();
  for (const item of items) {
    if (!record(item)) { partial = true; continue; }
    let date: string;
    let period = 0;
    if (card) {
      if (!text(item.kind)) { partial = true; continue; }
      if (item.kind !== "credit_card" || item.status === "closed") continue;
      if (item.status !== "active" || !finite(item.balance)) { partial = true; continue; }
      if (item.balance <= 0) continue;
      const due = item.dueDay;
      if (!finite(due) || !Number.isInteger(due) || due < 1 || due > 31) {
        missingDay = partial = true;
        continue;
      }
      date = nextCardDate(day, due);
    } else {
      if (item.status === "paid") continue;
      if (item.status !== "projected" || !validDay(item.dueDate) ||
          !finite(item.period) || !Number.isInteger(item.period) || item.period < 1) {
        partial = true;
        continue;
      }
      date = item.dueDate;
      period = item.period;
    }
    const id = card ? item.id : item.debtId;
    const amount = card ? item.balance : item.payment;
    if (!text(id) || !text(item.name) || !finite(amount)) { partial = true; continue; }
    const days = (Date.parse(date) - Date.parse(day)) / DAY;
    if (days < (card ? 0 : -30) || days > 30) continue;
    const prev = byId.get(id);
    if (prev && card) { partial = true; continue; }
    if (prev && (prev.days < days || (prev.days === days && prev.period <= period))) {
      prev.extra++;
      continue;
    }
    byId.set(id, { id, card, name: item.name, date, days, amount, period, extra: prev ? prev.extra + 1 : 0 });
  }
  return { state: partial ? "partial" : "complete", rows: [...byId.values()], missingDay };
}

export function summarize({debts, cards}: Sources) {
  const all = [...debts.rows, ...cards.rows].sort((a,b) =>
    a.days - b.days || Number(a.card) - Number(b.card) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    visible: all.slice(0, 4),
    more: Math.max(0, all.length - 4),
    empty: !all.length && debts.state === "complete" && cards.state === "complete",
  };
}
