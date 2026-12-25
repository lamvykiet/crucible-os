export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { dayOf, isSettled, parseDebt } from "@/lib/debtEdit";
import { debtSummary, type ScheduleRow } from "@/lib/debtSchedule";
import { DEBT_TX_SOURCE, debtTxIds } from "@/lib/debtTransactions";

interface DueEntry {
  id: string;
  name: string;
  type: string;
  day: number;
  amount: number;
  paid: boolean;
}

interface DebtEntry {
  id: string;
  name: string;
  outstanding: number;
  monthlyPayment: number;
  settled: boolean;
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const { searchParams } = new URL(req.url);
    const now = new Date();
    const requested = searchParams.get("month");
    const month = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : now.toISOString().slice(0, 7);
    const [yearStr, monthStr] = month.split("-");
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);

    if (!Number.isInteger(year) || !Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      return NextResponse.json({ success: false, error: "Invalid month format" }, { status: 400 });
    }

    const userId = user.id;

    // Kỳ đến hạn lấy từ LỊCH TRẢ NỢ của tháng đang xem. `Debt.dueDate` là một ngày cố
    // định trong đời khoản vay, dùng nó thì gần như tháng nào cũng ra "không có kỳ".
    const monthRows = await prisma.debtSchedule.findMany({
      where: {
        debt: { userId },
        // Khoản đã tất toán: kỳ đã trả vẫn hiện, kỳ còn lại trong lịch thì không ai phải trả nữa.
        OR: [{ status: "paid" }, { debt: { status: "active" } }],
        dueDate: { gte: new Date(Date.UTC(year, monthNum - 1, 1)), lt: new Date(Date.UTC(year, monthNum, 1)) },
      },
      orderBy: { dueDate: "asc" },
      select: { debtId: true, dueDate: true, payment: true, status: true, debt: { select: { name: true, type: true } } },
    });

    const debts = await prisma.debt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { schedule: true } },
        // Chỉ lấy kỳ chưa trả để đếm — không kéo cả 240 dòng về cho một thẻ tóm tắt.
        schedule: {
          where: { status: "projected" },
          orderBy: { period: "asc" },
          select: { period: true, dueDate: true, payment: true, interestRate: true },
        },
      },
    });

    let totalOutstanding = 0;
    let monthlyPayment = 0;
    let principalPaid = 0;
    let active = 0;
    let settled = 0;
    const dueThisMonth: DueEntry[] = monthRows.map((r) => ({
      id: r.debtId,
      name: r.debt.name,
      type: r.debt.type,
      day: r.dueDate.getUTCDate(),
      amount: r.payment,
      paid: r.status === "paid",
    }));
    const debtsList: DebtEntry[] = [];

    debts.forEach(d => {
      const done = isSettled(d);
      const remaining = done ? 0 : d.remaining;
      const schedule = done ? [] : d.schedule;
      totalOutstanding += remaining;
      if (!done) monthlyPayment += d.monthlyPayment;
      principalPaid += d.principal - remaining;

      if (done) settled++;
      else active++;

      // Khoản KHÔNG có lịch thì mới dùng ngày đến hạn ghi trên khoản nợ.
      if (d.dueDate && d.status === "active" && d._count.schedule === 0) {
        const dueDate = new Date(d.dueDate);
        if (dueDate.getUTCFullYear() === year && dueDate.getUTCMonth() === monthNum - 1) {
          dueThisMonth.push({
            id: d.id,
            name: d.name,
            type: d.type,
            day: dueDate.getUTCDate(),
            amount: d.monthlyPayment,
            paid: false,
          });
        }
      }

      debtsList.push({
        id: d.id,
        name: d.name,
        startDate: d.startDate.toISOString().split('T')[0],
        principal: d.principal,
        remaining,
        status: d.status,
        // Khoản có lịch thì form chỉ cho sửa tên và loại.
        locked: d._count.schedule > 0,
        // Dư nợ đang lưu, cho form sửa: `remaining` ở trên là 0 khi đã tất toán, lưu lại
        // số 0 đó là mở lại khoản nợ thì mất dư nợ.
        savedRemaining: d.remaining,
        monthlyPayment: d.monthlyPayment,
        interestRate: d.interestRate,
        dueDate: d.dueDate ? d.dueDate.toISOString().split('T')[0] : 'N/A',
        // Có lịch trả thì đếm số kỳ còn lại cho đúng. Công thức cũ lấy dư nợ
        // GỐC chia cho khoản trả GỒM CẢ LÃI nên luôn ra ít hơn thực tế — khoản
        // vay mua nhà ra 77 kỳ trong khi thật ra còn 164.
        remainingMonths: schedule.length > 0
          ? schedule.length
          : (d.monthlyPayment > 0 ? Math.ceil(remaining / d.monthlyPayment) : 0),
        hasSchedule: schedule.length > 0,
        nextPeriod: schedule.length > 0
          ? {
              period: schedule[0].period,
              dueDate: schedule[0].dueDate.toISOString().slice(0, 10),
              payment: schedule[0].payment,
              interestRate: schedule[0].interestRate,
            }
          : null,
        paidPercentage: d.principal > 0 ? Math.round(((d.principal - remaining) / d.principal) * 100) : 0,
        type: d.type,
      } as any);
    });

    // Sort due dates
    dueThisMonth.sort((a, b) => a.day - b.day);

    return NextResponse.json({
      success: true,
      data: {
        totalOutstanding,
        monthlyPayment,
        principalPaid,
        active,
        settled,
        dueThisMonth,
        debtsList,
        hasData: debts.length > 0,
      }
    });
  } catch (error) {
    console.error("Debts Data Fetch Error:", error);
    return NextResponse.json({ success: false, error: "Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const parsed = parseDebt(await req.json(), false);
    if (parsed.error !== undefined) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
    const debt = await prisma.debt.create({ data: { ...parsed.data, userId: user.id, status: "active" } });

    return NextResponse.json({ success: true, data: debt });
  } catch (error) {
    console.error("Failed to create debt:", error);
    return NextResponse.json({ success: false, error: "Server Error" }, { status: 500 });
  }
}

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

/** Sửa thông tin, tất toán (`action: "settle"`, kèm `date`) hoặc mở lại (`action: "reopen"`). */
export async function PUT(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const debt = await prisma.debt.findFirst({
      where: { id: String(body.id ?? ""), userId: user.id },
      include: { schedule: { orderBy: { period: "asc" } } },
    });
    if (!debt) return fail("Không tìm thấy khoản nợ này", 404);

    if (body.action === "settle") {
      const date = dayOf(body.date);
      if (!date) return fail("Ngày tất toán không hợp lệ", 400);
      // Nới một ngày vì máy chủ chạy giờ UTC, còn ngày này theo giờ của người dùng.
      if (date.getTime() > Date.now() + 86_400_000) return fail("Ngày tất toán không thể ở tương lai", 400);
      if (date < debt.startDate) return fail("Ngày tất toán phải sau ngày vay", 400);
      await prisma.debt.update({ where: { id: debt.id }, data: { status: "settled", dueDate: date } });
      return NextResponse.json({ success: true });
    }
    if (body.action === "reopen") {
      // Lịch có thể đã được sửa trong lúc khoản nợ đóng, nên tính lại dòng tóm tắt.
      const summary = debt.schedule.length > 0 ? debtSummary(debt.schedule as ScheduleRow[], debt.interestRate) : { status: "active" };
      if (summary.status !== "active") return fail("Mọi kỳ trong lịch đều đã trả. Bỏ đánh dấu một kỳ trong Lịch trả nợ để mở lại.", 409);
      await prisma.debt.update({ where: { id: debt.id }, data: { ...summary, dueDate: null } });
      return NextResponse.json({ success: true });
    }

    const parsed = parseDebt(body, debt.schedule.length > 0);
    if (parsed.error !== undefined) return fail(parsed.error, 400);
    // Khoản đã tất toán thì `dueDate` là ngày tất toán. Để trống là tài sản ròng tính lại món nợ.
    if (isSettled(debt) && "dueDate" in parsed.data) parsed.data.dueDate = debt.dueDate;
    const renamed = parsed.data.name !== debt.name;
    await prisma.$transaction([
      prisma.debt.update({ where: { id: debt.id }, data: parsed.data }),
      // Giao dịch sinh từ lịch mang tên khoản nợ. Bỏ sót chúng thì phân tích "Nơi chi"
      // tách một khoản vay thành hai. Dòng người dùng đã tự đổi tên thì để yên.
      ...(renamed && debt.schedule.length > 0
        ? [prisma.transaction.updateMany({
            where: { userId: user.id, source: DEBT_TX_SOURCE, supplier: debt.name, id: { in: debt.schedule.flatMap((r) => Object.values(debtTxIds(r.id))) } },
            data: { supplier: parsed.data.name },
          })]
        : []),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update debt:", error);
    return fail("Server Error", 500);
  }
}

/** Xoá khoản nợ và lịch của nó. Giao dịch đã ghi thì GIỮ: tiền đã thật sự rời ví. */
export async function DELETE(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const { count } = await prisma.debt.deleteMany({ where: { id, userId: user.id } });
    return count ? NextResponse.json({ success: true }) : fail("Không tìm thấy khoản nợ này", 404);
  } catch (error) {
    console.error("Failed to delete debt:", error);
    return fail("Server Error", 500);
  }
}
