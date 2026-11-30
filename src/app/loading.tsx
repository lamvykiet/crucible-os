import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] gap-3 text-[var(--label2)]" role="status">
      <Loader2 size={22} className="animate-spin" aria-hidden />
      <span className="text-[15px] font-semibold">Đang tải…</span>
    </div>
  );
}
