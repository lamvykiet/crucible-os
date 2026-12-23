export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { refreshAllocations, syncProjectLedger } from "@/lib/projectLedger";
import { debtSummary, recalcFrom, type ScheduleRow } from "@/lib/debtSchedule";
import { buildDebtTransactions, debtTxIds, keepUserFields } from "@/lib/debtTransactions";

// Lịch trả nợ từng kỳ: đọc, và sửa một kỳ rồi tính lại các kỳ sau.
// Quy tắc tính lại nằm trong @/lib/debtSchedule — tách ra để kiểm chứng được
// bằng dữ liệu thật mà không phải đi qua tầng xác thực.

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const debtId = new URL(req.url).searchParams.get("debtId");
    if (!debtId) {
      return NextResponse.json(
        { success: false, error: "Thiếu debtId" },
        { status: 400 }
      );
    }

    const debt = await prisma.debt.findFirst({
      where: { id: debtId, userId: user.id },
      select: { id: true, name: true, principal: true, remaining: true },
    });
    if (!debt) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy khoản nợ" },
        { status: 404 }
      );
    }

    const rows = await prisma.debtSchedule.findMany({
      where: { debtId },
      orderBy: { period: "asc" },
    });

    const paid = rows.filter((r) => r.status === "paid");
    const next = rows.find((r) => r.status === "projected");

    return NextResponse.json({
      success: true,
      data: {
        debt,
        periods: rows.map((r) => ({
          id: r.id,
          period: r.period,
          dueDate: r.dueDate.toISOString().slice(0, 10),
          interestDays: r.interestDays,
          openingBalance: r.openingBalance,
          principal: r.principal,
          interest: r.interest,
          payment: r.payment,
          closingBalance: r.closingBalance,
          interestRate: r.interestRate,
          status: r.status,
          note: r.note || "",
        })),
        summary: {
          total: rows.length,
          paidCount: paid.length,
          projectedCount: rows.length - paid.length,
          interestPaid: paid.reduce((s, r) => s + r.interest, 0),
          interestRemaining: rows
            .filter((r) => r.status === "projected")
            .reduce((s, r) => s + r.interest, 0),
          nextPeriod: next
            ? {
                period: next.period,
                dueDate: next.dueDate.toISOString().slice(0, 10),
                payment: next.payment,
                interestRate: next.interestRate,
              }
            : null,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Server Error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const body = await req.json();

    // Đổi lãi suất cho MỌI kỳ tạm tính trong một lượt.
    //
    // Vay thả nổi thì ngân hàng đổi lãi suất vài lần mỗi năm, và mỗi lần đổi
    // làm sai toàn bộ phần dự báo còn lại — lần gần nhất 8,14% lên 9,42% làm
    // tổng lãi còn phải trả tăng 84 triệu. Không có nút này thì phải sửa tay
    // 164 kỳ, tức là không ai sửa và bảng cứ sai âm thầm.
    if (typeof body?.debtId === "string" && typeof body?.rateForProjected === "number") {
      const rate = body.rateForProjected;
      if (!Number.isFinite(rate) || rate <= 0 || rate > 100) {
        return NextResponse.json(
          { success: false, error: "Lãi suất phải nằm giữa 0 và 100" },
          { status: 400 }
        );
      }
      const owned = await prisma.debt.findFirst({
        where: { id: body.debtId, userId: user.id },
        select: { id: true, startDate: true },
      });
      if (!owned) {
        return NextResponse.json(
          { success: false, error: "Không tìm thấy khoản vay này" },
          { status: 404 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const rows = (await tx.debtSchedule.findMany({
          where: { debtId: owned.id },
          orderBy: { period: "asc" },
          select: {
            id: true, period: true, dueDate: true, openingBalance: true,
            principal: true, interest: true, payment: true, closingBalance: true,
            interestRate: true, interestDays: true, status: true,
          },
        })) as ScheduleRow[];

        for (const r of rows) if (r.status === "projected") r.interestRate = rate;

        // Tính lại từ đầu bảng để chuỗi dư nợ và số ngày đều nhất quán, nhưng
        // CHỈ GHI các kỳ tạm tính. Kỳ đã chốt giữ nguyên lãi suất thực tế đã
        // suy ra từ số ngân hàng thu — recalc có đụng tới kỳ đầu tiên (nó rơi
        // vào vị trí `editedIndex`) nhưng kết quả bị lọc bỏ ở đây nên không
        // bao giờ ghi xuống.
        const changed = recalcFrom(rows, 0, owned.startDate).filter(
          (r) => r.status === "projected"
        );

        if (changed.length > 0) {
          const values = Prisma.join(
            changed.map(
              (r) => Prisma.sql`(${r.id}::text, ${r.openingBalance}::int, ${r.interest}::int, ${r.payment}::int, ${r.closingBalance}::int, ${r.interestRate}::double precision, ${r.interestDays}::int)`
            )
          );
          await tx.$executeRaw`
            UPDATE "DebtSchedule" AS d
            SET "openingBalance" = v.ob, "interest" = v.i, "payment" = v.p,
                "closingBalance" = v.cb, "interestRate" = v.rate,
                "interestDays" = v.days, "updatedAt" = NOW()
            FROM (VALUES ${values}) AS v(id, ob, i, p, cb, rate, days)
            WHERE d.id = v.id
          `;
        }
        // Dòng tóm tắt cũng phải theo lãi suất mới, nếu không thẻ khoản nợ và "trả
        // mỗi tháng" ở Tổng quan vẫn là số của lãi suất cũ.
        if (rows.length > 0) {
          await tx.debt.update({ where: { id: owned.id }, data: debtSummary(rows, rate) });
        }
        return changed.length;
      }, { timeout: 120000 });

      return NextResponse.json({ success: true, data: { updated } });
    }

    const { id, ...patch } = body ?? {};
    if (typeof id !== "string") {
      return NextResponse.json(
        { success: false, error: "Thiếu id của kỳ cần sửa" },
        { status: 400 }
      );
    }

    const target = await prisma.debtSchedule.findUnique({
      where: { id },
      include: { debt: { select: { id: true, userId: true, name: true, startDate: true } } },
    });
    if (!target || target.debt.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy kỳ này" },
        { status: 404 }
      );
    }

    const num = (v: unknown, fallback: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;

    const data: Record<string, unknown> = {};
    if ("dueDate" in patch && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.dueDate))) {
      data.dueDate = new Date(`${patch.dueDate}T00:00:00Z`);
    }
    // `interestDays` KHÔNG nhận từ client: nó là hiệu hai ngày đến hạn, để
    // nhập tay thì bảng tự mâu thuẫn với chính ngày của nó. recalcFrom lo.
    if ("principal" in patch) data.principal = num(patch.principal, target.principal);
    if ("interest" in patch) data.interest = num(patch.interest, target.interest);
    if ("interestRate" in patch && typeof patch.interestRate === "number") {
      data.interestRate = patch.interestRate;
    }
    if ("status" in patch && (patch.status === "paid" || patch.status === "projected")) {
      data.status = patch.status;
    }
    if ("note" in patch) data.note = String(patch.note ?? "").slice(0, 500) || null;

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, error: "Không có gì để sửa" },
        { status: 400 }
      );
    }

    const debtId = target.debt.id;

    const result = await prisma.$transaction(async (tx) => {
      await tx.debtSchedule.update({ where: { id }, data });

      const rows = (await tx.debtSchedule.findMany({
        where: { debtId },
        orderBy: { period: "asc" },
        select: {
          id: true, period: true, dueDate: true, openingBalance: true,
          principal: true, interest: true, payment: true, closingBalance: true,
          interestRate: true, interestDays: true, status: true,
        },
      })) as ScheduleRow[];

      const idx = rows.findIndex((r) => r.id === id);
      // Bắt đầu từ chính kỳ vừa sửa: gốc/lãi/lãi suất của nó có thể đã đổi.
      const changed = recalcFrom(rows, Math.max(0, idx), target.debt.startDate);

      // Sửa một kỳ sớm kéo theo gần 200 dòng phải cập nhật. Ghi từng dòng một
      // là gần 200 lượt đi-về tới Supabase, vượt hạn 5 giây của transaction và
      // chết giữa chừng — đã tái hiện được. Gộp thành MỘT câu UPDATE ... FROM
      // (VALUES ...), vẫn tham số hoá nên không có chuyện chèn SQL.
      if (changed.length > 0) {
        const values = Prisma.join(
          changed.map(
            (r) => Prisma.sql`(${r.id}::text, ${r.openingBalance}::int, ${r.interest}::int, ${r.payment}::int, ${r.closingBalance}::int, ${r.interestRate}::double precision, ${r.interestDays}::int)`
          )
        );
        await tx.$executeRaw`
          UPDATE "DebtSchedule" AS d
          SET "openingBalance" = v.ob,
              "interest"       = v.i,
              "payment"        = v.p,
              "closingBalance" = v.cb,
              "interestRate"   = v.rate,
              "interestDays"   = v.days,
              "updatedAt"      = NOW()
          FROM (VALUES ${values}) AS v(id, ob, i, p, cb, rate, days)
          WHERE d.id = v.id
        `;
      }

      // Đồng bộ giao dịch của chính kỳ vừa sửa.
      //
      // Không có bước này thì bảng tổng kết chi phí lệch khỏi lịch trả nợ mà
      // không ai hay — đúng cái đã xảy ra: 76 kỳ, hơn 1 tỷ tiền ra, không một
      // dòng nào trong báo cáo. Chỉ cần đồng bộ kỳ vừa sửa: các kỳ sau tuy có
      // dư nợ đổi nhưng tiền lãi của kỳ ĐÃ CHỐT thì không đổi, nên giao dịch
      // của chúng vẫn đúng.
      const ids = debtTxIds(id);
      // Giao dịch trả nợ có thể đã được phân bổ cho dự án (vay để đầu tư dự
      // án). Xoá rồi tạo lại cùng id thì phân bổ mất theo cascade — giữ lại
      // để gắn vào bản mới, số tiền tính lại theo tỷ lệ cũ.
      const keptAllocations = await tx.projectAllocation.findMany({
        where: { transactionId: { in: [ids.interest, ids.principal] }, userId: user.id },
      });
      const oldTx = await tx.transaction.findMany({
        where: { id: { in: [ids.interest, ids.principal] }, userId: user.id },
        select: { id: true, accountId: true, toAccountId: true, paymentMethod: true, notes: true },
      });
      await tx.transaction.deleteMany({
        where: { id: { in: [ids.interest, ids.principal] }, userId: user.id },
      });

      const edited = await tx.debtSchedule.findUnique({ where: { id } });
      if (edited && edited.status === "paid") {
        const txRows = buildDebtTransactions({
          scheduleId: id,
          userId: user.id,
          debtName: target.debt.name,
          period: edited.period,
          totalPeriods: rows.length,
          dueDate: edited.dueDate,
          principal: edited.principal,
          interest: edited.interest,
          interestRate: edited.interestRate,
          interestDays: edited.interestDays,
        }).map((row) => keepUserFields(row, oldTx.find((o) => o.id === row.id)));
        if (txRows.length > 0) await tx.transaction.createMany({ data: txRows });
        for (const row of txRows) {
          const kept = keptAllocations.filter((a) => a.transactionId === row.id);
          if (kept.length === 0) continue;
          await tx.projectAllocation.createMany({
            data: kept.map((a) => ({
              transactionId: a.transactionId,
              projectId: a.projectId,
              costCategory: a.costCategory,
              percentage: a.percentage,
              amount: a.amount,
              notes: a.notes,
              userId: a.userId,
            })),
          });
          await refreshAllocations(tx, {
            transactionId: String(row.id),
            type: String(row.type),
            totalAmount: Number(row.totalAmount),
          });
        }
      }
      await syncProjectLedger(tx, user.id, [ids.interest, ids.principal]);

      // Dòng tóm tắt phải bám theo lịch, không nhập tay: dư nợ = số cuối của kỳ
      // đã chốt gần nhất, trả hàng tháng = kỳ chưa trả kế tiếp.
      await tx.debt.update({ where: { id: debtId }, data: debtSummary(rows, target.interestRate) });

      return { recalculated: changed.length };
    }, { timeout: 20000 });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Server Error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
