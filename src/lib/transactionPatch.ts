// Phần tiền và nguồn gốc của một giao dịch khi SỬA (PUT /api/finance/transaction).
//
// Luật: trường nào body KHÔNG gửi thì giữ nguyên giá trị đang có. Trước 24/12/2026
// route tự điền `source = "manual"` và thuế / phí / giảm giá = 0 khi thiếu khoá,
// mà form sửa thì không gửi bốn trường đó. Hệ quả: sửa mỗi ghi chú của một kỳ trả
// nợ là dòng ấy thôi mang `source = "debt"`, và dashboard mất phần trả gốc khỏi
// "tiền ra" của tháng.
//
// Thuần hàm, không import prisma, để kiểm bằng node.

export interface MoneyParts {
  source: string;
  subtotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  totalAmount: number;
}

const num = (v: unknown) => Number(v) || 0;

export function patchMoneyParts(
  existing: MoneyParts,
  body: Record<string, unknown>,
  totalAmount: number
): MoneyParts {
  const keep = (k: "tax" | "serviceCharge" | "discount") =>
    body[k] !== undefined ? num(body[k]) : existing[k];
  const tax = keep("tax");
  const serviceCharge = keep("serviceCharge");
  const discount = keep("discount");
  // Tổng đổi mà không ai nói tạm tính mới là bao nhiêu: suy ngược từ tổng, để
  // tạm tính + thuế + phí − giảm giá luôn ra đúng tổng.
  const subtotal =
    body.subtotal !== undefined
      ? num(body.subtotal)
      : totalAmount === existing.totalAmount
        ? existing.subtotal
        : totalAmount - tax - serviceCharge + discount;
  const source = typeof body.source === "string" && body.source ? body.source : existing.source;
  return { source, subtotal, tax, serviceCharge, discount, totalAmount };
}
