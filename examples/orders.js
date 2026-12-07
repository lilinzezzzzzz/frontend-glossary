"use strict";

const statusLabels = { paid: "已支付", pending: "待支付", shipped: "已发货" };
const customers = ["林韵", "周宁", "何远", "陈晓", "许晨", "赵青"];
const statusSequence = ["paid", "pending", "paid", "shipped"];
const currency = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const pageSize = 5;
let orders = Array.from({ length: 32 }, (_, index) => ({
  id: `ORD-${index % 4 === 0 ? "AB" : "A"}${1042 - index}`,
  customer: customers[index % customers.length],
  date: `2026-11-${String(28 - Math.floor(index / 2)).padStart(2, "0")}`,
  amount: 59 + (index * 73) % 980,
  status: statusSequence[index % statusSequence.length],
}));

const byId = (id) => document.getElementById(id);
const form = byId("filters");
const tableScroll = byId("table-scroll");
const rows = byId("order-rows");
const statusMessage = byId("order-status-message");
const pagination = byId("pagination");
const archiveDialog = byId("archive-dialog");
const detailDialog = byId("details-dialog");
const filterDialog = byId("filter-dialog");
const mobileWidth = matchMedia("(max-width: 47.99rem)");
const defaultFilters = { q: "", status: "", sort: "", from: "", to: "", page: 1 };
let requestVersion = 0;
let activeRequest;
let searchTimer;
let raceTimer;
let renderedPage = 1;
let hasLoaded = false;
let archiveTarget;

