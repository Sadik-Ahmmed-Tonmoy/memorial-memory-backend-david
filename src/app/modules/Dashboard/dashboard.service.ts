

import prisma from "../../../shared/prisma";


const getAllDashboardCounts = async () => {
  const userCount = await prisma.user.count();
  const memoryCount = await prisma.memory.count();
  const paymentCount = await prisma.payment.count();
  const orderCount = await prisma.order.count();

  return {
    userCount,
    memoryCount,
    paymentCount,
    orderCount,
  };
};

const getEarningsByRange = async (range: "day" | "week" | "month" | "year") => {
  let groupByField: any;

  switch (range) {
    case "week":
      groupByField = {
        week: {
          week: "isoWeek", // ISO week number
        },
      };
      break;
    case "month":
      groupByField = {
        month: {
          month: true,
        },
      };
      break;
    case "year":
      groupByField = {
        year: {
          year: true,
        },
      };
      break;
    default:
      groupByField = {
        day: {
          day: true,
        },
      };
  }

  // Prisma does not yet support complex date groupBy,
  // so we manually map using JavaScript after fetching orders
  const orders = await prisma.order.findMany({
    select: { amount: true, createdAt: true },
  });

  const map = new Map<string, number>();

  orders.forEach((order) => {
    const date = new Date(order.createdAt);

    let key = "";
    if (range === "day") key = date.getDate().toString();
    if (range === "week") {
      const onejan = new Date(date.getFullYear(), 0, 1);
      const week = Math.ceil(((date.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7);
      key = `W${week}`;
    }
    if (range === "month") key = `${date.getMonth() + 1}`;
    if (range === "year") key = `${date.getFullYear()}`;

    map.set(key, (map.get(key) || 0) + order.amount);
  });

  return Array.from(map.entries()).map(([k, v]) => ({
    label: k,
    earning: v,
  }));
};

export const DashboardService = {
  getAllDashboardCounts,
  getEarningsByRange,
};