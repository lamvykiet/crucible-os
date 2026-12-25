export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { toLedger } from "@/lib/exploreLedger";

// Sổ thu chi rút gọn, mọi năm, cho Tổng quan / Thu nhập / Chi tiêu. CHỈ ĐỌC.
// Không gộp gì ở đây: mọi lát cắt tính ở trình duyệt bằng `src/lib/explore.ts`.
export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const [txs, accounts] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId: user.id },
        orderBy: { date: "desc" },
        select: {
          id: true, date: true, type: true, supplier: true, totalAmount: true,
          categoryGroup: true, subGroup: true, source: true, accountId: true,
          allocations: { select: { amount: true, project: { select: { name: true } } } },
        },
      }),
      // Cả tài khoản đã đóng: giao dịch cũ vẫn thuộc về nó và phải có tên.
      prisma.account.findMany({ where: { userId: user.id }, select: { id: true, name: true, last4: true } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        rows: toLedger(txs),
        accounts: Object.fromEntries(accounts.map((a) => [a.id, a.last4 ? `${a.name} ···${a.last4}` : a.name])),
      },
    });
  } catch (error) {
    console.error("Explore GET error:", error);
    return NextResponse.json({ success: false, error: "Không đọc được sổ thu chi" }, { status: 500 });
  }
}
