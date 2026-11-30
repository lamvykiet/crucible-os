"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Error boundary cho toàn bộ cây route.
 *
 * Trước đây không route nào có file này, nên bất kỳ lỗi render nào cũng đẩy
 * người dùng vào màn hình lỗi mặc định của Next — không có ngữ cảnh, không có
 * cách nào thử lại ngoài F5.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Route error:", error);
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[60vh] px-2">
      <section className="c-glass c-gcard items-center gap-5 text-center max-w-md w-full py-10">
        <span className="c-tile lg" style={{ ["--tc" as string]: "var(--bad)" }} aria-hidden>
          <AlertTriangle />
        </span>
        <div>
          <h2 className="c-h1">Đã xảy ra lỗi</h2>
          <p className="c-card-body mt-3">{error.message || "Không rõ nguyên nhân."}</p>
          {error.digest && (
            <p className="c-help mt-2 font-mono">Mã lỗi: {error.digest}</p>
          )}
        </div>
        <button onClick={reset} className="c-btn c-btn-primary flex items-center gap-2">
          <RotateCcw size={16} /> Thử lại
        </button>
      </section>
    </div>
  );
}
