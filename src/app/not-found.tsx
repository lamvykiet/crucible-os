import Link from "next/link";
import { Compass } from "lucide-react";
import GlassIcon from "@/components/GlassIcon";

/**
 * 404 trong khung vỏ (Apple Glass): một thẻ kính giữa trang, tiêu đề serif nghiêng, một nút về
 * Tổng quan. Chữ cứng tiếng Việt vì file này là server component (không có hook ngôn ngữ).
 */
export default function NotFound() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] px-2">
      <section className="c-glass c-gcard items-center gap-5 text-center max-w-md w-full py-10">
        <GlassIcon icon={Compass} tone="habit" size={44} />
        <div>
          <h2 className="c-h1">Không tìm thấy trang</h2>
          <p className="c-card-body mt-3">Đường dẫn này không tồn tại hoặc đã bị di chuyển.</p>
        </div>
        <Link href="/" className="c-btn c-btn-primary">
          Về Tổng quan
        </Link>
      </section>
    </div>
  );
}
