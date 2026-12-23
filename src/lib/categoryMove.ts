import type { Prisma } from "@prisma/client";
import { moveBudgets } from "@/lib/budgetsServer";

// Dời dữ liệu khi đổi tên hoặc gộp danh mục — dùng chung cho hai route, để không
// có bảng nào được nhớ ở nơi này mà quên ở nơi kia.
//
// Hai ràng buộc từng bị thiếu:
//   1. `userId` ở Vendor và ClassificationRule: đổi tên của người này là đổi luôn
//      của người khác trong cùng cơ sở dữ liệu.
//   2. Loại thu / chi: "Other" thu và "Other" chi là HAI nhóm trùng tên. Đổi tên
//      nhóm chi mà không lọc thì khoản thu "Other" cũng chạy theo.
// Danh mục con cũng vậy: "Khác" của Ăn uống không phải "Khác" của Đi lại.

const INCOME = { equals: "Income", mode: "insensitive" as const };
export const isIncomeKind = (kind: string) => kind === "income_group";

/** Giao dịch và bản nháp thuộc đúng loại của danh mục. */
export function typeScope(kind: string) {
  return isIncomeKind(kind) ? { type: INCOME } : { NOT: { type: INCOME } };
}

/** Quy tắc không ghi loại thì mặc định là chi. */
export function ruleScope(kind: string) {
  return isIncomeKind(kind)
    ? { transactionType: INCOME }
    : { OR: [{ transactionType: null }, { NOT: { transactionType: INCOME } }] };
}

export async function moveGroup(
  tx: Prisma.TransactionClient,
  a: { userId: string; kind: string; from: string; into: string }
) {
  const { userId, kind, from, into } = a;
  const where = { userId, categoryGroup: from, ...typeScope(kind) };
  const data = { categoryGroup: into };
  const transactions = (await tx.transaction.updateMany({ where, data })).count;
  // Hoá đơn quét đang chờ duyệt cũng giữ tên nhóm; bỏ qua thì bản nháp mở ra với ô
  // nhóm trỏ tới một danh mục không còn tồn tại.
  const drafts = (await tx.draftReceipt.updateMany({ where, data })).count;
  // Ngân sách có ràng buộc duy nhất nên phải cộng dồn, không `updateMany` được.
  const budgets = await moveBudgets(tx, userId, kind, from, into);
  // Nhóm mặc định của nhà cung cấp chỉ dùng khi ghi khoản CHI.
  const vendors = isIncomeKind(kind)
    ? 0
    : (await tx.vendor.updateMany({
        where: { userId, defaultCategoryGroup: from },
        data: { defaultCategoryGroup: into },
      })).count;
  const rules = (await tx.classificationRule.updateMany({
    where: { userId, categoryGroup: from, ...ruleScope(kind) },
    data,
  })).count;
  return { transactions, drafts, budgets, vendors, rules };
}

/** `group`: tên nhóm cha. */
export async function moveSubGroup(
  tx: Prisma.TransactionClient,
  a: { userId: string; kind: string; group: string; from: string; into: string }
) {
  const { userId, kind, group, from, into } = a;
  const where = { userId, categoryGroup: group, subGroup: from, ...typeScope(kind) };
  const data = { subGroup: into };
  const transactions = (await tx.transaction.updateMany({ where, data })).count;
  const drafts = (await tx.draftReceipt.updateMany({ where, data })).count;
  // Quy tắc đã học còn giữ tên cũ thì lần quét sau lại điền tên cũ vào.
  const rules = (await tx.classificationRule.updateMany({
    where: { userId, categoryGroup: group, subGroup: from, ...ruleScope(kind) },
    data,
  })).count;
  return { transactions, drafts, rules };
}
