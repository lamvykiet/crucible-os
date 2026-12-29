"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, ChevronsUpDown, Languages, LogOut, Search, Settings } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { MODULES, isTabActive, moduleFor, type ModuleDef } from "@/lib/modules";
import { useMe } from "@/lib/useMe";
import { createClient } from "@/lib/supabase";
import { clamp, useSpring } from "@/lib/spring";
import { useSidebar } from "@/components/SidebarState";
import { useShellUi } from "@/components/ShellUi";
import { ContextCard } from "@/components/ContextCard";
import Logo from "@/components/Logo";

/**
 * Sidebar kính nổi (máy tính ≥ 768px) — demo `.sb`, quyết định 30/11/2026.
 *
 * Tấm bo 28px cách mép 12px, cao `100vh − 24px`, 264px mở ⇄ 76px thu. Thu/mở bằng
 * nút tròn NGOÀI mép phải, chuyển bằng lò xo ngắt được (`SidebarState`: `--pc`,
 * `--lo` trên `.c-shell`; nội dung trang dịch lề theo); nhớ trong localStorage.
 *
 * Trên xuống: logo + Crucible · ô Tìm kiếm (⌘K, mở bảng lệnh) · nhóm "Không gian" =
 * function từ `src/lib/modules.tsx` · thẻ ngữ cảnh (`ContextCard`, số thật) · hàng
 * người dùng (menu: Cài đặt, ngôn ngữ, Đăng xuất).
 *
 * Tab con là CÂY ngay dưới function (URL = `tab.href`, tab đang chọn = `isTabActive`,
 * y hệt `ModuleTabs`): function đang mở tự bung; nút ⌄ ở mép phải hàng thu/bung cây
 * (mỗi lúc một cây). Bung/thu bằng lò xo riêng từng nhóm (`--tx`).
 *
 * Khi thu: icon đứng yên, rê → tooltip viên tối; rê function có tab con → menu nổi
 * liệt kê tab con. Màn cảm ứng (iPad) không có rê: CHẠM icon để mở menu, chạm ra
 * ngoài để đóng, không chuyển trang. Tooltip và menu nổi cố định theo màn hình (không nằm trong tấm).
 *
 * Không còn dòng "Chờ duyệt" riêng: số hoá đơn chờ nằm ở thẻ ngữ cảnh (một con số
 * một chỗ). Kính ở `::before`, không `backdrop-filter` trên chính tấm.
 */

interface Float {
  x: number;
  y: number;
  on: boolean;
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const tabParam = useSearchParams().get("tab");
  const { t, language, setLanguage } = useLanguage();
  const { open, setOpen, progress } = useSidebar();
  const { openPalette } = useShellUi();
  const me = useMe();
  const current = moduleFor(pathname);

  // Người dùng bấm ⌄ ở function `from`: chỉ có hiệu lực khi vẫn ở function đó. Sang function
  // khác thì cây tự bung theo function đang mở (dẫn xuất, không effect).
  const [manual, setManual] = useState<{ from: string | null; key: string | null } | null>(null);
  const auto = current && current.tabs.length > 0 ? current.key : null;
  const expKey = manual && manual.from === (current?.key ?? null) ? manual.key : auto;

  const asideRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const navInRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const umRef = useRef<HTMLDivElement>(null);
  const flyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Lần nhấn gần nhất là ngón tay hay bút. Nhấc tay cũng bắn `pointerout`, nên không được coi là rời chuột. */
  const touch = useRef(false);
  const [ov, setOv] = useState(false);
  const [tip, setTip] = useState<Float & { label: string }>({ x: 0, y: 0, on: false, label: "" });
  const [fly, setFly] = useState<Float & { key: string }>({ x: 0, y: 0, on: false, key: "finance" });
  const [um, setUm] = useState<{ on: boolean; x: number; bottom: number }>({ on: false, x: 0, bottom: 0 });

  const name = me?.displayName?.trim() || "Crucible";
  const mail = me?.email ?? t("Personal account", "Tài khoản cá nhân");

