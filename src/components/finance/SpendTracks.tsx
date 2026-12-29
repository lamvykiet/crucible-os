"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Coffee, LayoutGrid } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { shiftMonth } from "@/lib/budgets";
import { comparable, defaultMonth, HOUSING_KINDS, lastStep, mainCause, missingIn, type BillSource, type HousingKind } from "@/lib/housing";
import { dayOf, daysIn, dimKey, monthOf, sumOf, type LedgerRow } from "@/lib/explore";
import { alike, bigBuys, budgetGroups, suggestBudget, byTrack, causeOf, FOOD, FOOD_GROUPS, HOUSING, OTHER, rankScopes, scopeOf, spending, topPlaces, topTracks, usualBefore, type TrackPeriod } from "@/lib/tracks";
import { subIcon } from "@/lib/groupViz";
import LoadFailed from "./LoadFailed";
import { PlanBar, sumPlans, useYearBudgets, worstMood } from "./explore/GroupBudget";
import { lookStyle, OTHER_LOOK, Tile, type Look, type LookOf } from "./explore/look";
import NumberTable from "./explore/NumberTable";
import OpenColumns, { type Column } from "./explore/OpenColumns";
import { tipOf } from "./explore/tip";
import { housingLook, sourceOf, useHousing, type BillDraft } from "./explore/useHousing";
import { shortName, type Words } from "./explore/words";

const ALL = "all";
const SLOTS = [1, 2, 3, 4, 6];
const yearOf = (m: string) => m.slice(0, 4);
const monthsOf = (y: string) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);

/**
 * Theo dõi từng nhóm chi (duyệt 29/12/2026, "Thiết kế 3"): một khung cho mọi nhóm.
 * Tất cả → bấm một nhóm → bấm một khoản. Nhà ở đọc từ các dòng của phiếu và biết
 * phiếu nào còn thiếu; nhóm khác đọc thẳng từ sổ, theo nhóm phụ.
 */
