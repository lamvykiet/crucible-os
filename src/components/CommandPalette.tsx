"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Layers, Plus, Receipt, Search, Settings, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { MODULES } from "@/lib/modules";
import { useQuickActions, QUICK_ACTIONS, type QuickKey } from "@/components/QuickActions";
import { useShellUi } from "@/components/ShellUi";
import { useWorkQueue } from "@/lib/useWorkQueue";
import { useCategories } from "@/lib/useCategories";
import { useAccounts } from "@/lib/useAccounts";
import { fold, parseQuickLog, type QuickLog } from "@/lib/quickLog";
import { formatVND } from "@/lib/formatMoney";
import { clamp, useSpring } from "@/lib/spring";

/**
 * Bảng lệnh ⌘K (demo `.cpanel`): kính DÀY, mở/đóng bằng lò xo (`--cp`), viên chọn
 * trượt theo ↑/↓. Mở bằng ⌘K / Ctrl+K, ô tìm ở sidebar, nút kính ở thanh công cụ,
 * nút tìm ở điện thoại (tờ toàn màn từ đáy).
 *
 *   Gợi ý   — hành động thật: ghi khoản chi/thu, quét hoá đơn, duyệt N hoá đơn, ôn thẻ
 *   Đi tới  — mọi function + tab con từ `src/lib/modules.tsx`, lọc không dấu
 *   Ghi nhanh bằng câu — "chi 50k cà phê": xem trước số tiền · nhóm · ngày · tài khoản;
 *              Enter tạo BẢN NHÁP chờ duyệt (`POST /api/finance/transaction/draft`,
 *              `textOnly`), KHÔNG ghi `Transaction`. Thẻ/tài khoản chỉ gán khi câu gọi
 *              tên nó. Dòng thứ hai mở `TransactionModal` điền sẵn nếu muốn chỉnh.
 *
 * Phần thân chỉ dựng khi bảng đang mở (danh mục + tài khoản chỉ tải lúc đó). Render
 * qua portal vào <body>; panel có `transform` nhưng không chứa modal nào.
 */
const noopSubscribe = () => () => {};

export default function CommandPalette() {
  const { paletteOpen } = useShellUi();
  const [closing, setClosing] = useState(false);
  const [prev, setPrev] = useState(false);
  // Portal cần `document`: false ở lần render của server và lần hydrate đầu.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (prev !== paletteOpen) {
    setPrev(paletteOpen);
    if (!paletteOpen) setClosing(true);
  }
  const onClosed = useCallback(() => setClosing(false), []);
  if (!mounted || (!paletteOpen && !closing)) return null;
  return createPortal(<PaletteBody open={paletteOpen} onClosed={onClosed} />, document.body);
}

interface Cmd {
  id: string;
  group: "suggest" | "goto";
  title: string;
  sub?: string;
  icon: LucideIcon;
  keys?: string[];
  kw: string;
  top?: boolean;
  /** Tile màu đặc (hành động chính). */
  solid?: boolean;
  run: () => void;
}

interface Row {
  key: string;
  quick?: "draft" | "form";
  cmd?: Cmd;
}

