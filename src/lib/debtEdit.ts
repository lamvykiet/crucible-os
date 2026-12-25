// Luật thêm, sửa, tất toán, mở lại một khoản nợ. Thuần hàm, không import prisma, để
// kiểm được bằng node (scripts/test-debt-edit.mjs).
//
// Khoản CÓ LỊCH TRẢ thì dư nợ, số trả mỗi tháng và lãi suất suy ra từ lịch
// (`debtSummary`). Cho sửa tay ở đây là lần chốt kỳ kế tiếp ghi đè mất, nên form
// chỉ nhận tên và loại; số tiền thì sửa trong lịch.
//
// TẤT TOÁN chỉ đổi trạng thái và đặt ngày kết thúc (`dueDate`), giữ nguyên lịch và
// dư nợ để còn mở lại được. Vì thế nơi nào cộng nợ cũng phải hỏi `isSettled` trước.

export interface DebtFields {
  name: string; type: string; startDate: Date; dueDate: Date | null;
  principal: number; remaining: number; monthlyPayment: number; interestRate: number;
}
export type Parsed<T> = { data: T; error?: undefined } | { data?: undefined; error: string };

/** Cột tiền trong DB là Int 32 bit. */
export const MAX_AMOUNT = 2_147_483_647;

export const isSettled = (d: { status: string }) => d.status !== "active";

export function dayOf(v: unknown): Date | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  // "2026-02-31" lọt qua mẫu chữ nhưng không phải một ngày có thật.
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}

function nameAndType(body: Record<string, unknown>): Parsed<Pick<DebtFields, "name" | "type">> {
  const name = String(body.name ?? "").trim().slice(0, 200);
  const type = String(body.type ?? "").trim().slice(0, 60);
  if (!name) return { error: "Vui lòng nhập tên khoản nợ" };
  if (!type) return { error: "Vui lòng chọn loại khoản nợ" };
  return { data: { name, type } };
}

export function parseDebt(body: Record<string, unknown>, hasSchedule: false): Parsed<DebtFields>;
export function parseDebt(body: Record<string, unknown>, hasSchedule: boolean): Parsed<Partial<DebtFields>>;
export function parseDebt(body: Record<string, unknown>, hasSchedule: boolean): Parsed<Partial<DebtFields>> {
  const base = nameAndType(body);
  if (base.data === undefined || hasSchedule) return base;

  const startDate = dayOf(body.startDate);
  if (!startDate) return { error: "Ngày vay không hợp lệ" };
  const dueDate = dayOf(body.dueDate);
  if (body.dueDate && !dueDate) return { error: "Ngày đáo hạn không hợp lệ" };
  if (dueDate && dueDate < startDate) return { error: "Ngày đáo hạn phải sau ngày vay" };

  const amount = (v: unknown) => (v === "" || v === null || v === undefined ? NaN : Math.round(Number(v)));
  const principal = amount(body.principal);
  if (!(principal > 0)) return { error: "Vui lòng nhập số tiền gốc hợp lệ" };
  const remaining = body.remaining === undefined || body.remaining === null || body.remaining === "" ? principal : amount(body.remaining);
  const monthlyPayment = body.monthlyPayment === undefined || body.monthlyPayment === null || body.monthlyPayment === "" ? 0 : amount(body.monthlyPayment);
  if (!(remaining >= 0) || !(monthlyPayment >= 0)) return { error: "Số tiền không được âm" };
  if (remaining > principal) return { error: "Dư nợ hiện tại không thể lớn hơn tiền gốc ban đầu" };
  if (Math.max(principal, monthlyPayment) > MAX_AMOUNT) return { error: "Số tiền quá lớn, tối đa khoảng 2,1 tỷ cho một khoản" };
  const interestRate = Number(body.interestRate ?? 0);
  if (!(interestRate >= 0 && interestRate <= 100)) return { error: "Lãi suất phải nằm giữa 0 và 100" };

  return { data: { ...base.data, startDate, dueDate, principal, remaining, monthlyPayment, interestRate } };
}

/**
 * Trạng thái sau khi sửa lịch. Khoản đã tất toán sớm vẫn còn kỳ tạm tính, nên suy
 * thẳng từ lịch là nó tự sống lại; chỉ bỏ chốt một kỳ mới mở lại khoản nợ.
 */
export const statusAfterSchedule = (before: string, summary: string, reopenedPeriod: boolean) =>
  before !== "active" && !reopenedPeriod ? before : summary;
