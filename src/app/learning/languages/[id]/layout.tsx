import { Lexend, Nunito } from "next/font/google";
import QuickLookup from "@/components/learning/QuickLookup";

// Ngoại lệ có chủ ý của hệ Apple Glass (chủ dự án chốt 30/11/2026): khu ngôn ngữ
// dùng Lexend cho tiêu đề (800, tracking âm) và Nunito cho thân bài — giống
// aioenglish.com. Nạp ở đây, không ở layout gốc, để các trang khác không tải thừa.
// Subset `vietnamese` chỉ chứa phần dấu, chữ Latin cơ bản ở `latin` nên khai cả hai.
// Cả hai là font biến thiên: không khai `weight` thì có đủ 100–900.
const lexend = Lexend({ subsets: ["vietnamese", "latin"], variable: "--font-lexend-src", display: "swap" });
const nunito = Nunito({ subsets: ["vietnamese", "latin"], variable: "--font-nunito-src", display: "swap" });

/**
 * Khung chung của mọi màn trong một thứ tiếng: chữ + token khu ngôn ngữ
 * (`.lang` trong globals.css) và ô tra nhanh (bôi đen để tra — tự tắt ở thứ tiếng
 * không phải tiếng Anh).
 *
 * `.lang` KHÔNG có `contain`/`transform`: modal `fixed` bên trong vẫn phủ cả màn hình.
 */
export default async function LanguageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className={`lang ${lexend.variable} ${nunito.variable}`}>
      {children}
      <QuickLookup languageId={id} />
    </div>
  );
}