function PaletteBody({ open, onClosed }: { open: boolean; onClosed: () => void }) {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const router = useRouter();
  const { closePalette, paletteQuery, say } = useShellUi();
  const { open: openOverlay, refreshPending } = useQuickActions();
  const work = useWorkQueue();
  const cats = useCategories("Expense");
  const catsIn = useCategories("Income");
  const accounts = useAccounts();

  const [query, setQuery] = useState(paletteQuery);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<HTMLElement>(null);
  const lastFocus = useRef<Element | null>(null);

  // ---- Lò xo: mở/đóng (`--cp`) và viên chọn (vị trí + chiều cao) ----
  const cp = useSpring(
    (p) => {
      panelRef.current?.style.setProperty("--cp", p.toFixed(4));
      if (scrimRef.current) {
        const dark = document.documentElement.dataset.theme === "dark";
        scrimRef.current.style.opacity = (clamp(p) * (dark ? 0.5 : 0.3)).toFixed(3);
      }
    },
    "pop",
    0,
    0.002,
  );
  const cy = useSpring((y) => selRef.current?.style.setProperty("transform", `translate3d(0,${y}px,0)`), "ui", 0, 0.05);
  const ch = useSpring((h) => selRef.current?.style.setProperty("height", `${h}px`), "ui", 44, 0.05);
  const started = useRef(false);

  useEffect(() => {
    if (open) {
      if (!started.current) {
        started.current = true;
        lastFocus.current = document.activeElement;
        cp.jump(0);
      }
      cp.to(1, { z: 0.85, r: 0.4 });
      inputRef.current?.focus({ preventScroll: true });
    } else {
      cp.to(0, {
        z: 1,
        r: 0.3,
        done: () => {
          onClosed();
          (lastFocus.current as HTMLElement | null)?.focus?.({ preventScroll: true });
        },
      });
    }
  }, [open, cp, onClosed]);

  // ---- Danh sách lệnh ----
  const go = useCallback(
    (href: string) => () => {
      router.push(href);
    },
    [router],
  );

  const cmds = useMemo<Cmd[]>(() => {
    const act = (k: QuickKey) => QUICK_ACTIONS.find((a) => a.key === k)!;
    const list: Cmd[] = [];
    const ex = act("expense");
    list.push({ id: "expense", group: "suggest", title: t(ex.en, ex.vi), icon: ex.icon, keys: ["N"], kw: "them giao dich chi tieu add expense", top: true, solid: true, run: () => openOverlay("expense") });
    const sc = act("scan");
    list.push({ id: "scan", group: "suggest", title: t(sc.en, sc.vi), icon: sc.icon, keys: ["U"], kw: "ocr anh chup bien lai scan receipt", top: true, run: () => openOverlay("scan") });
    if (work.pending > 0) {
      list.push({ id: "review", group: "suggest", title: t(`Review ${work.pending} receipts`, `Duyệt ${work.pending} hoá đơn chờ`), icon: Receipt, keys: ["D"], kw: "cho duyet nhap review pending", top: true, run: () => openOverlay("review") });
    }
    list.push({
      id: "cards", group: "suggest", icon: Layers, keys: ["R"], kw: "the on hoc flashcard review cards", top: work.cards > 0,
      title: work.cards > 0 ? t(`Review ${work.cards} cards`, `Ôn ${work.cards} thẻ`) : t("Review cards", "Ôn thẻ"),
      run: go("/learning/flashcards"),
    });
    for (const k of ["income", "habit", "measure", "timer"] as QuickKey[]) {
      const a = act(k);
      list.push({
        id: k, group: "suggest", title: t(a.en, a.vi), icon: a.icon, kw: `${a.en} ${a.vi}`,
        run: a.href ? go(a.href) : () => openOverlay(k === "income" ? "income" : "expense"),
      });
    }
    for (const m of MODULES) {
      list.push({ id: `m:${m.key}`, group: "goto", title: t(m.en, m.vi), icon: m.icon, kw: `${m.en} ${m.vi}`, top: true, run: go(m.href) });
      for (const tab of m.tabs) {
        list.push({ id: `t:${tab.href}`, group: "goto", title: `${t(m.en, m.vi)} › ${t(tab.en, tab.vi)}`, icon: tab.icon, kw: `${tab.en} ${tab.vi} ${m.en} ${m.vi}`, run: go(tab.href) });
      }
    }
    list.push({ id: "settings", group: "goto", title: t("Settings", "Cài đặt"), icon: Settings, kw: "settings cai dat tai khoan", top: true, run: go("/settings") });
    return list.map((c) => ({ ...c, kw: fold(`${c.title} ${c.kw}`) }));
  }, [t, openOverlay, go, work.pending, work.cards]);

  const raw = query;
  const n = fold(raw).trim();
  const quick: QuickLog | null = useMemo(
    () =>
      n
        ? parseQuickLog(raw, {
            expenseGroups: cats.groups,
            incomeGroups: catsIn.groups,
            accounts,
            vi,
          })
        : null,
    [n, raw, cats.groups, catsIn.groups, accounts, vi],
  );

  const { rows, shown } = useMemo(() => {
    const rs: Row[] = [];
    const sh: { head?: string; row: Row }[] = [];
    if (quick) {
      const a: Row = { key: "q-draft", quick: "draft" };
      const b: Row = { key: "q-form", quick: "form" };
      rs.push(a, b);
      sh.push({ row: a }, { row: b });
      return { rows: rs, shown: sh };
    }
    let list: Cmd[];
    if (!n) list = cmds.filter((c) => c.top);
    else {
      const tk = n.split(/\s+/);
      list = cmds
        .filter((c) => tk.every((x) => c.kw.includes(x)))
        .sort((a, b) => Number(fold(b.title).startsWith(n)) - Number(fold(a.title).startsWith(n)));
    }
    let last: string | null = null;
    for (const c of list) {
      const g = n ? "match" : c.group;
      const head = g !== last ? (g === "match" ? t("Matching commands", "Lệnh khớp") : g === "suggest" ? t("Suggestions", "Gợi ý") : t("Go to", "Đi tới")) : undefined;
      last = g;
      const r: Row = { key: c.id, cmd: c };
      rs.push(r);
      sh.push({ head, row: r });
    }
    return { rows: rs, shown: sh };
  }, [quick, n, cmds, t]);

  // ---- Viên chọn ----
  const place = useCallback(
    (i: number, jump: boolean) => {
      const inner = innerRef.current;
      const scr = scrRef.current;
      if (!inner || !scr) return;
      const el = inner.querySelector<HTMLElement>(`[data-n="${i}"]`);
      if (!el) return;
      const y = el.offsetTop;
      const h = el.offsetHeight;
      if (jump) {
        cy.jump(y);
        ch.jump(h);
      } else {
        cy.to(y);
        ch.to(h, { r: 0.34 });
      }
      const top = scr.scrollTop;
      const bot = top + scr.clientHeight;
      if (i === 0) scr.scrollTop = 0;
      else if (y - 34 < top) scr.scrollTop = Math.max(0, y - 34);
      else if (y + h + 10 > bot) scr.scrollTop = y + h + 10 - scr.clientHeight;
    },
    [cy, ch],
  );

  const total = rows.length;
  const move = useCallback(
    (i: number) => {
      if (!total) return;
      const next = (i + total) % total;
      setSel(next);
      place(next, false);
    },
    [total, place],
  );

  // Danh sách đổi (gõ chữ, dữ liệu về) → viên chọn nhảy về hàng đầu, không trượt.
  const [prevKey, setPrevKey] = useState("");
  const listKey = rows.map((r) => r.key).join("|");
  if (prevKey !== listKey) {
    setPrevKey(listKey);
    setSel(0);
  }
  useLayoutEffect(() => {
    if (selRef.current) selRef.current.style.opacity = total ? "1" : "0";
    place(0, true);
  }, [listKey, total, place]);
  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place(sel, true));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sel, place]);

  // ---- Hành động ----
  const draftBody = useCallback(() => {
    if (!quick) return null;
    return {
      textOnly: true,
      driveFileIds: [],
      formData: {
        date: quick.date,
        supplier: null,
        type: quick.kind,
        categoryGroup: quick.categoryGroup,
        subGroup: quick.subGroup,
        subtotal: quick.amount,
        totalAmount: quick.amount,
        paymentMethod: "unknown",
        accountId: quick.accountId,
        notes: quick.memo || null,
      },
      items: [],
    };
  }, [quick]);

  const saveDraft = useCallback(async () => {
    const body = draftBody();
    if (!body || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/finance/transaction/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.success) throw new Error(j?.error || "draft");
      refreshPending();
      closePalette();
      say(t("Added to the review queue", "Đã thêm vào hàng chờ duyệt"));
    } catch {
      say(t("Couldn't save the draft — try again", "Không lưu được bản nháp — thử lại"));
    } finally {
      setBusy(false);
    }
  }, [draftBody, busy, refreshPending, closePalette, say, t]);

  const openForm = useCallback(() => {
    if (!quick) return;
    closePalette();
    openOverlay(quick.kind === "Income" ? "income" : "expense", {
      type: quick.kind,
      date: quick.date,
      supplier: "",
      categoryGroup: quick.categoryGroup ?? "",
      subGroup: quick.subGroup ?? "",
      totalAmount: quick.amount,
      accountId: quick.accountId ?? "",
      notes: quick.memo,
    });
  }, [quick, closePalette, openOverlay]);

  const runRow = useCallback(
    (r: Row | undefined) => {
      if (!r) return;
      if (r.quick === "draft") void saveDraft();
      else if (r.quick === "form") openForm();
      else if (r.cmd) {
        closePalette();
        r.cmd.run();
      }
    },
    [saveDraft, openForm, closePalette],
  );

  // Phím: bắt ở pha capture để Esc không lọt xuống modal bên dưới.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePalette();
      } else if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
        e.preventDefault();
        move(sel + 1);
      } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
        e.preventDefault();
        move(sel - 1);
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        runRow(rows[sel]);
      } else if (e.key === "Tab") e.preventDefault();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, move, sel, rows, runRow, closePalette]);

  // ---- Vẽ ----
  const minus = "−";
  const mobileHint = t("Quick log: chi 50k cà phê…", "Ghi nhanh: chi 50k cà phê…");
  const desktopHint = t("Type a command or quick log: chi 50k cà phê…", "Gõ lệnh hoặc ghi nhanh: chi 50k cà phê…");
  const isMobile = typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches;
  const idx = (r: Row) => rows.indexOf(r);

  return (
    <>
      <div ref={scrimRef} className="c-cscrim" onClick={closePalette} />
      <section
        ref={panelRef}
        className="c-cpanel c-thick"
        role="dialog"
        aria-modal="true"
        aria-label={t("Command palette", "Bảng lệnh")}
        aria-hidden={!open}
      >
        <div className="c-cin">
          <Search aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="c-clist"
            aria-autocomplete="list"
            aria-activedescendant={total ? `c-co${sel}` : undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMobile ? mobileHint : desktopHint}
            aria-label={t("Command palette", "Bảng lệnh")}
          />
          <button type="button" className="c-cx" onClick={closePalette} aria-label={t("Close command palette", "Đóng bảng lệnh")}>
            <kbd>esc</kbd>
            <b>{t("Done", "Xong")}</b>
          </button>
        </div>
        <div ref={scrRef} className="c-cscr">
          <div ref={innerRef} className="c-cinner" id="c-clist" role="listbox" aria-label={t("Commands", "Lệnh")}>
            <i ref={selRef} className="c-csel" aria-hidden />
            {shown.map(({ head, row }) => {
              const i = idx(row);
              const on = i === sel;
              const common = {
                id: `c-co${i}`,
                role: "option" as const,
                "aria-selected": on,
                "data-n": i,
                onPointerMove: () => {
                  if (i !== sel) move(i);
                },
                onClick: () => runRow(row),
              };
              let body: React.ReactNode;
              if (row.quick === "draft" && quick) {
                const amt = `${quick.kind === "Income" ? "+" : minus}${formatVND(quick.amount)}`;
                body = (
                  <div {...common} className="c-cr c-cq">
                    <span className="c-tile lg gd"><Plus aria-hidden /></span>
                    <div className="c-cqb">
                      <div className="c-cqt">
                        {quick.kind === "Income" ? t("Log income", "Ghi khoản thu") : t("Log expense", "Ghi khoản chi")}
                        <span className="c-ck"><kbd>↵</kbd></span>
                      </div>
                      <div className="c-chips">
                        <span className={`c-chip2 amt num${quick.kind === "Income" ? " pos" : ""}`}>{amt}</span>
                        {quick.categoryLabel ? (
                          <span className="c-chip2">{quick.categoryLabel}</span>
                        ) : (
                          <span className="c-chip2 mute">{t("No group yet", "Chưa chọn nhóm")}</span>
                        )}
                        <span className="c-chip2">{quick.dayLabel.text}</span>
                        {quick.accountName && <span className="c-chip2">{quick.accountName}</span>}
                      </div>
                      <p className="c-cqn">
                        {quick.memo ? `${t("Note", "Ghi chú")} “${quick.memo}” · ` : ""}
                        {busy ? t("Saving…", "Đang lưu…") : t("Goes to the review queue, not the ledger yet", "Sẽ vào hàng chờ duyệt, chưa ghi sổ")}
                      </p>
                    </div>
                  </div>
                );
              } else if (row.quick === "form") {
                body = (
                  <div {...common} className="c-cr">
                    <span className="c-tile nb"><Receipt aria-hidden /></span>
                    <span className="c-ct">
                      {t("Open the full form to edit", "Mở form đầy đủ để chỉnh")}
                      <small>{t("Pre-filled from your sentence", "Điền sẵn từ câu bạn gõ")}</small>
                    </span>
                  </div>
                );
              } else if (row.cmd) {
                const c = row.cmd;
                const Icon = c.icon;
                body = (
                  <div {...common} className="c-cr">
                    <span className={`c-tile ${c.solid ? "gd" : "nb"}`}><Icon aria-hidden /></span>
                    <span className="c-ct">{c.title}{c.sub && <small className="num">{c.sub}</small>}</span>
                    {c.keys && <span className="c-ck">{c.keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>}
                  </div>
                );
              }
              return (
                <div key={row.key} role="presentation">
                  {head && <div className="c-cgh" role="presentation">{head}</div>}
                  {body}
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="c-cempty">
                {t("No command matches", "Không có lệnh nào khớp")} <b>“{raw.trim()}”</b>
                <span>{t("Try: chi 50k cà phê", "Thử gõ: chi 50k cà phê")}</span>
              </div>
            )}
          </div>
        </div>
        <div className="c-cft">
          <span><kbd>↑</kbd><kbd>↓</kbd>{t("select", "chọn")}</span>
          <span><kbd>↵</kbd>{t("open", "mở")}</span>
          <span><kbd>esc</kbd>{t("close", "đóng")}</span>
        </div>
      </section>
    </>
  );
}
