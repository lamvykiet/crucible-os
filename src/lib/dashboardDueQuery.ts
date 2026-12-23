import { DAY, validDay } from "@/lib/dashboardDue";

function scheduleQuery(userId: string, day: string) {
  const d = Date.parse(day);
  return {
    where: {
      debt: {userId, status: "active"},
      status: "projected",
      dueDate: {gte: new Date(d - 30 * DAY), lt: new Date(d + 31 * DAY)},
    },
    select: {
      debtId: true, period: true, dueDate: true, payment: true, status: true,
      debt: {select: {name: true}},
    } as const,
  };
}

type Schedule = {
  debtId: string; period: number; dueDate: Date; payment: number;
  status: string; debt: {name: string};
};

export async function readSchedule(userId: string, day: string,
  find: (query: ReturnType<typeof scheduleQuery>) => Promise<Schedule[]>) {
  if (!userId || !validDay(day)) throw Error("Invalid schedule scope");
  const rows = await find(scheduleQuery(userId, day));
  return rows.map(({debt, dueDate, ...row}) => ({
    ...row, name: debt.name, dueDate: dueDate.toISOString().slice(0, 10),
  }));
}
