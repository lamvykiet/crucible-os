export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

// Chi tiêu của một khoảng ngày đặt cạnh CÙNG KỲ THÁNG TRƯỚC, theo nhóm.
//
// Dùng cho khối "Hôm nay" và "Tuần này" ở đầu Tài chính (chủ dự án 07/12/2026):
// hôm nay 07/12 so với 07/11; tuần này từ thứ Hai tới hôm nay so với đúng những
// ngày đó lùi một tháng. So TỚI CÙNG NGÀY chứ không so nửa tuần với cả tuần —
// cùng lý do với WeekPanel.
//
// Lùi một tháng mà ngày không tồn tại (31/12 → 31/11) thì kẹp về ngày cuối tháng
// (30/11), không để Date.UTC cuộn sang tháng sau.
//
// Chi = Expense trừ Refund, như `topGroups` của api/finance/week. Thu nhập,
// chuyển khoản, trả gốc nợ không tính.

const DAY = 24 * 60 * 60 * 1000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function parse(iso: string): Date | null {
  const [y, m, d] = iso.split("-").map(Number);
  const at = new Date(Date.UTC(y, m - 1, d));
  return at.getUTCDate() === d && at.getUTCMonth() === m - 1 ? at : null;
}

function monthBack(at: Date): Date {
  const y = at.getUTCFullYear();
  const m = at.getUTCMonth() - 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(at.getUTCDate(), last)));
}

const key = (d: Date) => d.toISOString().slice(0, 10);

interface Row {
  date: Date;
  type: string;
  totalAmount: number;
  categoryGroup: string;
}

function sum(rows: Row[], from: Date, toExcl: Date) {
  const groups = new Map<string, number>();
  let total = 0;
  let count = 0;
  for (const r of rows) {
    if (r.date < from || r.date >= toExcl) continue;
    const ty = r.type?.trim().toLowerCase();
    const sign = ty === "expense" ? 1 : ty === "refund" ? -1 : 0;
    if (!sign) continue;
    const g = r.categoryGroup || "";
    groups.set(g, (groups.get(g) || 0) + sign * r.totalAmount);
    total += sign * r.totalAmount;
    if (sign > 0) count += 1;
  }
  return {
    total,
    count,
    groups: [...groups.entries()].map(([name, amount]) => ({ name, amount })).filter((g) => g.amount > 0),
  };
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const { searchParams } = new URL(req.url);
    const fromQ = searchParams.get("from") ?? "";
    const toQ = searchParams.get("to") ?? fromQ;
    const from = ISO.test(fromQ) ? parse(fromQ) : null;
    const to = ISO.test(toQ) ? parse(toQ) : null;
    if (!from || !to || to < from || to.getTime() - from.getTime() > 31 * DAY) {
      return NextResponse.json({ success: false, error: "Khoảng ngày không hợp lệ" }, { status: 400 });
    }

    const pFrom = monthBack(from);
    const pTo = monthBack(to);
    const rows = (await prisma.transaction.findMany({
      where: { userId: user.id, date: { gte: pFrom, lt: new Date(to.getTime() + DAY) } },
      select: { date: true, type: true, totalAmount: true, categoryGroup: true },
    })) as Row[];

    return NextResponse.json({
      success: true,
      data: {
        cur: { from: key(from), to: key(to), ...sum(rows, from, new Date(to.getTime() + DAY)) },
        prev: { from: key(pFrom), to: key(pTo), ...sum(rows, pFrom, new Date(pTo.getTime() + DAY)) },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lỗi không xác định";
    console.error("same-period error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
