"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Languages, LogOut, MoreHorizontal, Plus, Settings, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { MODULES, moduleFor } from "@/lib/modules";
import { useMe } from "@/lib/useMe";
import { createClient } from "@/lib/supabase";
import { Spring, clamp, lerp, useSpring } from "@/lib/spring";
import { useShellUi } from "@/components/ShellUi";

/**
 * Tab bar kính nổi cho điện thoại (< 768px) — demo `.tbar`, iOS 26. ĐÚNG năm mục:
 * Tổng quan · Tài chính · Học tập · Thói quen · Thêm (luật AGENTS.md: mục thứ sáu làm
 * nhãn bị bóp và vùng chạm tụt dưới 44px). Nút "+" tròn kính TÁCH RIÊNG bên phải, mở
 * menu thao tác nhanh dùng chung (`QuickMenu`).
 *
 * Mục thường chỉ có icon 24px (vùng chạm ≥ 44px); mục đang chọn là viên rộng ra chứa
 * icon + nhãn 13px. Độ rộng từng mục và viên chọn là phép nội suy giữa bố cục cũ và bố
 * cục mới theo MỘT lò xo P (z 0,78 nên hơi nảy: viên trượt + giãn), ngắt được giữa
 * chừng. Lướt xuống: `--tm` thu mọi mục khác về 0, còn một nút tròn; lướt lên (hoặc
 * chạm cuối/đầu trang) nở lại; chạm tab bar đang thu thì nở ra chứ không chuyển trang.
 *
 * "Thêm" mở tờ kính từ đáy: Sức khoẻ, Knowledge, Cài đặt, ngôn ngữ, Đăng xuất — đường
 * vào /settings trên điện thoại (nút trái tim ở `MobileTopBar` vẫn là lối vào /health).
 *
 * Bar và tờ không chứa modal nào; modal thật đi qua portal.
 */
const TAB_KEYS = ["home", "finance", "learning", "habits"] as const;
const N = TAB_KEYS.length + 1;

interface Layout {
  lw: number[];
  j: number;
  tm: number;
  from: number[];
  to: number[];
  aFrom: number[];
  aTo: number[];
  pf: { x: number; w: number };
  pt: { x: number; w: number };
  u: { w: number[]; a: number[]; px: number; pw: number } | null;
}

