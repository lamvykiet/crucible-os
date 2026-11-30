"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { SPR, clamp, useSpring } from "@/lib/spring";

/**
 * Trạng thái giao diện dùng chung của vỏ: bảng lệnh ⌘K (mở từ ô tìm ở sidebar, nút
 * kính ở thanh công cụ, nút tìm ở điện thoại, phím ⌘K / Ctrl+K) và toast.
 *
 * Toast (demo `.toast`): kính dày trồi từ đáy bằng lò xo `TY`, tự tắt sau 2,6 s.
 * Reduced-motion: `to()` nhảy thẳng tới đích (độ mờ cũng vậy — toast chỉ hiện/ẩn).
 */
interface ShellUi {
  paletteOpen: boolean;
  paletteQuery: string;
  openPalette: (query?: string) => void;
  closePalette: () => void;
  /** Menu thao tác nhanh "+" (nút nổi ở máy tính, nút tròn cạnh tab bar ở điện thoại): một menu dùng chung. */
  plusOpen: boolean;
  togglePlus: () => void;
  closePlus: () => void;
  say: (message: string) => void;
}

const Ctx = createContext<ShellUi | null>(null);

export function useShellUi(): ShellUi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useShellUi ngoài ShellUiProvider");
  return v;
}

export function ShellUiProvider({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [plusOpen, setPlusOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ty = useSpring(
    (y) => {
      const el = toastRef.current;
      if (!el) return;
      el.style.setProperty("--ty", `${y}px`);
      el.style.setProperty("--to", clamp(1 - y / 40).toFixed(3));
    },
    "ui",
    40,
    0.2,
  );

  const openPalette = useCallback((q = "") => {
    setPaletteQuery(q);
    setPaletteOpen(true);
  }, []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const togglePlus = useCallback(() => setPlusOpen((v) => !v), []);
  const closePlus = useCallback(() => setPlusOpen(false), []);

  const say = useCallback(
    (message: string) => {
      clearTimeout(timer.current);
      setMsg(message);
      // Chờ toast được vẽ (hidden gỡ) rồi mới trồi lên.
      requestAnimationFrame(() => ty.to(0, SPR.open));
      timer.current = setTimeout(() => ty.to(40, { done: () => setMsg(null) }), 2600);
    },
    [ty],
  );

  // ⌘K / Ctrl+K: mở hoặc đóng bảng lệnh ở bất kỳ trang nào.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteQuery("");
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(timer.current);
    };
  }, []);

  const value = useMemo(
    () => ({ paletteOpen, paletteQuery, openPalette, closePalette, plusOpen, togglePlus, closePlus, say }),
    [paletteOpen, paletteQuery, openPalette, closePalette, plusOpen, togglePlus, closePlus, say],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div ref={toastRef} className="c-toast c-thick" role="status" aria-live="polite" hidden={msg === null}>
        <Check aria-hidden />
        <span>{msg}</span>
      </div>
    </Ctx.Provider>
  );
}
