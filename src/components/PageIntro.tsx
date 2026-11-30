"use client";

import type { ReactNode } from "react";
import { SceneHero } from "@/components/Scene";

/**
 * Đầu trang của hệ Apple Glass cho các tab con (Tài chính › Ngân sách, Thói quen ›
 * Báo cáo, Cài đặt…): CÂU KẾT LUẬN tính từ số liệu (chỗ cần nhấn thì bọc `<b>`), nhãn
 * kỳ nhỏ phía trên và khe `aside` bên phải (chọn tháng, nút). Chỉ ba thứ đó.
 *
 * KHÔNG vẽ tiêu đề lớn: tên function + tab con đã nằm ở thanh công cụ (serif nghiêng,
 * `TopBar`, "Tài chính · Ngân sách"); vẽ thêm một "Ngân sách" cỡ 44px ngay dưới là lặp.
 * `title` vẫn là tên trang cho trình đọc màn hình (`h1.sr-only`).
 * `kicker` bị bỏ khi đã có `aside` (aside thường là chính ô chọn kỳ — lặp lại kỳ là thừa).
 * Không có gì để nói (không lede, không aside) thì không vẽ gì — khe ẩn hẳn.
 *
 * Vẽ vào khe `<SceneHero>` của `MainLayoutWrapper` (dưới dải tab).
 */
export default function PageIntro({
  title,
  kicker,
  lede,
  aside,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  lede?: ReactNode;
  aside?: ReactNode;
}) {
  const showKicker = kicker && !aside;
  return (
    <SceneHero>
      <h1 className="sr-only">{title}</h1>
      {(showKicker || lede || aside) && (
        <div className="c-intro">
          <div className="c-hello">
            {showKicker && <p className="c-kicker">{kicker}</p>}
            {lede && <p className="c-hello-title">{lede}</p>}
          </div>
          {aside && <div className="c-intro-aside">{aside}</div>}
        </div>
      )}
    </SceneHero>
  );
}
