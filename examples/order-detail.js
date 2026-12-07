import { currency, demoOrders, statusLabels } from "./order-data.js";

const byId = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll(".tabs [role=tab]")];

function selectTab(selectedTab) {
  for (const tab of tabs) {
    const selected = tab === selectedTab;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = byId(tab.getAttribute("aria-controls"));
    panel.hidden = !selected;
    if (selected) panel.tabIndex = 0;
    else panel.removeAttribute("tabindex");
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    let nextTab;
    switch (event.key) {
      case "ArrowLeft":
        nextTab = tabs[(index - 1 + tabs.length) % tabs.length];
        break;
      case "ArrowRight":
        nextTab = tabs[(index + 1) % tabs.length];
        break;
      case "Home":
        nextTab = tabs[0];
        break;
      case "End":
        nextTab = tabs.at(-1);
        break;
      default:
        return;
    }
    event.preventDefault();
    selectTab(nextTab);
    nextTab.focus();
  });
});

function renderTimeline(order) {
  const events = [{ label: "创建订单", actor: order.customer, time: "09:12" }];
  if (order.status === "paid" || order.status === "shipped") {
    events.push({ label: "支付成功", actor: "支付系统", time: "09:24" });
  }
  if (order.status === "shipped") {
    events.push({ label: "订单发货", actor: "仓库", time: "15:40" });
  }
  for (const event of events.reverse()) {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    const timestamp = document.createElement("time");
    const actor = document.createElement("p");
    heading.textContent = event.label;
    timestamp.dateTime = `${order.date}T${event.time}:00+08:00`;
    timestamp.textContent = `${order.date} ${event.time}`;
    actor.textContent = `操作人：${event.actor}`;
    item.append(heading, timestamp, actor);
    byId("order-timeline").append(item);
  }
}

function renderStatusLinks(currentOrder) {
  for (const [status, label] of Object.entries(statusLabels)) {
    const example = demoOrders.find((order) => order.status === status);
    const link = document.createElement("a");
    link.className = "button";
    link.href = `order-detail.html?${new URLSearchParams({ order: example.id })}`;
    link.textContent = `查看${label}订单`;
    if (example.id === currentOrder?.id) link.setAttribute("aria-current", "page");
    byId("status-scenarios").append(link);
  }
}

const requestedOrderId = new URLSearchParams(location.search).get("order");
const order = requestedOrderId === null ? demoOrders[0] : demoOrders.find((item) => item.id === requestedOrderId);
byId("current-order-link").href = location.href;
renderStatusLinks(order);

if (order) {
  const statusBadge = byId("detail-status");
  statusBadge.dataset.state = order.status;
  statusBadge.textContent = statusLabels[order.status];
  statusBadge.hidden = false;
  const orderId = byId("detail-order-id");
  orderId.textContent = order.id;
  orderId.hidden = false;
  byId("summary-order-id").textContent = order.id;
  byId("summary-date").textContent = order.date;
  byId("summary-amount").textContent = currency.format(order.amount);
  byId("summary-customer").textContent = order.customer;
  renderTimeline(order);
  byId("detail-content").hidden = false;
} else {
  byId("order-not-found").hidden = false;
}
