import { describe, expect, it } from "vitest";

import type { BudgetRequest } from "@/lib/budget-items";
import type { LedgerEntry } from "@/lib/ledger";
import { planLunch } from "@/lib/lunch-pending";

const req = (o: Partial<BudgetRequest>): BudgetRequest => ({
  id: "1", date: "2026-12-01", description: "อาหารกลางวัน เดือนธันวาคม", amount: 50000, items: [], requestNo: "ดม020/2570", type: "จัดจ้าง", status: "approved", ...o,
});
const ent = (o: Partial<LedgerEntry>): LedgerEntry => ({
  ref: "บค16/70", date: "2026-12-10", description: "จ่ายเงินอาหารกลางวัน ธ.ค.", amount: 50000, category: "", group: "", typeText: "", ...o,
});
const isLunch = (e: LedgerEntry) => /อาหารกลางวัน/.test(e.description);

describe("planLunch", () => {
  it("คำขออาหารกลางวันที่ยังไม่มีรายการในทะเบียน -> รอเลข บค", () => {
    const p = planLunch([req({})], [], isLunch);
    expect(p.pending).toHaveLength(1);
    expect(p.pending[0]).toMatchObject({ ref: "ดม020/2570", pending: true, requestNo: "ดม020/2570", amount: 50000 });
    expect(p.matched.size).toBe(0);
  });

  it("ไม่นับคำขอที่ไม่ใช่อาหารกลางวัน ร่าง ยกเลิก หรือไม่มีเลขคำขอ", () => {
    const p = planLunch(
      [req({ id: "2", description: "ซื้อวัสดุ", requestNo: "ดม001/2570" }), req({ id: "3", status: "draft", requestNo: "ดม002/2570" }), req({ id: "4", status: "cancelled", requestNo: "ดม003/2570" }), req({ id: "5", requestNo: "" })],
      [], isLunch,
    );
    expect(p.pending).toHaveLength(0);
  });

  it("ระบบงบประมาณรุ่นเก่าไม่ส่งสถานะ ถือว่าใช้ได้", () => {
    const { status: _drop, ...noStatus } = req({});
    expect(planLunch([noStatus], [], isLunch).pending).toHaveLength(1);
  });

  it("จับคู่ด้วยเลขคำขอที่เขียนไว้ในรายการทะเบียน แม้ยอดต่างกัน", () => {
    const e = ent({ description: "จ่ายเงินอาหารกลางวัน ตามคำขอ ดม20/2570", amount: 48000 });
    const p = planLunch([req({})], [e], isLunch);
    expect(p.matched.get("ดม020/2570")).toBe(e);
    expect(p.pending).toHaveLength(0);
  });

  it("จับคู่ด้วยยอดเงินเท่ากันและวันที่ไม่ก่อนวันที่คำขอ", () => {
    const e = ent({});
    expect(planLunch([req({})], [e], isLunch).matched.get("ดม020/2570")).toBe(e);
    expect(planLunch([req({ date: "2026-12-20" })], [e], isLunch).pending).toHaveLength(1);
  });

  it("ใช้ยอดเบิกจริงที่บันทึกไว้ในระบบงบประมาณจับคู่ได้", () => {
    const e = ent({ amount: 49500 });
    const p = planLunch([req({ disbursement: { amount: 49500, date: "2026-12-10" } })], [e], isLunch);
    expect(p.matched.size).toBe(1);
  });

  it("ยอดเท่ากันหลายเดือน จับคู่ตามลำดับวันที่ ไม่ให้รายการหนึ่งถูกใช้สองครั้ง", () => {
    const nov = req({ id: "10", date: "2026-11-01", requestNo: "ดม010/2570" });
    const dec = req({ id: "11", date: "2026-12-01", requestNo: "ดม020/2570" });
    const eNov = ent({ ref: "บค10/70", date: "2026-11-12" });
    const eDec = ent({ ref: "บค16/70", date: "2026-12-10" });
    const p = planLunch([dec, nov], [eDec, eNov], isLunch);
    expect(p.matched.get("ดม010/2570")).toBe(eNov);
    expect(p.matched.get("ดม020/2570")).toBe(eDec);
    const onlyDec = planLunch([dec, nov], [eDec], isLunch);
    expect(onlyDec.matched.get("ดม010/2570")).toBe(eDec); // ถ้าคำขอเดือนก่อนยังไม่ลงทะเบียน จะใช้รายการนี้ก่อน — ผูกใหม่เองได้
    expect(onlyDec.pending.map((x) => x.ref)).toEqual(["ดม020/2570"]);
  });

  it("ผูกเอง (links) ชนะการจับคู่อัตโนมัติ", () => {
    const a = ent({ ref: "บค10/70", date: "2026-12-05" });
    const b = ent({ ref: "บค16/70", date: "2026-12-10", amount: 47000 });
    const p = planLunch([req({})], [a, b], isLunch, { "ดม020/2570": "บค16/70" });
    expect(p.matched.get("ดม020/2570")).toBe(b);
  });

  it("รายการทะเบียนที่ไม่ใช่อาหารกลางวันไม่ถูกจับคู่ด้วยยอด", () => {
    const e = ent({ description: "จ่ายเงินค่าวัสดุ" });
    expect(planLunch([req({})], [e], isLunch).pending).toHaveLength(1);
  });
});
