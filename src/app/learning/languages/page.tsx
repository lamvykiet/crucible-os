import { Lexend, Nunito } from "next/font/google";
import LanguagesManager from "@/components/learning/LanguagesManager";

// Cùng ngoại lệ phông của khu ngôn ngữ như `languages/[id]/layout.tsx` (Lexend + Nunito,
// chủ dự án chốt 30/11/2026). Trang danh sách nằm NGOÀI layout `[id]` nên tự nạp ở đây.
const lexend = Lexend({ subsets: ["vietnamese", "latin"], variable: "--font-lexend-src", display: "swap" });
const nunito = Nunito({ subsets: ["vietnamese", "latin"], variable: "--font-nunito-src", display: "swap" });

/** Chọn và quản lý các thứ tiếng đang học. `.lang` không có contain/transform nên modal `fixed` vẫn phủ cả màn. */
export default function LanguagesPage() {
  return (
    <div className={`lang ${lexend.variable} ${nunito.variable}`}>
      <div className="pb-24">
        <LanguagesManager />
      </div>
    </div>
  );
}
