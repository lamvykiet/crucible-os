"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import Logo from "@/components/Logo";
import { useLanguage } from "@/lib/LanguageContext";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { t } = useLanguage();
  const router = useRouter();
  const supabase = createClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      // proxy.ts gắn ?redirectTo=<đích> khi chặn request chưa đăng nhập.
      // Đọc từ window thay vì useSearchParams() để khỏi phải bọc Suspense.
      // Chỉ nhận đường dẫn nội bộ — chặn open redirect sang tên miền ngoài.
      const redirectTo = new URLSearchParams(window.location.search).get("redirectTo");
      const safeTarget =
        redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/";
      router.push(safeTarget);
      router.refresh();
    }
  };

  return (
    // Ngoài khung vỏ (`MainLayoutWrapper` bọc `<main class="c-bg">`): nền mesh cố định do `.c-bg::before`
    // vẽ, nên KHÔNG đặt nền đặc ở đây — nền đặc che mất mesh. Một thẻ kính dày ở giữa, không có
    // nút giả (Đăng ký / Google / Quên mật khẩu trước đây không nối với gì).
    <div className="w-full min-h-screen flex items-center justify-center p-5 text-[var(--ink)]">
      <div className="c-thick w-full max-w-[420px] p-8 md:p-10">
        <div className="flex items-center gap-3 mb-10">
          <Logo size={18} />
          <span className="font-semibold text-[17px]">Crucible</span>
        </div>

        <h1 className="c-h1 mb-2">{t("Log in", "Đăng nhập")}</h1>
        <p className="text-[15px] leading-[22px] text-[var(--label2)] mb-8">
          {t("Your notes and reports, in one place.", "Sổ ghi chép và báo cáo của riêng bạn.")}
        </p>

        {error && (
          <div className="c-alert c-alert-error mb-4" role="alert">
            <AlertCircle size={16} className="icon" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div className="c-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="c-input"
              required
            />
          </div>
          <div className="c-field">
            <label htmlFor="login-password">{t("Password", "Mật khẩu")}</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="c-input"
              required
            />
          </div>
          <button type="submit" disabled={loading} className="c-btn c-btn-primary w-full mt-2">
            {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
            {t("Log in", "Đăng nhập")}
          </button>
        </form>
      </div>
    </div>
  );
}
