"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Moon, Search, Sun } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useTheme } from "@/lib/ThemeContext";
import { useShellUi } from "@/components/ShellUi";
import { ContextBanner } from "@/components/ContextCard";
import { usePageTitle, useTodayLabel } from "@/components/TopBar";
import BellMenu from "@/components/BellMenu";
import { clamp } from "@/lib/spring";

/**
 * Thanh trên cho điện thoại (demo `.nbar` + `.ltitle`).
 *
 *   [tiêu đề nhỏ (hiện dần khi cuộn)]        [♡ sức khoẻ · tìm · sáng/tối · chuông]
 *   Tiêu đề LỚN serif nghiêng (thu thành tiêu đề nhỏ khi cuộn)
 *   [viên ngày]
 *   [banner ngữ cảnh — chỉ ở Tổng quan, khi còn việc chờ]
 *
 * Nút trái tim → /health (lối vào Sức khoẻ trên điện thoại, vì tab bar chỉ có năm mục).
 * Nút tìm mở bảng lệnh ⌘K dạng tờ toàn màn. Đường vào /settings nằm ở tờ "Thêm" của
 * `TabBar` (cùng đổi ngôn ngữ, đăng xuất). Điều hướng giữa function: tab bar.
 *
 * Cuộn ghi `--nc` (thanh trên: độ rõ của tiêu đề nhỏ + dải mờ) và `--lt` (tiêu đề lớn)
 * thẳng vào style, không setState mỗi khung.
 */
export default function MobileTopBar() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { openPalette } = useShellUi();
  const title = usePageTitle();
  const today = useTodayLabel();
  const barRef = useRef<HTMLElement>(null);
  const bigRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const k = clamp((window.scrollY - 8) / 36);
      barRef.current?.style.setProperty("--nc", k.toFixed(3));
      bigRef.current?.style.setProperty("--lt", (1 - k).toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [pathname]);

  return (
    <>
      <header ref={barRef} className="c-mtop">
        <p className="c-mtop-title c-serif" aria-hidden>{title}</p>
        <div className="c-mtop-r">
          <Link href="/health" className="c-gbtn c-gl" aria-label={t("Health", "Sức khoẻ")}>
            <Heart aria-hidden />
          </Link>
          <button type="button" className="c-gbtn c-gl" onClick={() => openPalette()} aria-label={t("Search or quick log", "Tìm hoặc ghi nhanh")}>
            <Search aria-hidden />
          </button>
          <button type="button" className="c-gbtn c-gl" onClick={toggleTheme} aria-label={t("Toggle theme", "Đổi giao diện sáng/tối")}>
            {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </button>
          <BellMenu />
        </div>
      </header>
      <div ref={bigRef} className="c-mlarge" data-lang={pathname.startsWith("/learning/languages/") ? "" : undefined}>
        <h2 className="c-page-title">{title}</h2>
        {today && !(pathname.startsWith("/finance") || pathname === "/habits" || pathname === "/health") && <span className="c-datepill">{today}</span>}
      </div>
      {pathname === "/" && <ContextBanner />}
    </>
  );
}
