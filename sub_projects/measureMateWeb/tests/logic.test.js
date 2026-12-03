const test = require("node:test"), assert = require("node:assert/strict");
const MM = require("../app/logic.js");

test("unit conversion round-trips to two decimals", () => {
  assert.equal(MM.convert(38, "in", "cm"), 96.52); assert.equal(MM.convert(96.52, "cm", "in"), 38); assert.equal(MM.convert(10, "cm", "cm"), 10);
  assert.deepEqual(MM.convertValues({ Chest: 38, Waist: "", Hip: 40 }, "in", "cm"), { Chest: 96.52, Hip: 101.6 });
});
test("order total, paid and balance", () => {
  const o = { id: "O0001", items: [{ qty: 2, rate: 450.5 }, { qty: 1, rate: 3000 }] }, pay = [{ orderId: "O0001", amount: 1000 }, { orderId: "O0002", amount: 99 }, { orderId: "O0001", amount: "500.50" }];
  assert.equal(MM.orderTotal(o), 3901); assert.equal(MM.orderPaid(o, pay), 1500.5); assert.equal(MM.orderBalance(o, pay), 2400.5);
});
test("overdue and due-soon use the due date, and only for active orders", () => {
  const t = "2026-12-10", mk = (status, dueDate) => ({ id: "x", status, dueDate, items: [] });
  assert.equal(MM.daysUntil("2026-12-13", t), 3); assert.equal(MM.daysUntil("2026-12-09", t), -1);
  assert.equal(MM.isOverdue(mk("Stitching", "2026-12-09"), t), true); assert.equal(MM.isOverdue(mk("Delivered", "2026-12-09"), t), false); assert.equal(MM.isOverdue(mk("Cancelled", "2026-12-09"), t), false);
  assert.equal(MM.isOverdue(mk("Received", "2026-12-10"), t), false);
});
test("dashboard numbers", () => {
  const t = "2026-12-10", db = {
    customers: [{ id: "C1" }, { id: "C2" }],
    orders: [
      { id: "O1", status: "Stitching", dueDate: "2026-12-08", items: [{ qty: 1, rate: 1000 }] },
      { id: "O2", status: "Ready", dueDate: "2026-12-12", items: [{ qty: 1, rate: 2000 }] },
      { id: "O3", status: "Delivered", dueDate: "2026-12-01", items: [{ qty: 1, rate: 500 }] },
      { id: "O4", status: "Cancelled", dueDate: "2026-12-01", items: [{ qty: 1, rate: 700 }] },
    ],
    payments: [{ orderId: "O1", amount: 400 }, { orderId: "O3", amount: 500 }],
  }, d = MM.dashboard(db, t);
  assert.equal(d.customers, 2); assert.equal(d.active, 2); assert.deepEqual(d.overdue.map((o) => o.id), ["O1"]); assert.deepEqual(d.dueSoon.map((o) => o.id), ["O2"]);
  assert.deepEqual(d.ready.map((o) => o.id), ["O2"]); assert.equal(d.balanceDue, 600 + 2000); assert.equal(d.byStatus.Delivered, 1);
});
test("latest measurement per garment and full history", () => {
  const m = (id, g, v, at) => ({ id, customerId: "C1", garment: g, version: v, createdAt: at });
  const list = [m("M1", "Blouse", 1, "2026-01-01"), m("M2", "Blouse", 2, "2026-03-01"), m("M3", "Kurta", 1, "2026-02-01"), { ...m("M4", "Blouse", 9, "2026-04-01"), customerId: "C2" }];
  assert.deepEqual(MM.latestMeasurements(list, "C1").map((x) => x.id), ["M2", "M3"]);
  assert.deepEqual(MM.history(list, "C1", "Blouse").map((x) => x.id), ["M2", "M1"]);
});
test("customer search by name, phone digits and id", () => {
  const l = [{ id: "C0001", name: "Priya Nair", phone: "+919876543210" }, { id: "C0002", name: "Anita Rao", phone: "" }];
  assert.deepEqual(MM.searchCustomers(l, "priy").map((c) => c.id), ["C0001"]); assert.deepEqual(MM.searchCustomers(l, "98765").map((c) => c.id), ["C0001"]);
  assert.deepEqual(MM.searchCustomers(l, "c0002").map((c) => c.id), ["C0002"]); assert.equal(MM.searchCustomers(l, "").length, 2); assert.equal(MM.searchCustomers(l, "98").length, 0);
});
test("WhatsApp link needs a valid number and encodes the message", () => {
  assert.equal(MM.waLink("+919876543210", "Hi & bye"), "https://wa.me/919876543210?text=Hi%20%26%20bye"); assert.equal(MM.waLink("", "x"), "");
  assert.equal(MM.inr(1234567.4), "₹12,34,567");
});
