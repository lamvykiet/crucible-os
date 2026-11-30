"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { clamp, useSpring } from "@/lib/spring";

/**
 * Trạng thái thu/mở của Sidebar (demo `SB`): MỘT lò xo tiến độ `p` (0 = thu 76px,
 * 1 = mở 264px), ngắt được giữa chừng. Lò xo ghi `--pc` (tiến độ) và `--lo` (độ rõ
 * của nhãn) thẳng lên `.c-shell` — không setState mỗi khung — nên Sidebar, thẻ
 * ngữ cảnh và cả `padding-left` của khung nội dung cùng chạy theo một nhịp.
 *
 * Nhớ trong localStorage (`crucible.sidebar.open`, try/catch). Lần đầu chưa có gì
 * nhớ thì mở nếu màn ≥ 1100px, thu nếu hẹp hơn (tablet ngang: tấm 264px ăn mất
 * một nửa nội dung).
 */
const KEY = "crucible.sidebar.open";

export interface SidebarCtl {
  /** Đích hiện tại (true = mở). Dùng cho aria và `inert`, không phải tiến độ từng khung. */
  open: boolean;
  setOpen: (o: boolean) => void;
  /** Tiến độ hiện tại 0..1 (đọc tại thời điểm gọi, không gây render). */
  progress: () => number;
}

const Ctx = createContext<SidebarCtl | null>(null);
export const SidebarProvider = Ctx.Provider;

export function useSidebar(): SidebarCtl {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSidebar ngoài SidebarProvider");
  return v;
}

export function useSidebarController(shell: RefObject<HTMLElement | null>): SidebarCtl {
  const [open, setOpenState] = useState(true);
  const apply = (p: number) => {
    const el = shell.current;
    if (!el) return;
    el.style.setProperty("--pc", clamp(p).toFixed(4));
    el.style.setProperty("--lo", clamp((p - 0.45) * 2.2).toFixed(3));
  };
  const sp = useSpring(apply, "move", 1, 0.001);

  // Đọc trạng thái đã nhớ TRƯỚC khi vẽ, để không nháy từ mở sang thu.
  useLayoutEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(KEY);
    } catch {
      // Trình duyệt chặn lưu trữ: dùng mặc định theo bề ngang.
    }
    const o = saved === "1" ? true : saved === "0" ? false : window.innerWidth >= 1100;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenState(o);
    sp.setCallback(apply); // `useSpring` gắn callback ở effect thường — sau layout effect này
    sp.jump(o ? 1 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const setOpen = useCallback(
    (o: boolean) => {
      setOpenState(o);
      sp.to(o ? 1 : 0);
      try {
        window.localStorage.setItem(KEY, o ? "1" : "0");
      } catch {
        // Không nhớ được thì thôi, vẫn thu/mở được.
      }
    },
    [sp],
  );

  const progress = useCallback(() => sp.x, [sp]);
  return useMemo(() => ({ open, setOpen, progress }), [open, setOpen, progress]);
}
