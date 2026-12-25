type T = (en: string, vi: string) => string;

/** Ghi một thay đổi của khoản nợ. Trả về câu lỗi để hiện ra, hoặc `null` khi đã xong. */
export async function sendDebt(method: "POST" | "PUT" | "DELETE", body: Record<string, unknown>, t: T): Promise<string | null> {
  try {
    const res = method === "DELETE"
      ? await fetch(`/api/finance/debts?id=${encodeURIComponent(String(body.id))}`, { method })
      : await fetch("/api/finance/debts", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) return null;
    // Lỗi 5xx chỉ mang chữ "Server Error", không giúp gì cho người đọc.
    return (res.status < 500 && json?.error) || t("The server could not save this. Nothing was changed, try again.", "Máy chủ chưa lưu được. Chưa có gì thay đổi, hãy thử lại.");
  } catch {
    return t("Cannot reach the server", "Không thể kết nối đến máy chủ");
  }
}
