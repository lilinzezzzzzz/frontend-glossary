export const statusLabels = { paid: "已支付", pending: "待支付", shipped: "已发货" };
export const currency = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });

const customers = ["林韵", "周宁", "何远", "陈晓", "许晨", "赵青"];
const statusSequence = ["paid", "pending", "paid", "shipped"];

export const demoOrders = Array.from({ length: 32 }, (_, index) => ({
  id: `ORD-${index % 4 === 0 ? "AB" : "A"}${1042 - index}`,
  customer: customers[index % customers.length],
  date: `2026-11-${String(28 - Math.floor(index / 2)).padStart(2, "0")}`,
  amount: 59 + (index * 73) % 980,
  status: statusSequence[index % statusSequence.length],
}));