  const hideFloats = () => {
    clearTimeout(flyTimer.current);
    setTip((v) => (v.on ? { ...v, on: false } : v));
    setFly((v) => (v.on ? { ...v, on: false } : v));
  };
  const toggle = () => {
    hideFloats();
    setUm((v) => ({ ...v, on: false }));
    setOpen(!open);
  };

  // Mờ cuối vùng cuộn khi còn nội dung bên dưới (chỉ khi thật sự tràn).
  useEffect(() => {
    const el = navRef.current;
    const inner = navInRef.current;
    if (!el) return;
    const calc = () => setOv(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    calc();
    el.addEventListener("scroll", calc, { passive: true });
    window.addEventListener("resize", calc);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(calc) : null;
    if (ro) {
      ro.observe(el);
      if (inner) ro.observe(inner);
    }
    return () => {
      el.removeEventListener("scroll", calc);
      window.removeEventListener("resize", calc);
      ro?.disconnect();
    };
  }, []);

  // Esc đóng menu nổi / menu avatar; bấm ra ngoài đóng menu avatar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      touch.current = false; // iPad gắn bàn phím: Tab tới icon vẫn mở menu
      if (e.key === "Escape") {
        setUm((v) => (v.on ? { ...v, on: false } : v));
        setFly((v) => (v.on ? { ...v, on: false } : v));
      }
    };
    const onDown = (e: PointerEvent) => {
      touch.current = e.pointerType !== "mouse";
      if (!(e.target as HTMLElement).closest(".c-fly, [data-fly]")) setFly((v) => (v.on ? { ...v, on: false } : v));
      if (!(e.target as HTMLElement).closest("[data-um]")) setUm((v) => (v.on ? { ...v, on: false } : v));
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, []);

  // Menu avatar: đặt cạnh dưới của menu trùng cạnh dưới nút (đo sau khi vẽ).
  useLayoutEffect(() => {
    const el = umRef.current;
    if (um.on && el) el.style.setProperty("--ty", `${Math.max(8, um.bottom - el.offsetHeight)}px`);
  }, [um]);

  const collapsed = () => progress() < 0.5;

  /** Menu tab con của icon `el`, cạnh mép ngoài của tấm. */
  const openFly = (el: HTMLElement, key: string) => {
    const r = el.getBoundingClientRect();
    const edge = (asideRef.current?.getBoundingClientRect().right ?? r.right) + 10;
    const row = window.matchMedia("(pointer: coarse)").matches ? 44 : 34; // khớp chiều cao hàng ở globals.css
    const h = (MODULES.find((x) => x.key === key)?.tabs.length ?? 0) * row + 42;
    clearTimeout(flyTimer.current);
    setTip((v) => ({ ...v, on: false }));
    setFly({ key, x: edge, y: Math.max(12, Math.min(r.top - 8, window.innerHeight - h - 12)), on: true });
  };
  const byTouch = (e: React.PointerEvent | React.FocusEvent) => ("pointerType" in e ? e.pointerType !== "mouse" : touch.current);

