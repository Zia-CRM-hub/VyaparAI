// Shop data rules (customers, measurements, orders, payments) as an owner of one shop experiences them.
const test = require("node:test"), assert = require("node:assert/strict");
const { makeEnv, cust, items } = require("./helpers");

test("customers: create, validate, update, list", () => {
  const e = makeEnv(), s = e.openShop(), r = s.save("customers", cust());
  assert.equal(r.ok, true); assert.equal(r.record.id, "C0001"); assert.equal(r.record.phone, "+919876543210");
  assert.equal(s.save("customers", cust({ name: "=HYPERLINK(1)" })).error, "invalid_name");
  assert.equal(s.save("customers", cust({ name: "" })).error, "invalid_name");
  assert.equal(s.save("customers", cust({ phone: "12345" })).error, "invalid_phone");
  assert.equal(s.save("customers", cust({ email: "a b" })).error, "invalid_email");
  assert.equal(s.save("customers", { name: "No Phone" }).ok, true);
  const u = s.save("customers", { id: "C0001", notes: "Prefers silk" }); assert.equal(u.record.notes, "Prefers silk"); assert.equal(u.record.name, "Priya Nair");
  assert.equal(s.post({ action: "all" }).customers.length, 2);
  assert.equal(s.save("customers", { id: "C9999", notes: "x" }).error, "not_found");
});

test("measurements are versioned and immutable", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust());
  const m1 = s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 34, Waist: "28.5", Empty: "" } });
  assert.equal(m1.record.version, 1); assert.deepEqual(m1.record.values, { Bust: 34, Waist: 28.5 });
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 35 } }).record.version, 2);
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Kurta", unit: "cm", values: { Chest: 96 } }).record.version, 1);
  assert.equal(s.save("measurements", { id: m1.record.id, values: { Bust: 1 } }).error, "immutable");
  assert.equal(s.save("measurements", { customerId: "C0009", garment: "Blouse", unit: "in", values: { Bust: 1 } }).error, "invalid_customerId");
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "yd", values: { Bust: 1 } }).error, "invalid_unit");
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: -1 } }).error, "invalid_values");
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: {} }).error, "invalid_values");
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { "=cmd": 5 } }).error, "invalid_values");
});

test("orders: total is computed on the server, status changes are logged", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust());
  const o = s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20", total: 1 });
  assert.equal(o.ok, true); assert.equal(o.record.total, 3901); assert.equal(o.record.status, "Received");
  assert.equal(s.save("orders", { id: o.record.id, status: "Stitching" }).record.status, "Stitching");
  assert.equal(s.save("orders", { id: o.record.id, status: "Flying" }).error, "invalid_status");
  const log = s.post({ action: "all" }).log; assert.deepEqual(log.map((l) => [l.from, l.to]), [["", "Received"], ["Received", "Stitching"]]);
  const u = s.save("orders", { id: o.record.id, items: [{ garment: "Shirt", qty: 3, rate: 100 }] }); assert.equal(u.record.total, 300);
  assert.equal(s.save("orders", { customerId: "C0001", items: [], dueDate: "2026-12-20" }).error, "invalid_items");
  assert.equal(s.save("orders", { customerId: "C0001", items: [{ garment: "Shirt", qty: 0, rate: 5 }], dueDate: "2026-12-20" }).error, "invalid_items");
  assert.equal(s.save("orders", { customerId: "C0001", items, dueDate: "2026-02-30" }).error, "invalid_dueDate");
  assert.equal(s.save("orders", { customerId: "C0001", items, dueDate: "tomorrow" }).error, "invalid_dueDate");
  assert.equal(s.save("orders", { customerId: "C0099", items, dueDate: "2026-12-20" }).error, "invalid_customerId");
});

test("payments need a real order and a positive amount", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust()); const o = s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).record;
  const p = s.save("payments", { orderId: o.id, amount: 1000, method: "upi", date: "2026-12-05" });
  assert.equal(p.ok, true); assert.equal(p.record.id, "P0001");
  assert.equal(s.save("payments", { orderId: o.id, amount: 0, date: "2026-12-05" }).error, "invalid_amount");
  assert.equal(s.save("payments", { orderId: o.id, amount: 5, method: "barter", date: "2026-12-05" }).error, "invalid_method");
  assert.equal(s.save("payments", { orderId: "O9999", amount: 5, date: "2026-12-05" }).error, "invalid_orderId");
});

test("delete is soft: the row stays in the sheet but leaves the app", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust()); s.save("customers", { name: "Anita Rao" });
  const o = s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).record;
  assert.equal(s.post({ action: "delete", entity: "customers", id: "C0001" }).error, "has_orders");
  assert.equal(s.post({ action: "delete", entity: "orders", id: o.id }).ok, true);
  assert.equal(s.post({ action: "delete", entity: "customers", id: "C0001" }).ok, true);
  const all = s.post({ action: "all" }); assert.deepEqual(all.customers.map((c) => c.id), ["C0002"]); assert.equal(all.orders.length, 0);
  const sh = e.book("MeasureMate - Royal").sheets.get("Customers");
  assert.equal(sh.data.length, 3); assert.equal(sh.data[1][sh.data[0].indexOf("deleted")], "Y");
  assert.equal(s.post({ action: "delete", entity: "customers", id: "C7777" }).error, "not_found");
});

test("ids keep counting and never repeat", () => {
  const e = makeEnv(), s = e.openShop(); const ids = []; for (let i = 0; i < 12; i++) ids.push(s.save("customers", { name: "Cust " + i }).record.id);
  assert.equal(new Set(ids).size, 12); assert.equal(ids[0], "C0001"); assert.equal(ids[11], "C0012");
  s.post({ action: "delete", entity: "customers", id: "C0012" }); assert.equal(s.save("customers", { name: "After delete" }).record.id, "C0013");
});

test("customer ids are per shop: two shops can both have C0001 without mixing", () => {
  const e = makeEnv(), a = e.openShop(), b = e.openShop({ name: "Other Shop" });
  assert.equal(a.save("customers", cust()).record.id, "C0001"); assert.equal(b.save("customers", { name: "Bina Shah" }).record.id, "C0001");
  assert.equal(b.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).ok, true);
  assert.equal(a.post({ action: "all" }).orders.length, 0);
});

test("shop details save and come back; values stay plain text", () => {
  const e = makeEnv(), s = e.openShop(); assert.equal(s.post({ action: "saveShop", shop: { name: "Royal Tailors", phone: "9876543210", address: "MG Road", footer: "Thank you" } }).ok, true);
  s.post({ action: "saveShop", shop: { name: "Royal Tailors 2", footer: "Visit again" } });
  assert.deepEqual(s.post({ action: "all" }).shop, { name: "Royal Tailors 2", phone: "", address: "", footer: "Visit again" });
  assert.equal(s.post({ action: "saveShop", shop: { name: "x".repeat(81) } }).error, "invalid_shop_name");
  s.save("customers", { name: "Test" }); assert.ok(e.book("MeasureMate - Royal").sheets.get("Customers").fmt.includes("@"));
  assert.ok(e.ctl().sheets.get("Users").fmt.includes("@"));
});

test("unknown actions, entities and bad JSON are handled", () => {
  const e = makeEnv(), s = e.openShop(); assert.equal(s.post({ action: "drop" }).error, "bad_request"); assert.equal(s.post({ action: "constructor" }).error, "bad_request"); assert.equal(s.save("secrets", {}).error, "bad_entity");
  assert.equal(e.admin({ action: "toString" }).error, "bad_request");
  assert.equal(JSON.parse(e.ctx.doPost({ postData: { contents: "{oops" } }).text).error, "server_error");
});
