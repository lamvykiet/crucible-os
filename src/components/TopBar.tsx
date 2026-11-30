"use client";

import { Suspense, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Moon, Search, Sun } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useTheme } from "@/lib/ThemeContext";
import { isTabActive, moduleFor } from "@/lib/modules";
import { useShellUi } from "@/components/ShellUi";
import BellMenu from "@/components/BellMenu";

/**
 * Thanh công cụ của máy tính (demo `.tool`): tiêu đề trang serif nghiêng bên trái
 * (tên function đang mở, thêm "· tên tab con" khi đang ở tab con — `.c-page-title`), ba nút kính tròn bên phải — tìm (mở bảng
 * lệnh ⌘K), sáng/tối, chuông — và viên ngày ngay bên dưới. Dính đỉnh, nền là dải
 * mờ dần. Điện thoại dùng `MobileTopBar`.
 *
 * Ô "Hỏi Crucible…" cũ đã bỏ: nó chỉ là ô nhập, Enter chỉ nói "chưa nối với trợ lý
 * chung" — không có tính năng thật nào để giữ. ⌘K nay là lối tìm và ghi nhanh.
 */

const noop = () => () => {};

/** Viên ngày "Thứ ba, 17 tháng 11": chỉ có ở client (server khác múi giờ → lệch hydration). */
export function useTodayLabel(): string {
  const { language } = useLanguage();
  const ready = useSyncExternalStore(noop, () => true, () => false);
  if (!ready) return "";
  const s = new Date().toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function usePageTitle(): string {
  const pathname = usePathname();
  const { t } = useLanguage();
  const mod = moduleFor(pathname);
  if (mod) return t(mod.en, mod.vi);
  if (pathname.startsWith("/settings")) return t("Settings", "Cài đặt");
  return "Crucible";
}

/**
 * Tiêu đề thanh công cụ máy tính: "Tài chính" ở tab đầu, "Tài chính · Ngân sách" ở tab con.
 * Đọc `?tab=` nên phải bọc `<Suspense>`; chưa có thì rơi về tên function.
 */
function TabAwareTitle() {
  const pathname = usePathname();
  const tabParam = useSearchParams().get("tab");
  const { t } = useLanguage();
  const base = usePageTitle();
  const mod = moduleFor(pathname);
  const idx = mod ? mod.tabs.findIndex((tab, i) => isTabActive(tab, pathname, tabParam, i === 0)) : -1;
  const title = mod && idx > 0 ? `${base} · ${t(mod.tabs[idx].en, mod.tabs[idx].vi)}` : base;
  return <h2 className="c-page-title" title={title}>{title}</h2>;
}

export default function TopBar() {
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { openPalette } = useShellUi();
  const title = usePageTitle();
  const today = useTodayLabel();
  // Tài chính có viên kỳ của riêng nó ("Tháng 11/2026 · tính tới 30/11"); Thói quen và Sức khoẻ
  // (trang chính) có hàng đầu trang riêng — viên ngày nằm cạnh nút/công tắc của chúng.
  const pathname = usePathname();
  const showDate = !(pathname.startsWith("/finance") || pathname === "/habits" || pathname === "/health");

  return (
    <>
      <div className="c-top">
        <Suspense fallback={<h2 className="c-page-title">{title}</h2>}>
          <TabAwareTitle />
        </Suspense>
        <span className="c-top-grow" />
        <div className="c-top-right">
          <button type="button" className="c-gbtn c-gl" onClick={() => openPalette()} aria-label={t("Search or quick log (⌘K)", "Tìm hoặc ghi nhanh (⌘K)")} title={t("Search or quick log (⌘K)", "Tìm hoặc ghi nhanh (⌘K)")}>
            <Search aria-hidden />
          </button>
          <button
            type="button"
            className="c-gbtn c-gl"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t("Switch to light", "Chuyển sang sáng") : t("Switch to dark", "Chuyển sang tối")}
            title={theme === "dark" ? t("Light mode", "Giao diện sáng") : t("Dark mode", "Giao diện tối")}
          >
            {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </button>
          <BellMenu />
        </div>
      </div>
      <div className="c-datebar">{today && showDate && <span className="c-datepill">{today}</span>}</div>
    </>
  );
}