  // Cảm ứng: chạm icon có tab con thì mở menu thay vì chuyển trang; chạm lại thì đóng.
  // `detail` = 0 là Enter từ bàn phím: vẫn chuyển trang như cũ.
  const onTap = (e: React.MouseEvent) => {
    if (!touch.current || e.detail === 0 || !collapsed()) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-fly]");
    if (!el?.dataset.fly) return;
    e.preventDefault();
    if (fly.on && fly.key === el.dataset.fly) hideFloats();
    else openFly(el, el.dataset.fly);
  };

  const onOver = (e: React.PointerEvent | React.FocusEvent) => {
    if (byTouch(e)) return;
    if (collapsed()) {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
      if (el) {
        if (e.type === "focus" && !el.matches(":focus-visible")) return;
        const r = el.getBoundingClientRect();
        // Bám MÉP NGOÀI của tấm (không phải mép icon): tính từ icon thì menu đè lên mép sidebar.
        const edge = (asideRef.current?.getBoundingClientRect().right ?? r.right) + 10;
        clearTimeout(flyTimer.current);
        const key = el.dataset.fly;
        if (key) openFly(el, key);
        else {
          setFly((v) => ({ ...v, on: false }));
          setTip({ label: el.dataset.tip ?? "", x: edge, y: r.top + (r.height - 34) / 2, on: true });
        }
        return;
      }
    }
  };
  const onOut = (e: React.PointerEvent | React.FocusEvent) => {
    if (byTouch(e)) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el) return;
    setTip((v) => ({ ...v, on: false }));
    if (el.dataset.fly) flySoon();
  };
  const flySoon = () => {
    clearTimeout(flyTimer.current);
    flyTimer.current = setTimeout(() => setFly((v) => ({ ...v, on: false })), 160);
  };

  const openUm = (btn: HTMLElement) => {
    hideFloats();
    const a = asideRef.current?.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    setUm((v) => ({ on: !v.on, x: (a?.right ?? 0) + 12, bottom: b.bottom }));
  };

  const logout = async () => {
    setUm((v) => ({ ...v, on: false }));
    await createClient().auth.signOut();
    router.push("/login");
  };

  const flyModule = MODULES.find((m) => m.key === fly.key);

  return (
    <>
      <aside
        ref={asideRef}
        className="c-sb"
        data-open={open ? "" : undefined}
        aria-label={t("Navigation", "Điều hướng")}
        onClickCapture={onTap}
        onPointerOver={onOver}
        onPointerOut={onOut}
        onFocusCapture={onOver}
        onBlurCapture={onOut}
      >
        <button
          type="button"
          className="c-sbtog"
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? t("Collapse sidebar", "Thu gọn thanh bên") : t("Expand sidebar", "Mở rộng thanh bên")}
          title={t("Collapse / expand the sidebar", "Thu/mở thanh bên")}
        >
          <ChevronRight aria-hidden />
        </button>
        <div className="c-sbin">
          <Link href="/" className="c-sbrand" aria-label="Crucible">
            <Logo size={22} />
            <b>Crucible</b>
          </Link>
          <button type="button" className="c-sq" data-tip={t("Search", "Tìm kiếm")} onClick={() => openPalette()} aria-label={t("Search (⌘K)", "Tìm kiếm (⌘K)")}>
            <Search aria-hidden />
            <span>{t("Search", "Tìm kiếm")}</span>
            <kbd>⌘K</kbd>
          </button>

          <nav ref={navRef} onScroll={hideFloats} className={`c-sbnav ${ov ? "c-sbfade" : ""}`} aria-label={t("Spaces", "Không gian")}>
            <div ref={navInRef}>
              <div className="c-gh">{t("Spaces", "Không gian")}</div>
              {MODULES.map((m) => (
                <Group
                  key={m.key}
                  m={m}
                  active={current?.key === m.key}
                  exp={expKey === m.key}
                  onToggle={() => setManual({ from: current?.key ?? null, key: expKey === m.key ? null : m.key })}
                  pathname={pathname}
                  tabParam={tabParam}
                />
              ))}
            </div>
          </nav>

          <div className="c-sbbot">
            <ContextCard />
            <button
              type="button"
              className="c-sbf"
              data-um
              data-tip={t(`${name} · Settings, sign out`, `${name} · Cài đặt, đăng xuất`)}
              aria-haspopup="menu"
              aria-expanded={um.on}
              aria-label={t(`Account of ${name}`, `Tài khoản của ${name}`)}
              onClick={(e) => openUm(e.currentTarget)}
            >
              <span className="c-avatar" aria-hidden>{name.charAt(0).toUpperCase()}</span>
              <span className="c-sbwho">
                <b>{name}</b>
                <small>{mail}</small>
              </span>
              <ChevronsUpDown className="c-ud" aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      <div className={`c-tip ${tip.on ? "on" : ""}`} role="tooltip" style={{ "--tx": `${tip.x}px`, "--ty": `${tip.y}px` } as React.CSSProperties}>
        {tip.label}
      </div>

      <div
        ref={flyRef}
        className={`c-fly ${fly.on ? "on" : ""}`}
        role="menu"
        aria-label={flyModule ? t(flyModule.en, flyModule.vi) : undefined}
        style={{ "--tx": `${fly.x}px`, "--ty": `${fly.y}px` } as React.CSSProperties}
        onPointerEnter={() => clearTimeout(flyTimer.current)}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") flySoon(); }}
      >
        {flyModule && (
          <>
            <h4>{t(flyModule.en, flyModule.vi)}</h4>
            {flyModule.tabs.map((tab, i) => (
              <Link
                key={tab.href}
                href={tab.href}
                scroll={false}
                role="menuitem"
                tabIndex={fly.on ? 0 : -1}
                className={isTabActive(tab, pathname, tabParam, i === 0) && current?.key === flyModule.key ? "on" : ""}
                onClick={() => setFly((v) => ({ ...v, on: false }))}
              >
                {t(tab.en, tab.vi)}
              </Link>
            ))}
          </>
        )}
      </div>

      <div
        ref={umRef}
        data-um
        className={`c-fly ${um.on ? "on" : ""}`}
        role="menu"
        aria-label={t("Account", "Tài khoản")}
        style={{ "--tx": `${um.x}px` } as React.CSSProperties}
      >
        <h4>{name} · {mail}</h4>
        <Link href="/settings" role="menuitem" tabIndex={um.on ? 0 : -1} onClick={() => setUm((v) => ({ ...v, on: false }))}>
          <Settings aria-hidden />
          {t("Settings", "Cài đặt")}
        </Link>
        <button type="button" role="menuitem" tabIndex={um.on ? 0 : -1} onClick={() => setLanguage(language === "en" ? "vi" : "en")}>
          <Languages aria-hidden />
          {t("Language", "Ngôn ngữ")}: {language.toUpperCase()}
        </button>
        <i className="c-mdiv" />
        <button type="button" role="menuitem" tabIndex={um.on ? 0 : -1} className="out" onClick={logout}>
          <LogOut aria-hidden />
          {t("Sign out", "Đăng xuất")}
        </button>
      </div>
    </>
  );
}

