"use client";

import Link from "next/link";

export interface LangCrumbItem {
  label: string;
  /** Không có href = mục hiện tại (không bấm được). */
  href?: string;
}

/**
 * Viên đường dẫn của khu ngôn ngữ (demo `.ln-crumb`): "Học tập › Tiếng Anh › Lộ trình".
 * Mục cuối là chỗ đang đứng nên không phải liên kết.
 */
export function LangCrumb({ items }: { items: LangCrumbItem[] }) {
  return (
    <nav className="ln-crumb" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={i} style={{ display: "contents" }}>
          {i > 0 && <i aria-hidden>›</i>}
          {it.href ? <Link href={it.href}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}
