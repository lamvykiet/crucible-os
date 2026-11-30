"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import Inventory from "@/components/learning/Inventory";
import { useLanguage } from "@/lib/LanguageContext";

/**
 * `useSearchParams` bên trong Inventory buộc phần cây dưới nó phải render ở
 * trình duyệt. Không bọc Suspense thì Next 16 báo lỗi lúc build.
 */
export default function Page() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto pb-24 space-y-6">
      <h1 className="sr-only">{t("Card inventory", "Kho thẻ")}</h1>
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-[40vh] text-[var(--color-text-muted)]">
            <Loader2 size={22} className="animate-spin" />
          </div>
        }
      >
        <Inventory />
      </Suspense>
    </div>
  );
}