/** Một function: hàng điều hướng + cây tab con (bung/thu bằng lò xo riêng). */
function Group({
  m, active, exp, onToggle, pathname, tabParam,
}: {
  m: ModuleDef;
  active: boolean;
  exp: boolean;
  onToggle: () => void;
  pathname: string;
  tabParam: string | null;
}) {
  const { t } = useLanguage();
  const treeRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const apply = (x: number) => treeRef.current?.style.setProperty("--tx", clamp(x, 0, 1.05).toFixed(4));
  const sp = useSpring(apply, "ui", 0, 0.002);
  const hasTree = m.tabs.length > 0;
  const Icon = m.icon;
  const label = t(m.en, m.vi);

  useLayoutEffect(() => {
    sp.setCallback(apply); // callback của `useSpring` chỉ gắn ở effect thường, sau layout effect này
    if (first.current) {
      first.current = false;
      sp.jump(exp ? 1 : 0);
    } else sp.to(exp ? 1 : 0);
  }, [exp, sp]);

  return (
    <div className="c-grp">
      <div className="c-nvw">
        <Link
          href={m.href}
          className={`c-nv ${active ? "on" : ""}`}
          data-tip={label}
          data-fly={hasTree ? m.key : undefined}
          aria-label={label}
          aria-current={active ? "page" : undefined}
        >
          <Icon aria-hidden />
          <span className="c-lb">{label}</span>
        </Link>
        {hasTree && (
          <button
            type="button"
            className={`c-chv ${exp ? "exp" : ""}`}
            onClick={onToggle}
            aria-expanded={exp}
            aria-controls={`c-tree-${m.key}`}
            aria-label={exp ? t(`Collapse ${m.en}`, `Thu ${m.vi}`) : t(`Expand ${m.en}`, `Mở ${m.vi}`)}
          >
            <ChevronRight aria-hidden />
          </button>
        )}
      </div>
      {hasTree && (
        <div ref={treeRef} id={`c-tree-${m.key}`} className="c-tree" role="group" aria-label={label} inert={!exp} style={{ "--n": m.tabs.length } as React.CSSProperties}>
          {m.tabs.map((tab, i) => {
            const on = active && isTabActive(tab, pathname, tabParam, i === 0);
            return (
              <Link key={tab.href} href={tab.href} scroll={false} className={`c-sbs ${on ? "on" : ""}`} aria-current={on ? "page" : undefined}>
                {t(tab.en, tab.vi)}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
