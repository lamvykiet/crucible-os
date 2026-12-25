"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

/** Mục thu gọn cuối tab. Nội dung chỉ dựng (và chỉ tải số liệu) khi mở lần đầu. */
export default function More({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  return (
    <details className="fx-more" onToggle={(e) => { if (e.currentTarget.open) setSeen(true); }}>
      <summary><ChevronRight size={20} aria-hidden /><div><b>{title}</b><span>{note}</span></div></summary>
      {seen && <div>{children}</div>}
    </details>
  );
}