export default function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { t, language, setLanguage } = useLanguage();
  const me = useMe();
  const { plusOpen, togglePlus } = useShellUi();
  const mod = moduleFor(pathname);
  const idx = mod ? TAB_KEYS.indexOf(mod.key as (typeof TAB_KEYS)[number]) : -1;
  const j = idx >= 0 ? idx : N - 1;

  const [moreAt, setMoreAt] = useState<string | null>(null);
  const moreOpen = moreAt === pathname;

  const barRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const indRef = useRef<HTMLElement>(null);
  const minimized = useRef(false);
  const L = useRef<Layout>({ lw: [], j: 0, tm: 0, from: [], to: [], aFrom: [], aTo: [], pf: { x: 0, w: 0 }, pt: { x: 0, w: 0 }, u: null });

  // Lò xo P (nội suy bố cục) và TM (thu gọn khi lướt) ghi thẳng vào style, không render lại.
  const pRef = useRef<Spring | null>(null);
  const render = useCallback(() => {
    const l = L.current;
    const items = itemRefs.current;
    if (!l.to.length) return;
    const p = pRef.current?.x ?? 1;
    const tm = l.tm;
    const uw = l.to.map((x, i) => lerp(l.from[i], x, p));
    const ua = l.aTo.map((x, i) => lerp(l.aFrom[i], x, p));
    const upx = lerp(l.pf.x, l.pt.x, p);
    const upw = lerp(l.pf.w, l.pt.w, p);
    l.u = { w: uw, a: ua, px: upx, pw: upw };
    items.forEach((b, i) => {
      if (!b) return;
      b.style.width = `${Math.max(uw[i] * (1 - tm) + (i === l.j ? 44 * tm : 0), 0)}px`;
      b.style.setProperty("--a", (clamp(ua[i]) * (1 - tm)).toFixed(3));
      b.style.opacity = i === l.j ? "1" : (1 - tm).toFixed(3);
    });
    const ind = indRef.current;
    if (ind) {
      ind.style.transform = `translate3d(${(upx * (1 - tm)).toFixed(2)}px,0,0)`;
      ind.style.width = `${Math.max(upw * (1 - tm) + 44 * tm, 0)}px`;
    }
  }, []);
  const pSpring = useSpring(render, "tab", 1, 0.002);
  const tmSpring = useSpring(
    (x) => {
      L.current.tm = clamp(x);
      barRef.current?.style.setProperty("--tm", L.current.tm.toFixed(4));
      render();
    },
    "ui",
    0,
    0.002,
  );
  useEffect(() => {
    pRef.current = pSpring;
  }, [pSpring]);

  const small = () => window.innerWidth <= 370;
  const measure = useCallback(() => {
    L.current.lw = itemRefs.current.map((b) => {
      const tl = b?.querySelector<HTMLElement>(".c-tl");
      const w = tl ? Math.ceil(tl.scrollWidth) + 1 : 60;
      b?.style.setProperty("--lw", `${w}px`);
      return w;
    });
  }, []);

  const go = useCallback(
    (jj: number, inst: boolean) => {
      const l = L.current;
      const bar = barRef.current;
      l.j = jj;
      itemRefs.current.forEach((b, i) => {
        if (!b) return;
        b.classList.toggle("on", i === jj);
        if (i === jj) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      });
      if (!bar || !bar.clientWidth) return;
      if (!l.lw.length) measure();
      const Wc = bar.clientWidth - (small() ? 46 : 52) - (small() ? 6 : 8) - 4;
      const wA = Math.min(l.lw[jj] + 44, Wc - (N - 1) * 40);
      const o = (Wc - wA) / (N - 1);
      const nw = Array.from({ length: N }, (_, i) => (i === jj ? wA : o));
      const pre = nw.slice(0, jj).reduce((x, y) => x + y, 0);
      l.aTo = Array.from({ length: N }, (_, i) => (i === jj ? 1 : 0));
      l.pt = { x: pre, w: nw[jj] };
      if (inst || !l.u) {
        l.from = nw;
        l.to = nw;
        l.aFrom = l.aTo.slice();
        l.pf = { ...l.pt };
        pSpring.jump(1);
        render();
        return;
      }
      l.from = l.u.w.slice();
      l.to = nw;
      l.aFrom = l.u.a.slice();
      l.pf = { x: l.u.px, w: l.u.pw };
      pSpring.jump(0);
      pSpring.to(1);
    },
    [measure, pSpring, render],
  );

  // Đổi mục đang chọn (điều hướng) → viên trượt + giãn.
  useEffect(() => {
    go(j, L.current.u === null);
  }, [j, go]);

  // Đo lại khi đổi khổ, đổi ngôn ngữ (nhãn đổi bề rộng), font tải xong.
  useEffect(() => {
    const redo = () => {
      L.current.lw = [];
      L.current.u = null;
      go(L.current.j, true);
    };
    const bar = barRef.current;
    const ro = bar && typeof ResizeObserver !== "undefined" ? new ResizeObserver(redo) : null;
    if (bar) ro?.observe(bar);
    document.fonts?.ready.then(redo);
    redo();
    return () => ro?.disconnect();
  }, [go, language]);

  // Lướt xuống thu nhỏ, lướt lên nở ra (cộng dồn để một cú giật nhỏ không đổi trạng thái).
  const setMin = useCallback(
    (m: boolean) => {
      if (minimized.current === m) return;
      minimized.current = m;
      barRef.current?.classList.toggle("min", m);
      tmSpring.to(m ? 1 : 0);
    },
    [tmSpring],
  );
  useEffect(() => {
    let lastY = window.scrollY;
    let acc = 0;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - lastY;
      lastY = y;
      const end = window.innerHeight + y >= document.documentElement.scrollHeight - 4;
      if (y <= 4 || end) {
        acc = 0;
        setMin(false);
        return;
      }
      if (Math.sign(d) !== Math.sign(acc)) acc = 0;
      acc += d;
      if (acc > 24) setMin(true);
      else if (acc < -16) setMin(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [setMin]);

  // Esc đóng tờ "Thêm".
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreAt(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  const onTab = (e: React.MouseEvent) => {
    if (minimized.current) {
      e.preventDefault();
      setMin(false);
    }
  };

  const tabs: { key: string; href: string; icon: LucideIcon; label: string }[] = TAB_KEYS.map((k) => {
    const m = MODULES.find((x) => x.key === k)!;
    return { key: k, href: m.href, icon: m.icon, label: t(m.en, m.vi) };
  });
  const more = MODULES.filter((m) => !(TAB_KEYS as readonly string[]).includes(m.key));
  const name = me?.displayName?.trim() || "Crucible";

  const logout = async () => {
    setMoreAt(null);
    await createClient().auth.signOut();
    router.push("/login");
  };

  return (
    <>
      <nav ref={barRef} className={`c-tbar ${plusOpen || moreOpen ? "qopen" : ""}`} aria-label={t("Main navigation", "Điều hướng chính")}>
        <div className="c-tbtabs c-gl">
          <div className="c-tclip">
            <div className="c-ttrack">
              <i ref={indRef} className="c-tind" aria-hidden />
              {tabs.map((tab, i) => {
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.key}
                    href={tab.href}
                    ref={(el) => {
                      itemRefs.current[i] = el;
                    }}
                    className={`c-ti ${i === j ? "on" : ""}`}
                    aria-label={tab.label}
                    onClick={onTab}
                  >
                    <Icon aria-hidden />
                    <span className="c-tl">{tab.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                ref={(el) => {
                  itemRefs.current[N - 1] = el;
                }}
                className={`c-ti ${j === N - 1 ? "on" : ""}`}
                aria-label={t("More", "Thêm")}
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={(e) => {
                  if (minimized.current) {
                    e.preventDefault();
                    setMin(false);
                    return;
                  }
                  setMoreAt(moreOpen ? null : pathname);
                }}
              >
                <MoreHorizontal aria-hidden />
                <span className="c-tl">{t("More", "Thêm")}</span>
              </button>
            </div>
          </div>
        </div>
        <button
          type="button"
          className={`c-gbtn c-gl tint c-tplus ${plusOpen ? "open" : ""}`}
          onClick={togglePlus}
          aria-haspopup="menu"
          aria-expanded={plusOpen}
          aria-label={t("Open quick log menu", "Mở menu ghi nhanh")}
        >
          <Plus aria-hidden />
        </button>
      </nav>

      <div className={`c-qscrim ${moreOpen ? "on" : ""}`} onClick={() => setMoreAt(null)} />
      <div className={`c-qmenu ${moreOpen ? "on" : ""}`} role="menu" aria-label={t("More", "Thêm")} aria-hidden={!moreOpen}>
        <div className="c-qgrab" aria-hidden />
        <div className="c-qhead">{name}</div>
        {more.map((m) => {
          const Icon = m.icon;
          return (
            <Link key={m.key} href={m.href} role="menuitem" tabIndex={moreOpen ? 0 : -1} className={`c-qrow ${mod?.key === m.key ? "on" : ""}`} onClick={() => setMoreAt(null)}>
              <Icon aria-hidden />
              <span>{t(m.en, m.vi)}</span>
            </Link>
          );
        })}
        <Link href="/settings" role="menuitem" tabIndex={moreOpen ? 0 : -1} className={`c-qrow ${pathname.startsWith("/settings") ? "on" : ""}`} onClick={() => setMoreAt(null)}>
          <Settings aria-hidden />
          <span>{t("Settings", "Cài đặt")}</span>
        </Link>
        <button type="button" role="menuitem" tabIndex={moreOpen ? 0 : -1} className="c-qrow" onClick={() => setLanguage(language === "en" ? "vi" : "en")}>
          <Languages aria-hidden />
          <span>{t("Language", "Ngôn ngữ")}: {language.toUpperCase()}</span>
        </button>
        <div className="c-qsep" />
        <button type="button" role="menuitem" tabIndex={moreOpen ? 0 : -1} className="c-qrow" onClick={logout}>
          <LogOut aria-hidden />
          <span>{t("Sign out", "Đăng xuất")}</span>
        </button>
      </div>
    </>
  );
}
