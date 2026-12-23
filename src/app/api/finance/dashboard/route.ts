export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { clientToday } from "@/lib/clientToday";
import { DEBT_CATEGORY_GROUP } from "@/lib/debtTransactions";
import { actualsByGroup } from "@/lib/budgets";

// Mọi mốc thời gian đều tính bằng UTC.
//
// Bản cũ dùng `new Date(year, monthNum - 1, 1)` — hàm tạo này diễn giải tham số
// theo timezone của MÁY CHỦ, trong khi Postgres lưu timestamp ở UTC. Hệ quả là
// cùng một tháng cho ra kết quả khác nhau tuỳ nơi deploy: máy VN (UTC+7), Vercel
// (UTC), hay server múi giờ âm sẽ đưa giao dịch ngày đầu/cuối tháng vào các
// tháng khác nhau. Dùng Date.UTC làm kết quả tất định ở mọi môi trường.

type Bucket = "income" | "expense" | "refund" | "ignored";

/**
 * Schema cho phép 5 giá trị `type`: Income | Expense | Transfer | Refund | Adjustment.
 * Bản cũ chỉ xử lý 2 giá trị đầu và âm thầm bỏ qua phần còn lại.
 *
 * - Transfer: chuyển tiền giữa các ví của chính mình, không phải thu cũng không
 *   phải chi — tính vào sẽ thổi phồng cả hai đầu.
 * - Refund: tiền hoàn, phải TRỪ khỏi chi tiêu chứ không cộng vào thu nhập.
 * - Adjustment: bút toán điều chỉnh, ý nghĩa phụ thuộc nghiệp vụ nên tạm bỏ qua
 *   và báo cáo riêng ở `unclassified` để không biến mất trong im lặng.
 */
function classify(type: string): Bucket {
  switch (type?.trim().toLowerCase()) {
    case "income":
      return "income";
    case "expense":
      return "expense";
    case "refund":
      return "refund";
    case "transfer":
    case "adjustment":
      return "ignored";
    default:
      return "ignored";
  }
}

function monthKey(d: Date) {
  return d.toISOString().slice(0, 7); // YYYY-MM
}