function readLocation() {
  const params = new URLSearchParams(location.search);
  const status = params.get("status");
  const page = Number(params.get("page"));
  const date = (key) => /^\d{4}-\d{2}-\d{2}$/.test(params.get(key) || "") ? params.get(key) : "";
  return {
    q: (params.get("q") || "").trim(),
    status: Object.hasOwn(statusLabels, status) ? status : "",
    sort: params.get("sort") === "amount" ? "amount" : "",
    from: date("from"),
    to: date("to"),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

function writeLocation(selection, replace = false) {
  const url = new URL(location.href);
  for (const [name, value] of Object.entries(selection)) {
    if (value === defaultFilters[name]) {
      url.searchParams.delete(name);
    } else {
      url.searchParams.set(name, value);
    }
  }
  if (url.href !== location.href) {
    if (replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  }
}

function updateFilters(selection) {
  for (const name of ["q", "status", "sort", "from", "to"]) {
    form.elements.namedItem(name).value = selection[name];
  }
}

function readFilters() {
  const fields = new FormData(form);
  return { ...Object.fromEntries(fields), q: fields.get("q").trim(), page: 1 };
}

function stopPendingSearch() {
  clearTimeout(searchTimer);
  clearTimeout(raceTimer);
}

function invalidateRequest() {
  requestVersion++;
  activeRequest?.abort();
  activeRequest = undefined;
}

function addLog(message) {
  const item = document.createElement("li");
  item.textContent = message;
  byId("request-log").append(item);
}

function simulateRequest(delay, signal, shouldFail) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (shouldFail) reject(new Error("模拟列表请求失败"));
      else resolve();
    }, delay);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

function queryOrders(selection) {
  const query = selection.q.toUpperCase();
  const matches = orders.filter((order) =>
    order.id.includes(query) &&
    (!selection.status || order.status === selection.status) &&
    (!selection.from || order.date >= selection.from) &&
    (!selection.to || order.date <= selection.to)
  );
  if (selection.sort === "amount") matches.sort((first, second) => second.amount - first.amount);
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(selection.page, lastPage);
  const start = (page - 1) * pageSize;
  return { orders: matches.slice(start, start + pageSize), total: matches.length, page, lastPage };
}

function renderSkeleton() {
  const row = document.createElement("tr");
  row.setAttribute("aria-hidden", "true");
  for (let column = 0; column < 6; column++) {
    const cell = row.insertCell();
    const shape = document.createElement("span");
    shape.className = "skeleton";
    cell.append(shape);
  }
  rows.replaceChildren(...Array.from({ length: pageSize }, () => row.cloneNode(true)));
}

async function loadOrders(selection, { delay = 350, shouldFail = false, late = false, label = "" } = {}) {
  invalidateRequest();
  const version = requestVersion;
  activeRequest = late ? undefined : new AbortController();
  tableScroll.setAttribute("aria-busy", "true");
  byId("order-error").hidden = true;
  byId("order-empty").hidden = true;
  if (!hasLoaded && !rows.childElementCount) renderSkeleton();
  tableScroll.hidden = !rows.childElementCount;
  statusMessage.textContent = hasLoaded ? "正在更新订单…" : "正在加载订单…";
  if (label) addLog(`已发送 ${label} 请求。`);

  try {
    await simulateRequest(delay, activeRequest?.signal, shouldFail);
  } catch (error) {
    if (version !== requestVersion || error.name === "AbortError") return;
    statusMessage.textContent = "订单加载失败。";
    byId("order-error").hidden = false;
    if (!hasLoaded) rows.replaceChildren();
    tableScroll.hidden = !rows.childElementCount;
    tableScroll.setAttribute("aria-busy", "false");
    return;
  }

  if (version !== requestVersion) {
    if (label) addLog(`${label} 晚到，已忽略。`);
    return;
  }
  const result = queryOrders(selection);
  if (result.page !== selection.page) writeLocation({ ...selection, page: result.page }, true);
  if (label) addLog(`${label} 已返回，列表已更新。`);
  renderOrders(result);
}

function renderOrders(result) {
  hasLoaded = true;
  renderedPage = result.page;
  rows.replaceChildren(...result.orders.map(createRow));
  tableScroll.hidden = result.total === 0;
  tableScroll.setAttribute("aria-busy", "false");
  pagination.hidden = result.total === 0;
  byId("order-empty").hidden = result.total !== 0;
  byId("prev").disabled = result.page === 1;
  byId("next").disabled = result.page >= result.lastPage;
  byId("page-number").textContent = `第 ${result.page} / ${result.lastPage} 页`;
  statusMessage.textContent = `共 ${result.total} 笔订单`;
}

function createRow(order) {
  const row = document.createElement("tr");
  const detail = document.createElement("button");
  detail.type = "button";
  detail.className = "order-link";
  detail.textContent = order.id;
  detail.addEventListener("click", () => openDetails(order));
  row.insertCell().append(detail);
  for (const value of [order.customer, order.date, currency.format(order.amount)]) {
    row.insertCell().textContent = value;
  }
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.dataset.state = order.status;
  badge.textContent = statusLabels[order.status];
  row.insertCell().append(badge);

  const disclosure = document.createElement("details");
  disclosure.className = "row-actions";
  const summary = document.createElement("summary");
  summary.textContent = "⋯";
  summary.setAttribute("aria-label", `订单 ${order.id} 的更多操作`);
  const archive = document.createElement("button");
  archive.type = "button";
  archive.textContent = "归档";
  archive.addEventListener("click", () => {
    archiveTarget = { order, disclosure, summary };
    byId("archive-message").textContent = `将 ${order.id} 从当前列表归档？`;
    byId("archive-error").textContent = "";
    // Return to the disclosure trigger when the dialog closes and the action is hidden.
    summary.focus();
    archiveDialog.showModal();
  });
  disclosure.append(summary, archive);
  row.insertCell().append(disclosure);
  return row;
}

function openDetails(order) {
  const details = byId("order-details");
  details.replaceChildren();
  for (const [name, value] of Object.entries({
    "订单号": order.id, "客户": order.customer, "日期": order.date,
    "金额": currency.format(order.amount), "状态": statusLabels[order.status],
  })) {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = name;
    description.textContent = value;
    details.append(term, description);
  }
  detailDialog.showModal();
}

function applyFilters(options) {
  const selection = readFilters();
  writeLocation(selection);
  return loadOrders(selection, options);
}

function restoreLocation() {
  stopPendingSearch();
  const selection = readLocation();
  updateFilters(selection);
  return loadOrders(selection);
}

function changePage(offset) {
  stopPendingSearch();
  const selection = { ...readLocation(), page: renderedPage + offset };
  writeLocation(selection);
  void loadOrders(selection);
}

function layoutFilters() {
  const mobile = mobileWidth.matches;
  if (!mobile && filterDialog.open) filterDialog.close();
  const container = byId(mobile ? "mobile-filters" : "desktop-filters");
  container.append(byId("filter-controls"));
  byId("open-filters").hidden = !mobile;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  stopPendingSearch();
  if (filterDialog.open) filterDialog.close();
  void applyFilters();
});
form.elements.namedItem("q").addEventListener("input", (event) => {
  if (event.isComposing) return;
  stopPendingSearch();
  invalidateRequest();
  searchTimer = setTimeout(() => void applyFilters(), 300);
});
window.addEventListener("popstate", () => void restoreLocation());
mobileWidth.addEventListener("change", layoutFilters);
byId("open-filters").addEventListener("click", () => filterDialog.showModal());
byId("prev").addEventListener("click", () => changePage(-1));
byId("next").addEventListener("click", () => changePage(1));
byId("retry").addEventListener("click", () => void restoreLocation());
byId("clear-filters").addEventListener("click", () => {
  stopPendingSearch();
  updateFilters(defaultFilters);
  byId("orders-title").focus();
  void applyFilters();
});
for (const button of document.querySelectorAll("[data-close-dialog]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

const archiveSubmit = byId("archive-submit");
byId("archive-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!archiveTarget || archiveSubmit.disabled) return;
  const { order } = archiveTarget;
  const shouldFail = byId("simulate-archive-error").checked;
  byId("simulate-archive-error").checked = false;
  byId("archive-error").textContent = "";
  archiveSubmit.disabled = true;
  archiveSubmit.textContent = "归档中…";
  const cancel = archiveDialog.querySelector("[data-close-dialog]");
  cancel.disabled = true;
  await simulateRequest(450);
  archiveSubmit.disabled = false;
  archiveSubmit.textContent = "确认归档";
  cancel.disabled = false;
  if (shouldFail) {
    byId("archive-error").textContent = "模拟归档失败，请重试。";
    archiveSubmit.focus();
    return;
  }
  orders = orders.filter((item) => item.id !== order.id);
  archiveDialog.close("archived");
  await restoreLocation();
  statusMessage.textContent = `${order.id} 已归档。`;
});
archiveDialog.addEventListener("cancel", (event) => {
  if (archiveSubmit.disabled) event.preventDefault();
});
archiveDialog.addEventListener("close", () => {
  const archived = archiveDialog.returnValue === "archived";
  archiveDialog.returnValue = "";
  if (!archiveTarget) return;
  archiveTarget.disclosure.open = false;
  if (archived || !archiveTarget.summary.isConnected) byId("orders-title").focus();
  archiveTarget = undefined;
});

byId("simulate-race").addEventListener("click", async () => {
  stopPendingSearch();
  const button = byId("simulate-race");
  button.disabled = true;
  byId("request-log").replaceChildren();
  updateFilters({ ...defaultFilters, q: "A" });
  const olderRequest = applyFilters({ delay: 1350, late: true, label: "A" });
  raceTimer = setTimeout(() => {
    updateFilters({ ...defaultFilters, q: "AB" });
    void applyFilters({ delay: 240, label: "AB" });
  }, 120);
  await olderRequest;
  button.disabled = false;
});
byId("simulate-list-error").addEventListener("click", () => {
  stopPendingSearch();
  void loadOrders(readLocation(), { shouldFail: true });
});

layoutFilters();
void restoreLocation();
