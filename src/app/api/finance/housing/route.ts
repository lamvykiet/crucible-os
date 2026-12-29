export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { BILL_SOURCES, toBills, type BillSource } from "@/lib/housing";

// Các phiếu nhà ở kèm dòng hàng, mọi năm, cho mục "Nhà ở" của tab Chi tiêu. CHỈ ĐỌC.
// Khớp nhóm bằng chuỗi như mọi chỗ khác; thêm nhóm phụ để đổi tên "Housing" không làm mất điện nước.
export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const txs = await prisma.transaction.findMany({
      where: {
        userId: user.id,
        type: { in: ["Expense", "Refund"] },
        source: { not: "debt" },
        OR: [{ categoryGroup: "Housing" }, { subGroup: { in: ["Electricity", "Water", "Management Fee"] } }],
      },
      orderBy: { date: "asc" },
      select: {
        id: true, date: true, type: true, supplier: true, categoryGroup: true, subGroup: true, totalAmount: true,
        items: { select: { productName: true, quantity: true, unitPrice: true, totalPrice: true } },
      },
    });
    const bills = toBills(txs);
    // Phiếu gần nhất của mỗi loại, để mở sẵn form khi ghi bù phiếu còn thiếu.
    const latest: Partial<Record<BillSource, object>> = {};
    for (const s of BILL_SOURCES) {
      const id = bills.findLast((b) => b.source === s)?.id;
      const tx = id && txs.find((x) => x.id === id);
      if (tx) latest[s] = { day: tx.date.getUTCDate(), supplier: tx.supplier, categoryGroup: tx.categoryGroup, subGroup: tx.subGroup, items: tx.items };
    }
    return NextResponse.json({ success: true, data: { bills, latest } });
  } catch (error) {
    console.error("Housing GET error:", error);
    return NextResponse.json({ success: false, error: "Không đọc được chi phí nhà ở" }, { status: 500 });
  }
}