/** Trung bình trượt 7 phiên, tính trên các ngày đã trôi qua. */
function movingAverage(values: number[], window: number): number[] {
  return values.map((_, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = values.slice(from, i + 1);
    return Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
  });
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const { searchParams } = new URL(req.url);
    const now = clientToday(searchParams.get("today"));
    const requested = searchParams.get("month");
    const month =
      requested && /^\d{4}-\d{2}$/.test(requested)
        ? requested
        : now.toISOString().slice(0, 7);

    const [yearStr, monthStr] = month.split("-");
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(monthNum) ||
      monthNum < 1 ||
      monthNum > 12
    ) {
      return NextResponse.json(
        { success: false, error: "Tham số `month` phải có dạng YYYY-MM" },
        { status: 400 }
      );
    }

    const userId = user.id;

    // [startDate, endDate) — nửa mở, tránh phải bịa ra 23:59:59.999.
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1));
    const endDate = new Date(Date.UTC(year, monthNum, 1));

    // Cửa sổ 12 tháng kết thúc ở tháng đang xem, dùng cho biểu đồ YTD.
    const ytdStart = new Date(Date.UTC(year, monthNum - 12, 1));

    // `upcomingRows`: các kỳ trả nợ chưa tới hạn — trả lời "tháng tới phải
    // chuẩn bị bao nhiêu tiền". Không lấy từ `Debt.monthlyPayment` vì số đó là
    // một con số tĩnh, còn kỳ trả thật đổi từng tháng theo số ngày và dư nợ.
    const [monthTx, ytdTx, budgets, latestTx, upcomingRows] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId, date: { gte: startDate, lt: endDate } },
        orderBy: { date: "asc" },
      }),
      // Dữ liệu hiện ở quy mô vài trăm dòng nên gộp bằng JS là đủ. Nếu sau này
      // lớn lên, thay bằng $queryRaw + date_trunc('month', date) để Postgres gộp.
      prisma.transaction.findMany({
        where: { userId, date: { gte: ytdStart, lt: endDate } },
        // `source` để tách phần trả gốc nợ ra khỏi chi tiêu trong chuỗi 12
        // tháng — hai thứ đó chịu sức ép khác hẳn nhau: cắt được và không.
        select: { date: true, type: true, totalAmount: true, source: true },
        orderBy: { date: "asc" },
      }),
      prisma.budget.findMany({
        where: { userId, period: month, periodType: "monthly" },
      }),
      prisma.transaction.findFirst({
        where: { userId },
        orderBy: { date: "desc" },
        select: { date: true },
      }),
      prisma.debtSchedule.findMany({
        // Chỉ từ tháng ĐANG XEM trở đi. Không chặn đầu thì kỳ cũ chưa đánh dấu đã
        // trả (vd 11/2024) đứng đầu danh sách "sắp phải trả".
        where: { status: "projected", dueDate: { gte: startDate, lt: new Date(Date.UTC(year, monthNum + 5, 1)) }, debt: { userId, status: "active" } },
        orderBy: { dueDate: "asc" },
        select: {
          dueDate: true, principal: true, interest: true, payment: true,
          debt: { select: { name: true } },
        },
      }),
    ]);

    // Gom theo tháng: tháng đang xem và năm tháng kế.
    const upcomingMap = new Map<
      string,
      { month: string; principal: number; interest: number; payment: number;
        items: { name: string; dueDate: string; payment: number }[] }
    >();
    for (const r of upcomingRows) {
      const key = monthKey(r.dueDate);
      const entry = upcomingMap.get(key) ?? {
        month: key, principal: 0, interest: 0, payment: 0, items: [],
      };
      entry.principal += r.principal;
      entry.interest += r.interest;
      entry.payment += r.payment;
      entry.items.push({
        name: r.debt.name,
        dueDate: r.dueDate.toISOString().slice(0, 10),
        payment: r.payment,
      });
      upcomingMap.set(key, entry);
    }
    const upcoming = [...upcomingMap.values()].slice(0, 6);

    // ---- Tổng hợp tháng ----
    let monthlyIncome = 0;
    let grossExpense = 0;
    let refunds = 0;
    const unclassified = new Map<string, number>();

    const expenseByCategory = new Map<string, number>();

    // TIỀN RA khác CHI TIÊU, và trộn hai thứ này là nguồn gốc của một con số
    // sai suốt sáu năm.
    //
    //   Chi tiêu  = tiền tiêu mất đi. Trả gốc không thuộc nhóm này: nó chuyển
    //               tiền mặt thành phần sở hữu tài sản, tổng tài sản không đổi.
    //   Tiền ra   = tất cả tiền rời tài khoản, gồm cả trả gốc.
    //
    // Muốn biết "tháng này tiêu hoang không" thì nhìn chi tiêu; muốn biết
    // "tháng tới cần chuẩn bị bao nhiêu tiền mặt" thì phải nhìn tiền ra. Thẻ
    // "Net Cash Flow" trước đây lấy thu trừ CHI TIÊU rồi gọi là dòng tiền —
    // tháng 8/2026 nó báo -12.602.777 đ trong khi thật ra -25.727.777 đ.
    let debtPrincipal = 0;
    const principalByCategory = new Map<string, number>();

    for (const t of monthTx) {
      switch (classify(t.type)) {
        case "income":
          monthlyIncome += t.totalAmount;
          break;
        case "expense":
          grossExpense += t.totalAmount;
          expenseByCategory.set(
            t.categoryGroup || "Khác",
            (expenseByCategory.get(t.categoryGroup || "Khác") || 0) + t.totalAmount
          );
          break;
        case "refund":
          refunds += t.totalAmount;
          expenseByCategory.set(
            t.categoryGroup || "Khác",
            (expenseByCategory.get(t.categoryGroup || "Khác") || 0) - t.totalAmount
          );
          break;
        case "ignored":
          // Trả gốc do lịch trả nợ sinh ra: không phải chi tiêu, nhưng vẫn là
          // tiền rời tài khoản nên phải vào `cashOut`.
          if (t.source === "debt") {
            debtPrincipal += t.totalAmount;
            principalByCategory.set(
              t.categoryGroup || "Khác",
              (principalByCategory.get(t.categoryGroup || "Khác") || 0) + t.totalAmount
            );
          } else {
            unclassified.set(t.type, (unclassified.get(t.type) || 0) + 1);
          }
          break;
      }
    }

    // Tiền hoàn làm giảm chi tiêu thực.
    const monthlyExpense = grossExpense - refunds;
    const cashOut = monthlyExpense + debtPrincipal;

    // NGHĨA VỤ TRẢ NỢ của tháng: cả gốc lẫn lãi. Đây là khoản bắt buộc, không
    // cắt giảm được như tiền ăn uống — nên nó phải được soi riêng, đối chiếu
    // thẳng với thu nhập.
    //
    // Tỷ lệ này là thước đo tiêu chuẩn của ngành ngân hàng (debt-to-income).
    // Vượt 100% nghĩa là riêng tiền trả nợ đã lớn hơn toàn bộ thu nhập tháng
    // đó — phần chênh phải lấy từ tiết kiệm hoặc vay thêm, không bền được lâu.
    const debtService =
      (expenseByCategory.get(DEBT_CATEGORY_GROUP) || 0) +
      (principalByCategory.get(DEBT_CATEGORY_GROUP) || 0);
    // `null` khi chưa ghi thu nhập: chia cho 0 ra một con số vô nghĩa, mà báo
    // động đỏ vì thiếu dữ liệu thì còn tệ hơn không báo gì.
    const debtServiceRatio =
      monthlyIncome > 0 ? Math.round((debtService / monthlyIncome) * 100) : null;
    // Dòng tiền phải trừ TIỀN RA, không phải trừ chi tiêu.
    const netCashFlow = monthlyIncome - cashOut;

    // KHÔNG kẹp về 0 khi âm. Bản cũ làm vậy khiến tháng bội chi vẫn hiện 0%,
    // che đúng cái đáng ra phải cảnh báo.
    const savingsRate =
      monthlyIncome > 0 ? Math.round((netCashFlow / monthlyIncome) * 100) : 0;

    // ---- Mốc "hôm nay" ----
    const isCurrentMonth =
      now.getUTCFullYear() === year && now.getUTCMonth() === monthNum - 1;
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const elapsedDays = isCurrentMonth ? now.getUTCDate() : daysInMonth;

    const todayStart = isCurrentMonth
      ? new Date(Date.UTC(year, monthNum - 1, now.getUTCDate()))
      : new Date(Date.UTC(year, monthNum - 1, daysInMonth));
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    let dailyIncome = 0;
    let dailyExpense = 0;
    for (const t of monthTx) {
      if (t.date < todayStart || t.date >= todayEnd) continue;
      const b = classify(t.type);
      if (b === "income") dailyIncome += t.totalAmount;
      else if (b === "expense") dailyExpense += t.totalAmount;
      else if (b === "refund") dailyExpense -= t.totalAmount;
    }
    const dailyCashFlow = dailyIncome - dailyExpense;

    const avgDailyExpense =
      elapsedDays > 0 ? Math.round(monthlyExpense / elapsedDays) : 0;
    const eomForecast = avgDailyExpense * daysInMonth;

    // ---- Chuỗi theo ngày (thay mảng dailyData hardcode ở client) ----
    const perDay = new Array<number>(daysInMonth).fill(0);
    for (const t of monthTx) {
      const idx = t.date.getUTCDate() - 1;
      if (idx < 0 || idx >= daysInMonth) continue;
      const b = classify(t.type);
      if (b === "expense") perDay[idx] += t.totalAmount;
      else if (b === "refund") perDay[idx] -= t.totalAmount;
    }
    // Ngày nào đã có ÍT NHẤT một giao dịch — không dùng `perDay` được, vì một
    // ngày chỉ ghi thu nhập (hoặc chỉ có Transfer) vẫn cho tổng chi bằng 0 và
    // sẽ bị đếm nhầm là ngày chưa ghi sổ.
    const daysWithData = [
      ...new Set(
        monthTx
          .map((t) => t.date.getUTCDate())
          .filter((d) => d >= 1 && d <= daysInMonth)
      ),
    ].sort((a, b) => a - b);

    // Với tháng hiện tại, cắt ở hôm nay — kéo dài tới cuối tháng chỉ tạo ra một
    // chuỗi số 0 giả và kéo tụt đường trung bình trượt.
    const visibleDays = isCurrentMonth ? elapsedDays : daysInMonth;
    const expenseSeries = perDay.slice(0, visibleDays);
    const ma7 = movingAverage(expenseSeries, 7);
    const dailySeries = expenseSeries.map((expense, i) => ({
      name: String(i + 1).padStart(2, "0"),
      expense,
      ma7: ma7[i],
    }));

    // ---- Chuỗi 12 tháng (thay mảng ytdData hardcode) ----
    const ytdMap = new Map<
      string,
      { income: number; expense: number; debtPrincipal: number }
    >();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(year, monthNum - 1 - i, 1));
      ytdMap.set(monthKey(d), { income: 0, expense: 0, debtPrincipal: 0 });
    }
    for (const t of ytdTx) {
      const key = monthKey(t.date);
      const entry = ytdMap.get(key);
      if (!entry) continue;
      const b = classify(t.type);
      if (b === "income") entry.income += t.totalAmount;
      else if (b === "expense") entry.expense += t.totalAmount;
      else if (b === "refund") entry.expense -= t.totalAmount;
      // Trả gốc: `classify` xếp là "không tính vào thu/chi" nhưng tiền vẫn rời
      // tài khoản. Tách riêng thay vì bỏ qua — đây là phần KHÔNG cắt được khi
      // thu nhập hụt, nên nó mới là thứ quyết định tháng đó có đủ trả hay không.
      else if (t.source === "debt") entry.debtPrincipal += t.totalAmount;
    }
    let cumIncome = 0;
    let cumExpense = 0;
    const ytdSeries = [...ytdMap.entries()].map(([name, v]) => {
      cumIncome += v.income;
      cumExpense += v.expense;
      return {
        name,
        income: v.income,
        expense: v.expense,
        debtPrincipal: v.debtPrincipal,
        cashOut: v.expense + v.debtPrincipal,
        cumulativeIncome: cumIncome,
        cumulativeExpense: cumExpense,
      };
    });

    // ---- Phân bổ chi tiêu theo nhóm ----
    const categoryBreakdown = [...expenseByCategory.entries()]
      .map(([group, amount]) => ({ group, amount }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    // ---- Ngân sách vs Thực chi, mục tiêu thu vs Thực thu ----
    // Công thức "thực tế theo nhóm" nằm ở `src/lib/budgets.ts`, dùng chung với
    // `api/finance/budgets` — đừng tính lại ở đây. Chi: Expense trừ Refund cộng
    // phần trả gốc nợ của nhóm đó (ngân sách nhóm nợ đặt bằng cả kỳ trả).
    // Bản cũ hoàn toàn không truy vấn bảng Budget nên ô BvA vĩnh viễn hiện "—".
    const expenseBudgets = budgets.filter((b) => b.kind === "expense");
    const incomeBudgets = budgets.filter((b) => b.kind === "income");
    const expenseActual = actualsByGroup(monthTx, "expense");
    const incomeActual = actualsByGroup(monthTx, "income");
    const budgetVsActual = expenseBudgets.map((b) => {
      const actual = expenseActual.get(b.categoryGroup) || 0;
      return { group: b.categoryGroup, budget: b.amount, actual, remaining: b.amount - actual };
    });
    const totalBudget = expenseBudgets.reduce((s, b) => s + b.amount, 0);
    // Mục tiêu thu — để Tổng quan bật được chế độ Doanh thu của PetalChart.
    // `remaining` âm nghĩa là VƯỢT mục tiêu (tốt).
    const incomeBudgetVsActual = incomeBudgets.map((b) => {
      const actual = incomeActual.get(b.categoryGroup) || 0;
      return { group: b.categoryGroup, budget: b.amount, actual, remaining: b.amount - actual };
    });
    const totalIncomeBudget = incomeBudgets.reduce((s, b) => s + b.amount, 0);

    return NextResponse.json({
      success: true,
      data: {
        month,
        // Tương thích ngược với DashboardTab hiện tại
        monthlyIncome,
        monthlyExpense,
        // Tiền ra = chi tiêu + trả gốc. Xem chú thích dài ở chỗ tính.
        cashOut,
        debtPrincipal,
        // Nghĩa vụ trả nợ tháng và tỷ lệ trên thu nhập
        debtService,
        debtServiceRatio,
        netCashFlow,
        savingsRate,
        dailyIncome,
        dailyExpense,
        dailyCashFlow,
        avgDailyExpense,
        eomForecast,

        // Số liệu mới thay cho mảng hardcode ở client
        dailySeries,
        ytdSeries,
        categoryBreakdown,
        budgetVsActual,
        totalBudget,
        incomeBudgetVsActual,
        totalIncomeBudget,
        totalActualExpense: cashOut,

        // Bối cảnh để UI phân biệt "chưa có dữ liệu" với "thật sự bằng 0"
        transactionCount: monthTx.length,
        hasData: monthTx.length > 0,
        latestMonthWithData: latestTx ? monthKey(latestTx.date) : null,
        elapsedDays,
        daysInMonth,
        daysWithData,

        // Kỳ trả nợ sắp tới, gom theo tháng — "tháng tới cần chuẩn bị bao nhiêu"
        upcoming,

        // Các `type` không xếp được vào thu/chi — hiện ra thay vì bỏ qua im lặng
        unclassified: [...unclassified.entries()].map(([type, count]) => ({
          type,
          count,
        })),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi không xác định";
    console.error("Dashboard Data Fetch Error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
  // Không gọi prisma.$disconnect() — pool được dùng chung, xem src/lib/prisma.ts
}
