import { describe, expect, it } from "vitest";

import { buildLedger, materialsToCsv, mergeMaterial, newMaterial, parseMaterial, summarize, validateMove, type Material, type Move } from "@/lib/materials";

let n = 0;
const mv = (date: string, kind: "in" | "out", qty: number, unitPrice = 0, extra: Partial<Move> = {}): Move => ({
  id: `m${++n}`, date, kind, qty, unitPrice, docNo: "", party: "", note: "", createdAt: `2026-01-01T00:00:${String(n).padStart(2, "0")}`, ...extra,
});
const mat = (moves: Move[], extra: Partial<Material> = {}): Material => ({ ...newMaterial({ name: "กระดาษ A4", unit: "รีม" }, "x", "2026-01-01"), moves, ...extra });

describe("บัญชีวัสดุ (ราคาเฉลี่ยถ่วงน้ำหนัก)", () => {
  it("รับเข้าสองครั้งราคาต่างกัน แล้วถัวเฉลี่ย", () => {
    const rows = buildLedger([mv("2026-10-01", "in", 10, 100), mv("2026-10-05", "in", 10, 120)]);
    const last = rows.at(-1)!;
    expect(last.balQty).toBe(20);
    expect(last.balValue).toBe(2200);
    expect(last.balUnitPrice).toBe(110);
  });
  it("จ่ายออกคิดตามราคาเฉลี่ย ณ วันนั้น", () => {
    const rows = buildLedger([mv("2026-10-01", "in", 10, 100), mv("2026-10-05", "in", 10, 120), mv("2026-10-07", "out", 5)]);
    expect(rows[2]!.outValue).toBe(550);
    expect(rows[2]!.balQty).toBe(15);
    expect(rows[2]!.balValue).toBe(1650);
  });
  it("จ่ายหมดแล้วมูลค่าเป็น 0 ไม่เหลือเศษทศนิยม", () => {
    const rows = buildLedger([mv("2026-10-01", "in", 3, 33.33), mv("2026-10-02", "out", 3)]);
    expect(rows[1]!.balQty).toBe(0);
    expect(rows[1]!.balValue).toBe(0);
  });
  it("วันเดียวกัน รับมาก่อนจ่าย", () => {
    const rows = buildLedger([mv("2026-10-01", "out", 2, 0, { createdAt: "a" }), mv("2026-10-01", "in", 5, 10, { createdAt: "b" })]);
    expect(rows.map((r) => r.move.kind)).toEqual(["in", "out"]);
    expect(rows.some((r) => r.negative)).toBe(false);
  });
  it("รายการที่ยกเลิกไม่คิดยอด แต่ยังอยู่ในบัญชี", () => {
    const rows = buildLedger([mv("2026-10-01", "in", 10, 100), mv("2026-10-02", "out", 4, 0, { void: true, voidReason: "คีย์ผิด" })]);
    expect(rows).toHaveLength(2);
    expect(rows[1]!.balQty).toBe(10);
    expect(rows[1]!.outQty).toBe(0);
  });
});

describe("สรุปและตรวจรายการ", () => {
  it("ใกล้หมดเมื่อคงเหลือ ≤ ขั้นต่ำ (ขั้นต่ำ 0 = ไม่ตรวจ)", () => {
    const m = mat([mv("2026-10-01", "in", 10, 50), mv("2026-10-02", "out", 6)], { minQty: 5 });
    expect(summarize(m).qty).toBe(4);
    expect(summarize(m).low).toBe(true);
    expect(summarize({ ...m, minQty: 0 }).low).toBe(false);
  });
  it("ห้ามจ่ายเกินคงเหลือ ณ วันที่เลือก (แม้วันหลังจะมีของเข้า)", () => {
    const m = mat([mv("2026-10-10", "in", 10, 50)]);
    const draft = { date: "2026-10-05", kind: "out" as const, qty: 3, unitPrice: 0, docNo: "", party: "", note: "" };
    expect(validateMove(m, draft)).toMatch(/เกิน/);
    expect(validateMove(m, { ...draft, date: "2026-10-10" })).toBeNull();
  });
  it("ห้ามแทรกรายการย้อนหลังที่ทำให้รายการจ่ายที่ตามมาติดลบ", () => {
    const m = mat([mv("2026-10-01", "in", 5, 10), mv("2026-10-10", "out", 5)]);
    const d = { date: "2026-10-05", kind: "out" as const, qty: 1, unitPrice: 0, docNo: "", party: "", note: "" };
    expect(validateMove(m, d)).toMatch(/ตามมา/);
  });
  it("ตรวจจำนวน วันที่ และราคา", () => {
    const m = mat([]);
    const base = { date: "2026-10-01", kind: "in" as const, qty: 1, unitPrice: 5, docNo: "", party: "", note: "" };
    expect(validateMove(m, { ...base, qty: 0 })).toMatch(/มากกว่า 0/);
    expect(validateMove(m, { ...base, date: "" })).toMatch(/วันที่/);
    expect(validateMove(m, { ...base, unitPrice: -1 })).toMatch(/ราคา/);
    expect(validateMove(m, base)).toBeNull();
  });
});

describe("ชนกันตอนบันทึก / ข้อมูลผิดรูป / CSV", () => {
  it("รวมรายการรับ/จ่ายของสองเครื่องตาม id ไม่ซ้ำไม่หาย", () => {
    const shared = mv("2026-10-01", "in", 10, 100);
    const a = mat([shared, mv("2026-10-02", "out", 1)], { name: "ชื่อใหม่" });
    const b = mat([shared, mv("2026-10-03", "out", 2)]);
    const merged = mergeMaterial(a, b);
    expect(merged.moves).toHaveLength(3);
    expect(merged.name).toBe("ชื่อใหม่");
  });
  it("ถ้าอีกเครื่องยกเลิกรายการไปแล้ว ผลรวมยังถือว่ายกเลิก", () => {
    const m1 = mv("2026-10-01", "in", 10, 100);
    const merged = mergeMaterial(mat([m1]), mat([{ ...m1, void: true, voidReason: "ผิด" }]));
    expect(merged.moves[0]!.void).toBe(true);
  });
  it("parseMaterial ข้ามข้อมูลเสีย และเติมค่าที่ขาด", () => {
    expect(parseMaterial("not json")).toBeNull();
    expect(parseMaterial(JSON.stringify({ foo: 1 }))).toBeNull();
    const m = parseMaterial(JSON.stringify({ id: "a", name: "ปากกา", moves: [{ id: "1", kind: "in", date: "2026-10-01", qty: "5", unitPrice: "10" }, { bad: true }] }))!;
    expect(m.moves).toHaveLength(1);
    expect(m.moves[0]!.qty).toBe(5);
    expect(m.unit).toBe("");
  });
  it("CSV มี BOM หัวตาราง และใส่เครื่องหมายคำพูดเมื่อมีจุลภาค", () => {
    const csv = materialsToCsv([mat([mv("2026-10-01", "in", 2, 10)], { name: 'สมุด, ปก "แข็ง"', code: "A1" })]);
    expect(csv.startsWith("\uFEFFรหัส,ชื่อวัสดุ")).toBe(true);
    expect(csv).toContain('"สมุด, ปก ""แข็ง"""');
    expect(csv).toContain(",20.00,");
  });
});
