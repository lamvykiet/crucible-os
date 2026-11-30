"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { QUICK_ACTIONS, useQuickActions, type QuickKey } from "@/components/QuickActions";
import { useShellUi } from "@/components/ShellUi";

/**
 * Menu thao tác nhanh "+" (demo `.qmenu`): MỘT menu cho nút "+" nổi ở máy tính
 * (`QuickFab`, popover trên nút) và nút "+" tròn cạnh tab bar ở điện thoại (sheet từ
 * đáy). Hành động nối vào hộp thoại THẬT qua `QuickActionsProvider` (`TransactionModal`
 * Expense/Income, `ScanInvoiceModal`) hoặc điều hướng (thói quen, số đo).
 *
 * PHÍM TẮT: keycap chỉ là NHÃN. ⌘N / ⌘U / ⌘H / ⌘M là phím của trình duyệt và hệ điều
 * hành, ⌘I của Safari — gắn vào là tranh phím. KHI MENU ĐANG MỞ gõ chữ cái (N, I, U,
 * H, M) chạy hàng tương ứng; không đụng phím nào của trình duyệt.
 *
 * Menu và nút không chứa modal nào (modal đi qua portal), nên `transform` của chúng
 * không thành khối chứa của modal.
 */
export default function QuickMenu() {
  const { t } = useLanguage();
  const router = useRouter();
  const { open } = useQuickActions();
  const { plusOpen, closePlus } = useShellUi();
  const menuRef = useRef<HTMLDivElement>(null);
  const last = useRef<Element | null>(null);

  const run = useCallback(
    (key: QuickKey) => {
      closePlus();
      const a = QUICK_ACTIONS.find((x) => x.key === key);
      if (a?.href) router.push(a.href);
      else if (key === "expense" || key === "income" || key === "scan") open(key);
    },
    [router, open, closePlus],
  );

  useEffect(() => {
    if (!plusOpen) return;
    last.current = document.activeElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closePlus();
        (last.current as HTMLElement | null)?.focus?.();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const hit = QUICK_ACTIONS.find((a) => a.menu && a.letter.toLowerCase() === e.key.toLowerCase());
      if (hit) {
        e.preventDefault();
        run(hit.key);
      }
    };
    document.addEventListener("keydown", onKey);
    menuRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [plusOpen, run, closePlus]);

  return (
    <>
      <div className={`c-qscrim ${plusOpen ? "on" : ""}`} onClick={closePlus} />
      <div ref={menuRef} className={`c-qmenu ${plusOpen ? "on" : ""}`} role="menu" aria-label={t("Quick log", "Ghi nhanh")} aria-hidden={!plusOpen}>
        <div className="c-qgrab" aria-hidden />
        <div className="c-qhead">{t("Quick log", "Ghi nhanh")}</div>
        {QUICK_ACTIONS.filter((a) => a.menu).map((a) => {
          const Icon = a.icon;
          return (
            <button key={a.key} type="button" role="menuitem" className="c-qrow" tabIndex={plusOpen ? 0 : -1} onClick={() => run(a.key)}>
              <Icon aria-hidden />
              <span>{t(a.en, a.vi)}</span>
              <span className="c-kcs" aria-hidden>
                <span className="c-kc">⌘</span>
                <span className="c-kc">{a.letter}</span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Nút "+" nổi góc dưới phải (máy tính). */
export function QuickFab() {
  const { t } = useLanguage();
  const { plusOpen, togglePlus } = useShellUi();
  return (
    <button
      type="button"
      className={`c-fab c-gbtn c-gl tint ${plusOpen ? "open" : ""}`}
      onClick={togglePlus}
      aria-haspopup="menu"
      aria-expanded={plusOpen}
      aria-label={t("Open quick log menu", "Mở menu ghi nhanh")}
      title={t("Quick log", "Ghi nhanh")}
    >
      <Plus aria-hidden />
    </button>
  );
}
