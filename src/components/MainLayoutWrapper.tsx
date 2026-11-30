"use client";

import { Suspense, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import MobileTopBar from "@/components/MobileTopBar";
import ModuleTabs from "@/components/ModuleTabs";
import TabBar from "@/components/TabBar";
import QuickMenu, { QuickFab } from "@/components/QuickMenu";
import CommandPalette from "@/components/CommandPalette";
import { QuickActionsProvider, useQuickActions } from "@/components/QuickActions";
import { ShellUiProvider } from "@/components/ShellUi";
import { SidebarProvider, useSidebarController } from "@/components/SidebarState";
import { ActionsSlotProvider, SceneSlotProvider } from "@/components/Scene";

/**
 * Khung ngoài của ứng dụng — hệ Apple Glass (quyết định 30/11/2026, nguồn:
 * `thiet-ke/apple-glass/demo.html`; kế hoạch `docs/apple-glass-vao-code.md`, giai đoạn
 * P2). Mọi thứ nằm thẳng trên nền mesh đậm cố định (`.c-shell::before`).
 *
 *   máy tính  : `Sidebar` kính nổi (264 ⇄ 76px, lò xo; nội dung dịch lề theo) ·
 *               `TopBar` (tiêu đề serif · tìm ⌘K · sáng/tối · chuông · viên ngày) ·
 *               nút "+" nổi `QuickFab`
 *   điện thoại: `MobileTopBar` (nút kính + tiêu đề lớn thu nhỏ khi cuộn) · dải tab con ·
 *               `TabBar` kính nổi 5 mục + nút "+" tròn
 *   cả hai    : bảng lệnh ⌘K (`CommandPalette`, ghi nhanh bằng câu) · menu "+"
 *               (`QuickMenu`) · `.c-scene` (trang tự đặt qua `<SceneHero>`) ·
 *               `<main class="c-main">`
 *
 * Đệm, bề rộng khung và nhịp dọc do `.c-top/.c-datebar/.c-fbar/.c-scene/.c-main` trong
 * globals.css quy định, không đặt bằng utility ở đây — để mọi trang cùng nhịp. Không có
 * `z-index` trên `.c-main` (xem globals.css). `QuickDock` đã gỡ khỏi khung (file giữ lại,
 * không render).
 *
 * `<main key={version}>`: sau khi menu "+" / hàng đợi ghi xong một giao dịch, trang
 * đang mở được dựng lại để tải số liệu mới.
 */
export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // `/video-share` là form mở từ nút Chia sẻ của TikTok, hiện trong khung web
  // nhỏ của Shortcut — không có chỗ, cũng không có phiên đăng nhập, cho thanh
  // điều hướng.
  if (pathname === "/login" || pathname === "/video-share") {
    return <main className="c-bg min-h-screen w-full">{children}</main>;
  }

  return (
    <QuickActionsProvider>
      <ShellUiProvider>
        <Shell>{children}</Shell>
      </ShellUiProvider>
    </QuickActionsProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { version } = useQuickActions();
  const shellRef = useRef<HTMLDivElement>(null);
  const sidebar = useSidebarController(shellRef);
  const [scene, setScene] = useState<HTMLDivElement | null>(null);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);

  return (
    <SidebarProvider value={sidebar}>
      <ActionsSlotProvider value={actions}>
        <SceneSlotProvider value={scene}>
          <div className="c-shell" ref={shellRef}>
            <Suspense>
              <Sidebar />
            </Suspense>
            <MobileTopBar />
            <TopBar />
            <Suspense>
              <ModuleTabs actionsRef={setActions} />
            </Suspense>
            <div className="c-scene">
              <div className="c-scene-inner" ref={setScene} />
            </div>
            <main className="c-main" key={version}>
              {children}
            </main>
            <QuickFab />
            <TabBar />
            <QuickMenu />
            <CommandPalette />
          </div>
        </SceneSlotProvider>
      </ActionsSlotProvider>
    </SidebarProvider>
  );
}