export default function SpendTracks({ rows, month, today, words: w, look, refreshKey, onRetry, onAdd }: {
  rows: LedgerRow[]; month: string; today: string; words: Words; look: LookOf; refreshKey: number; onRetry: () => void; onAdd: (draft: BillDraft) => void;
}) {
  const { t, money, full, monthYear, times } = w;
  const [scope, setScope] = useState(ALL);
  const [focus, setFocus] = useState<string | null>(null);
  const [wantYears, setYearly] = useState(false);
  const [withBig, setWithBig] = useState(false);
  // Bấm một cột chỉ có hiệu lực với tháng đang xem của tab; đổi tháng thì chọn lại từ đầu.
  // Sang nhóm khác thì giữ tháng đó, trừ khi nhóm mới không có khoản nào.
  const [picked, setPicked] = useState<{ month: string; scope: string; key: string } | null>(null);
  const housing = useHousing(refreshKey);

  const spend = useMemo(() => spending(rows), [rows]);
  const scopes = useMemo(() => rankScopes(spend), [spend]);
  const big = useMemo(() => bigBuys(spend), [spend]);
  const isAll = scope === ALL, isHome = scope === HOUSING;
  const inScope = useMemo(() => (isAll ? spend : spend.filter((r) => scopeOf(r) === scope)), [spend, scope, isAll]);
  const bigRows = useMemo(() => inScope.filter((r) => big.has(r.id)), [inScope, big]);
  const used = useMemo(() => (withBig ? inScope : inScope.filter((r) => !big.has(r.id))), [inScope, big, withBig]);
  const book = useMemo(() => {
    const raw = (r: LedgerRow) => (isAll ? scopeOf(r) : r.sub);
    // Thứ hạng màu tính trên cả khoản lớn: bật tắt khoản lớn thì không khoản nào đổi màu.
    const { keep, rest } = topTracks(inScope, raw, inScope.length && new Set(inScope.map(raw)).size > 6 ? 5 : 6);
    const named = keep.slice(0, 5), key = (r: LedgerRow) => (named.includes(raw(r)) ? raw(r) : OTHER);
    return { named, folded: [...keep.slice(5), ...rest], months: byTrack(used, key), years: byTrack(used, key, 4), key };
  }, [inScope, used, isAll]);

  // --- Kỳ đang xem ---
  const home = isHome && housing && housing !== "err" ? housing : null;
  const months = home ? home.months : book.months, years = home ? home.years : book.years;
  const now = monthOf(today), end = month > now ? now : month;
  const start = [...months.keys()].sort()[0] ?? now;
  const latest = (upTo: string) => (home ? defaultMonth(upTo, home.raw, home.first) : [...months.keys()].filter((m) => m <= upTo && months.get(m)!.count > 0).sort().pop()) ?? upTo;
  const key = picked?.month === month && (picked.scope === scope || months.get(picked.key)?.count) ? picked.key : latest(end);
  // Năm đang xem, cộng tháng này và tháng trước để đặt và gợi ý ngân sách.
  const plan = useYearBudgets([yearOf(key), yearOf(now), yearOf(shiftMonth(now, -1))], refreshKey);

  if (!spend.length) return null;

  // --- Tên và màu ---
  const scopeName = (k: string) => (k === ALL ? t("All", "Tất cả") : k === FOOD ? t("Food", "Ăn uống") : k === HOUSING ? t("Housing", "Nhà ở") : shortName(w.keyName("out", "group", k)));
  const kindName: Record<HousingKind, string> = {
    management: t("Management", "Phí quản lý"), car: t("Car parking", "Gửi ô tô"), moto: t("Motorbike", "Gửi xe máy"),
    water: t("Water", "Nước"), electricity: t("Electricity", "Điện"), other: t("Other", "Khác"),
  };
  const nameOf = (k: string) => (isHome ? kindName[k as HousingKind] : k === OTHER ? t("Other", "Khác") : isAll ? scopeName(k) : shortName(w.keyName("out", "sub", k)));
  const looks = new Map<string, Look>();
  if (!isHome) {
    const free = [...SLOTS];
    const own = (k: string) => look("group", k === FOOD ? FOOD_GROUPS[0] : k);
    // Ở "Tất cả", nhóm giữ màu nó có trong cả tab; màu nào trùng thì lấy màu còn trống.
    if (isAll) for (const k of book.named) { const i = free.indexOf(own(k).slot); if (i >= 0) { looks.set(k, { ...own(k), icon: k === FOOD ? Coffee : own(k).icon }); free.splice(i, 1); } }
    for (const k of book.named) if (!looks.has(k)) {
      const name = nameOf(k), icon = isAll ? own(k).icon : k ? subIcon(k) : LayoutGrid;
      looks.set(k, { slot: free.shift() ?? 5, shade: 100, icon, letter: icon ? "" : name.charAt(0).toUpperCase() });
    }
    looks.set(OTHER, OTHER_LOOK);
  }
  const lookOf = (k: string) => (isHome ? housingLook(k) : looks.get(k) ?? OTHER_LOOK);

  const enter = (k: string) => { setScope(k); setFocus(null); };
  const pills = [ALL, ...scopes.slice(0, 3)], others = scopes.slice(3);
  const picker = (
    <div className="fs-scopes" role="group" aria-label={t("Spending group", "Nhóm chi")}>
      {pills.map((k) => <button key={k} type="button" aria-pressed={scope === k} onClick={() => enter(k)}>{scopeName(k)}</button>)}
      {others.length > 0 && (
        <label className={others.includes(scope) ? "on" : ""}>
          <select value={others.includes(scope) ? scope : ""} onChange={(e) => e.target.value && enter(e.target.value)} aria-label={t("Another group", "Nhóm khác")}>
            <option value="" disabled>{t("Another group", "Nhóm khác")}</option>
            {others.map((k) => <option key={k} value={k}>{scopeName(k)}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>
      )}
    </div>
  );
  if (isHome && !home) return (
    <GlassCard>{picker}{housing === "err" ? <LoadFailed what={t("housing costs", "chi phí nhà ở")} onRetry={onRetry} /> : <p className="fs-empty">{t("Loading...", "Đang tải...")}</p>}</GlassCard>
  );

  const go = (k: string) => setPicked({ month, scope, key: k });
  const year = yearOf(key), last = String(Number(year) - 1), firstYear = yearOf(start), thisYear = yearOf(now);
  const goYear = (y: string) => go(latest(y === thisYear ? now : `${y}-12`).startsWith(y) ? latest(y === thisYear ? now : `${y}-12`) : `${y}-${y === thisYear ? now.slice(5) : "12"}`);
  const yearKeys = Array.from({ length: Math.min(8, Number(thisYear) - Number(firstYear) + 1) }, (_, i) => String(Number(thisYear) - i)).reverse();
  // Nhóm mới có một năm thì không có gì để so.
  const yearly = wantYears && yearKeys.length > 1;
  const at = yearly ? years : months, cur = yearly ? year : key;
  const beforeKey = (k: string) => (yearly ? String(Number(k) - 1) : shiftMonth(k, -12));

  // Năm trước ghi thưa thì không vẽ, không so: chênh lệch khi đó là do ghi sổ.
  const paired = home ? true : alike(years.get(year)?.count ?? 0, years.get(last)?.count ?? 0);
  const order = home ? HOUSING_KINDS.filter((k) => [...months.values()].some((p) => p.amount[k])) : [...book.named, OTHER].filter((k) => [...months.values()].some((p) => p.amount[k]));
  const only = focus && order.includes(focus as never) ? focus : null;
  const tracks: string[] = only ? [only] : order;
  const value = (p: TrackPeriod | undefined) => tracks.reduce((s, k) => s + Math.max(0, p?.amount[k] ?? 0), 0);

  // --- Ngân sách ---
  const pace = dayOf(today) < daysIn(now) ? dayOf(today) / daysIn(now) : null, paceAt = key === now ? pace : null;
  const plansOf = (s: string, m: string) => (plan ? budgetGroups(s).map((g) => plan(m, g)) : []);
  const planned = isAll || only ? [] : budgetGroups(scope);
  const groupName = (g: string) => shortName(w.keyName("out", "group", g));
  const usualOf = (g: string) => (home
    // Tháng thiếu phiếu làm mức thường thấp giả.
    ? suggestBudget(new Map([...months].filter(([, x]) => x.count >= 2)), now)
    : suggestBudget(byTrack(inScope.filter((r) => !big.has(r.id) && dimKey("group", r) === g), () => ""), now));
  const limitOf = (m: string) => { const x = sumPlans(plansOf(scope, m)); return x.whole ? x.budget : undefined; };

  // --- Phiếu nhà ở còn thiếu ---
  const billName: Record<BillSource, string> = { building: t("building bill", "phiếu chung cư"), electricity: t("electricity bill", "hoá đơn điện") };
  const lacking = (m: string) => (home ? missingIn(m, home.raw, home.first, today) : []);
  const add = (s: BillSource, m: string) => { const d = home?.draft(s, m, t("Electricity", "Tiền điện")); if (d) onAdd(d); };

  const unit: Record<string, string> = { management: "m²", water: "m³", electricity: "kWh" };
  const extraOf = (p: TrackPeriod, k: string) => (home
    ? !yearly && p.qty[k] !== undefined ? `${p.qty[k].toLocaleString(w.vi ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })} ${unit[k] ?? ""}` : undefined
    : p.counts[k] ? times(p.counts[k]) : undefined);
  const moveText = (now: number, was: number | undefined) => (was === undefined ? "" : !was ? t("New", "Mới có") : Math.abs(now - was) < 1000 ? t("Same", "Không đổi") : `${now > was ? "↑" : "↓"} ${money(Math.abs(now - was))}`);
  const since = (k: string) => [...months.values()].filter((p) => p.amount[k]).map((p) => p.key).sort()[0];
  /** Cùng khoản một năm trước; `undefined` = không so được. */
  const wasOf = (k: string, c: string) => {
    const b = at.get(beforeKey(c));
    if (!b || !home) return undefined;
    // Khoản mới có giữa năm trước: trung bình cả năm đó không phải mức giá của nó.
    if (yearly && since(k) > `${beforeKey(c)}-01`) return 0;
    return b.amount[k] ?? 0;
  };

  const cols = yearly ? yearKeys : monthsOf(year);
  const data: Column[] = cols.map((c) => {
    const p = at.get(c), v = value(p), m = Number(c.slice(5)), b = at.get(beforeKey(c));
    const head = yearly ? (home ? t(`${c}, a typical month`, `${c}, một tháng trung bình`) : c) : monthYear(c);
    return {
      key: c, off: !yearly && c > now,
      label: yearly ? c : w.monthShort(c), labelOn: yearly ? c : w.vi ? `Tháng ${m}` : monthYear(c), labelPhone: yearly ? (N(cols) > 5 ? `'${c.slice(2)}` : c) : String(m),
      parts: p ? tracks.map((k) => ({
        key: k, name: nameOf(k), look: lookOf(k), value: p.amount[k] ?? 0, extra: extraOf(p, k), move: moveText(p.amount[k] ?? 0, wasOf(k, c)),
        onOpen: () => (isAll && k !== OTHER ? enter(k) : setFocus(only === k ? null : k)),
      })) : [],
      holes: yearly || !home ? [] : lacking(c).map((s) => ({
        key: s, value: home.lastCost(s, c, only), label: t(`Add ${billName[s]}`, `Ghi ${billName[s]}`), short: t("Add", "Ghi"), note: monthYear(c),
        aria: t(`Add the ${billName[s]} of ${monthYear(c)}`, `Ghi ${billName[s]} tháng ${monthYear(c)}`), onAdd: () => add(s, c),
      })).filter((o) => o.value > 0),
      mark: yearly ? undefined : only ? (paired ? b?.amount[only] : undefined) : planned.length ? limitOf(c) : undefined,
      tip: tipOf(head, v > 0 ? full(v) : t("Nothing recorded", "Chưa ghi khoản nào"), ...(!yearly && planned.length && limitOf(c) ? [t(`Budget: ${money(limitOf(c)!)}`, `Ngân sách: ${money(limitOf(c)!)}`)] : []), ...(p && !only ? tracks.filter((k) => (p.amount[k] ?? 0) > 0).map((k) => `${nameOf(k)}: ${money(p.amount[k])}`) : [])),
      aria: `${head}: ${v > 0 ? full(v) : t("nothing recorded", "chưa ghi")}`,
    };
  });

  // --- Câu kết luận ---
  const p = at.get(cur), v = value(p), what = only ? nameOf(only) : isAll ? t("Spending", "Chi tiêu") : scopeName(scope);
  const yr = years.get(year), yrWas = years.get(last);
  const less = (d: number, than: string) => (d > 0 ? t(`${money(d)} more than ${than}`, `hơn ${than} ${money(d)}`) : t(`${money(-d)} less than ${than}`, `ít hơn ${than} ${money(-d)}`));
  const title = (() => {
    if (!yearly && !only) return v > 0 ? t(`${what} cost ${money(v)} in ${monthYear(key)}`, `${what} tháng ${monthYear(key)} hết ${money(v)}`) : t(`${what}: nothing recorded for ${monthYear(key)}`, `${what} tháng ${monthYear(key)} chưa ghi khoản nào`);
    const a = value(yr), b = value(yrWas);
    if (!a) return t(`${what}: nothing recorded in ${year}`, `${what} năm ${year} chưa ghi khoản nào`);
    if (!home || only === "other") return t(`${what} cost ${money(home ? monthsOf(year).reduce((s, m) => s + (months.get(m)?.amount.other ?? 0), 0) : a)} in ${year}`, `${what} năm ${year} hết ${money(home ? monthsOf(year).reduce((s, m) => s + (months.get(m)?.amount.other ?? 0), 0) : a)}`);
    const said = t(`${what} averages ${money(a)} a month in ${year}`, `${what} năm ${year} trung bình ${money(a)} mỗi tháng`);
    const bills = (y: string) => home.yearly.find((x) => x.key === y);
    // Một hai hoá đơn không nói thay được cả năm.
    const enough = [year, last].every((y) => { const x = bills(y); return !!x && x.has.every((s) => x.bills[s] >= 3); }) && comparable(bills(year), bills(last)) && (!only || since(only) <= `${last}-01`);
    return !enough || !b ? said : Math.abs(a - b) < Math.max(1000, b * 0.02) ? t(`${said}, about the same as ${last}`, `${said}, ngang năm ${last}`) : `${said}, ${less(a - b, w.vi ? `năm ${last}` : last)}`;
  })();
  const say = (() => {
    if (home && only) {
      const step = !yearly && ["management", "car", "moto"].includes(only) ? lastStep(only as HousingKind, home.raw, key) : null;
      if (step) return t(`${money(step.to)} since ${monthYear(step.month)}, ${money(step.from)} before.`, `Từ ${monthYear(step.month)} là ${money(step.to)}, trước đó ${money(step.from)}.`);
    }
    if (yearly) return home ? t("Each column is an average month of that year.", "Mỗi cột là một tháng trung bình của năm đó.") : t("Each column is a year's total.", "Mỗi cột là tổng của cả năm.");
    if (only && !home) return p && v > 0 ? t(`${money(v)} in ${monthYear(key)}, ${times(p.counts[only] ?? 0)}.`, `Tháng ${monthYear(key)}: ${money(v)}, ${times(p.counts[only] ?? 0)}.`) : t(`Nothing in ${monthYear(key)}.`, `Tháng ${monthYear(key)} không có khoản nào.`);
    if (home) {
      const a = home.raw.get(key), b = home.raw.get(beforeKey(key)), gone = lacking(key), than = monthYear(beforeKey(key));
      if (only) return v > 0 ? t(`${money(v)} in ${monthYear(key)}.`, `Tháng ${monthYear(key)}: ${money(v)}.`) : "";
      const blank = HOUSING_KINDS.filter((k) => a?.amount[k] === 0).map((k) => kindName[k]);
      const unfilled = blank.length ? ` ${t(`${blank.join(", ")}: amount not filled in.`, `${blank.join(", ")}: chưa điền số tiền.`)}` : "";
      if (!a) return gone.length ? t("Press a dashed box to add this month's bill.", "Bấm khung nét đứt để ghi phiếu của tháng này.") : "";
      if (gone.length) return t(`Not complete: no ${gone.map((s) => billName[s]).join(", ")} yet.`, `Chưa đủ: còn thiếu ${gone.map((s) => billName[s]).join(", ")}.`) + unfilled;
      if (!comparable(a, b)) return t(`${than} has no matching bills to compare.`, `Tháng ${than} không đủ phiếu để so.`) + unfilled;
      const c = mainCause(a, b!), d = a.total - b!.total;
      return (c && Math.abs(d) >= 1000 ? w.vi ? `${less(d, `tháng ${than}`).replace(/^./, (x) => x.toUpperCase())}, chủ yếu do ${kindName[c.kind].toLowerCase()}.` : `${less(d, than)}, mostly ${kindName[c.kind].toLowerCase()}.` : t(`Same as ${than}.`, `Bằng tháng ${than}.`)) + unfilled;
    }
    if (!p?.count) return "";
    const n = t(`${p.count} ${p.count === 1 ? "entry" : "entries"}`, `${p.count} khoản`);
    if (key === now) return t(`${n} so far, the month is still running.`, `Mới ghi ${n}, tháng này chưa hết.`);
    const u = usualBefore(months, key);
    if (!u) return t(`${n}. Not enough earlier months to compare.`, `${n}. Chưa đủ ba tháng trước đó để so.`);
    if (!alike(p.count, u.count)) return p.count > u.count
      ? t(`${n}. Earlier months have far fewer entries, so they are not compared.`, `${n}. Các tháng trước ghi thưa hơn nhiều nên chưa so.`)
      : t(`Only ${n}, far fewer than usual: this month may be missing some.`, `Mới có ${n}, ít hơn hẳn mọi khi: có thể tháng này ghi chưa đủ.`);
    const c = causeOf(p.amount, u.amount), than = t(`the average of the ${u.months} months before`, `trung bình ${u.months} tháng trước`), d = p.total - u.total;
    const why = (lead: string) => (c && order.length > 1 ? lead + (c.key === OTHER ? t("other costs", "các khoản khác") : c.key ? nameOf(c.key).toLowerCase() : t("entries with no subgroup", "khoản chưa ghi nhóm phụ")) : "");
    return !c || Math.abs(d) < u.total * 0.05 ? t(`${n}, close to ${than}.`, `${n}, ngang ${than}.`) : t(`${n}, ${less(d, than)}${why(", mostly ")}.`, `${n}, ${less(d, than)}${why(", chủ yếu do ")}.`);
  })();

  // Con số trên tiêu đề không có khoản lớn thì phải nói ngay dưới nó, kẻo lệch với đầu trang.
  const aside = withBig ? 0 : sumOf(bigRows.filter((r) => (!only || book.key(r) === only) && r.date.startsWith(yearly || only ? year : key)));
  const left = aside > 0 ? t(`${money(aside)} of big one-off purchases is not counted here.`, `Chưa tính ${money(aside)} mua lớn một lần.`) : "";

  // --- Từng khoản trong năm ---
  const ms = monthsOf(year);
  const cards = order.filter((k) => (yr?.amount[k] ?? 0) > 0).map((k) => {
    const sum = ms.reduce((s, m) => s + (months.get(m)?.amount[k] ?? 0), 0);
    const top = Math.max(1, ...ms.flatMap((m) => [months.get(m)?.amount[k] ?? 0, paired ? months.get(shiftMonth(m, -12))?.amount[k] ?? 0 : 0]));
    const was = home && k !== "other" ? yrWas?.amount[k] : undefined, d = was ? yr!.amount[k] - was : 0;
    const cap = isAll && !yearly && k !== OTHER ? sumPlans(plansOf(k, key)) : null, mood = cap?.budget ? worstMood(plansOf(k, key), paceAt) : null;
    const fresh = home && k !== "other" && yrWas && since(k) > `${last}-01`;
    return (
      <button key={k} type="button" className="cost" style={lookStyle(lookOf(k))} aria-pressed={isAll && k !== OTHER ? undefined : only === k} onClick={() => (isAll && k !== OTHER ? enter(k) : setFocus(only === k ? null : k))}>
        <Tile look={lookOf(k)} />
        <span className="tx">
          <b>{nameOf(k)}</b>
          <small>{home && k !== "other" ? t(`${money(yr!.amount[k])} a month`, `${money(yr!.amount[k])}/tháng`) : t(`${money(sum)} in ${year}`, `${money(sum)} cả năm`)}</small>
          {fresh ? <small>{t(`Since ${monthYear(since(k))}`, `Có từ ${monthYear(since(k))}`)}</small> : was ? <small className={Math.abs(d) < 1000 ? "" : d > 0 ? "up" : "down"}>{moveText(yr!.amount[k], was)}</small> : cap?.budget ? <small className={mood === "ok" ? "" : mood ?? ""}>{t(`${w.monthShort(key)}: ${Math.round((cap.actual / cap.budget) * 100)}% of budget`, `${w.monthShort(key)}: ${Math.round((cap.actual / cap.budget) * 100)}% ngân sách`)}</small> : !home ? <small>{times(yr!.counts[k] ?? 0)}</small> : null}
        </span>
        <span className="mini" aria-hidden>
          {ms.map((m) => {
            if (home && k !== "other" && lacking(m).includes(sourceOf(k))) return <i key={m} className="no" />;
            const a = Math.max(0, months.get(m)?.amount[k] ?? 0), b = paired ? Math.max(0, months.get(shiftMonth(m, -12))?.amount[k] ?? 0) : 0;
            return <i key={m} className={!yearly && m === key ? "on" : ""}>{b > 0 && <u className="g" style={{ height: `${(b / top) * 100}%` }} />}{a > 0 && <u style={{ height: `${(a / top) * 100}%` }} />}</i>;
          })}
        </span>
      </button>
    );
  });
  const places = isAll || home ? [] : topPlaces(used.filter((r) => yearOf(r.date) === year && (!only || book.key(r) === only)), 4);
  const holes = home ? ms.reduce((s, m) => s + lacking(m).length, 0) : 0;
  const bigHere = bigRows.filter((r) => yearly || yearOf(r.date) === year);
  const bigCount = new Set(bigHere.map((r) => r.id)).size;
  const seg = yearKeys.slice(Math.max(0, Math.min(yearKeys.indexOf(year) - 1, yearKeys.length - 3))).slice(0, 3);
  const step = (dir: -1 | 1) => {
    const off = yearly ? (dir < 0 ? year <= yearKeys[0] : year >= thisYear) : dir < 0 ? key <= start : key >= now;
    return <button type="button" disabled={off} aria-label={yearly ? (dir < 0 ? t("Previous year", "Năm trước") : t("Next year", "Năm sau")) : dir < 0 ? t("Previous month", "Tháng trước") : t("Next month", "Tháng sau")} onClick={() => (yearly ? goYear(String(Number(year) + dir)) : go(shiftMonth(key, dir)))}>{dir < 0 ? <ChevronLeft size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}</button>;
  };

  return (
    <GlassCard label={t("Follow each spending group", "Theo dõi từng nhóm chi")}>
      {picker}
      <div className="fs-turn"><h2 className="fs-h" aria-live="polite">{title}</h2>{step(-1)}{step(1)}</div>
      {(say || left) && <p className="fs-said">{[say, left].filter(Boolean).join(" ")}</p>}
      <div className="fs-trackbar">
        {yearKeys.length > 1 && <div className="c-seg" role="group" aria-label={t("Range", "Khoảng xem")}>
          {seg.map((y) => <button key={y} type="button" className={`c-seg-opt ${!yearly && y === year ? "active" : ""}`} aria-pressed={!yearly && y === year} onClick={() => { setYearly(false); goYear(y); }}>{y}</button>)}
          <button type="button" className={`c-seg-opt ${yearly ? "active" : ""}`} aria-pressed={yearly} onClick={() => setYearly(true)}>{t("Compare years", "So các năm")}</button>
        </div>}
        {only && <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11" onClick={() => setFocus(null)}>{t("Show all costs", "Xem mọi khoản")}</button>}
        {bigCount > 0 && (
          <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11" aria-pressed={withBig} onClick={() => setWithBig(!withBig)}>
            {withBig ? t(`Hide ${bigCount} big ${bigCount === 1 ? "purchase" : "purchases"}`, `Ẩn ${bigCount} khoản mua lớn`) : t(`Show ${bigCount} big ${bigCount === 1 ? "purchase" : "purchases"} (${money(sumOf(bigHere))})`, `Hiện ${bigCount} khoản mua lớn (${money(sumOf(bigHere))})`)}
          </button>
        )}
      </div>
      {!yearly && planned.length > 0 && (plan ? (
        <PlanBar
          key={`${scope}|${now}`} month={key} now={now} plans={plansOf(scope, key)} pace={paceAt} daysLeft={daysIn(now) - dayOf(today)} withBig={bigRows.some((r) => r.date.startsWith(key))} words={w} onSaved={onRetry}
          edit={planned.map((g) => ({ group: g, name: planned.length > 1 ? groupName(g) : scopeName(scope), budget: plan(now, g).budget, last: plan(shiftMonth(now, -1), g).budget, usual: usualOf(g) }))}
        />
      ) : plan === null ? <p className="fs-sub">{t("Could not read the budget. Reload the page to try again.", "Chưa đọc được ngân sách. Tải lại trang để thử lại.")}</p> : null)}
      <OpenColumns key={`${scope}|${yearly}`} data={data} active={cur} words={w} label={title} onPick={yearly ? goYear : go} />
      <div className="fs-costs">{cards}</div>
      {places.length > 0 && (
        <div className="fs-places">
          <h3>{t(`Where the money went in ${year}`, `Nơi chi nhiều nhất năm ${year}`)}</h3>
          <ul>{places.map((x) => <li key={x.who}><span>{w.keyName("out", "who", x.who)}<small>{times(x.count)}</small></span><b>{full(x.amount)}</b></li>)}</ul>
        </div>
      )}
      <p className="fs-sub fs-gap">
        {[
          isAll ? t("Press a group to see what is inside it.", "Bấm một nhóm để xem các khoản bên trong.") : t("Press a cost to see it on its own.", "Bấm một khoản để xem riêng."),
          !withBig && bigCount > 0 && t("Big one-off purchases are left out of the columns.", "Các cột chưa tính khoản mua lớn một lần."),
          !yearly && paired && [...months.keys()].some((m) => m.startsWith(last)) && (only ? t(`The line across a column is the same month of ${last}.`, `Vạch ngang là cùng tháng năm ${last}.`) : t(`In the small charts, solid is ${year} and pale is ${last}.`, `Ở biểu đồ nhỏ, cột đậm là ${year}, cột nhạt là ${last}.`)),
          !yearly && planned.length > 0 && cols.some((c) => limitOf(c)) && t("The line across a column is that month's budget.", "Vạch ngang là ngân sách của tháng đó."),
          !paired && (years.get(last)?.count ?? 0) > 0 && t(`${last} has far fewer or more entries, so it is not compared.`, `Năm ${last} ghi thưa dày khác hẳn nên chưa đem so.`),
          home && !yearly && t("Months follow the date on the bill.", "Tháng tính theo ngày trên phiếu."),
          !yearly && holes > 0 && t(`${holes} bills are missing: press a dashed box to add one. Its height is the latest bill.`, `Còn thiếu ${holes} phiếu: bấm khung nét đứt để ghi, khung cao bằng phiếu gần nhất.`),
          isAll && book.folded.length > 0 && t(`Other is ${book.folded.map(scopeName).join(", ")}.`, `Khác gồm ${book.folded.map(scopeName).join(", ")}.`),
        ].filter(Boolean).join(" ")}
      </p>
      <NumberTable
        words={w} head={[yearly ? t("Year", "Năm") : t("Month", "Tháng"), t("Total", "Tổng"), ...tracks.map(nameOf)]}
        rows={cols.filter((c) => yearly || c <= now).reverse().map((c) => { const x = at.get(c); return [yearly ? c : monthYear(c), x ? money(value(x)) : "–", ...tracks.map((k) => (x?.amount[k] ? money(x.amount[k]) : "–"))]; })}
      />
    </GlassCard>
  );
}

const N = (a: unknown[]) => a.length;
