import { describe, expect, it } from "vitest";

import { budgetKindFor, kindFromBudgetType, travelRequestFor, matchTravelRequest, requestNoKey, matchByAmount, splitByMonth, splitUtilityItems } from "@/lib/budget-items";

const items = [
  { name: "ค่าไฟฟ้า", amount: 4634.95 },
  { name: "ค่าน้ำประปา", amount: 330 },
  { name: "ค่าไฟฟ้า", amount: 3482.3 },
  { name: "ค่าน้ำประปา", amount: 620 },
];
const request = { id: "22", date: "2026-11-27", description: "ค่าสาธารณูปโภค", amount: 9067.25, items };

describe("budget items", () => {
  it("แยกน้ำ/ไฟจากข้อมูลจริง", () => {
    expect(splitUtilityItems(items)).toEqual({ water: 950, electric: 8117.25, internet: 0, misc: 0 });
  });
  it("อินเทอร์เน็ตและน้ำมันไม่ปนกับน้ำประปา", () => {
    expect(splitUtilityItems([{ name: "ค่าอินเตอร์เน็ต", amount: 1 }, { name: "ค่าน้ำมัน", amount: 2 }])).toEqual({ water: 0, electric: 0, internet: 1, misc: 2 });
  });
  it("มี 2 ชุดได้ 2 แถว เว้นชื่อเดือน", () => {
    expect(splitByMonth(items, "พ.ย.")).toEqual([
      { month: "", water: 330, electric: 4634.95, internet: 0, misc: 0 },
      { month: "", water: 620, electric: 3482.3, internet: 0, misc: 0 },
    ]);
  });
  it("มีชุดเดียวได้ 1 แถว ใช้เดือนจากใบเบิก", () => {
    expect(splitByMonth(items.slice(0, 2), "พ.ย.")).toEqual([{ month: "พ.ย.", water: 330, electric: 4634.95, internet: 0, misc: 0 }]);
  });
  it("อ่านเดือนจากชื่อรายการ", () => {
    const named = [{ name: "ค่าไฟฟ้า ต.ค.", amount: 5 }, { name: "ค่าน้ำประปา พฤศจิกายน", amount: 3 }];
    expect(splitByMonth(named, "ธ.ค.").map((r) => r.month)).toEqual(["ต.ค.", "พ.ย."]);
  });
  it("จับคู่ด้วยยอดถึงสตางค์", () => {
    expect(matchByAmount([request], 9067.25)).toHaveLength(1);
    expect(matchByAmount([request], 9067)).toHaveLength(0);
  });
});

import { findUtilityProject, fiscalMonthName, fiscalMonthOf, sumActual, type Traveler } from "@/lib/budget-items";

describe("ยอดใช้จริงจากระบบงบประมาณ", () => {
  const data = {
    projects: [{ id: 7, name: "โครงการค่าใช้จ่ายระบบสาธารณูปโภค", budget_amount: 61000 }],
    monthly_plans: [
      { project_id: 7, month: 2, actual_amount: "9067.25" },
      { project_id: 7, month: 3, actual_amount: null },
      { project_id: 8, month: 1, actual_amount: 500 },
    ],
  };

  it("นับเดือนตามปีงบประมาณ", () => {
    expect(fiscalMonthOf("2026-10-01")).toBe(1);
    expect(fiscalMonthOf("2026-11-30")).toBe(2);
    expect(fiscalMonthOf("2027-09-30")).toBe(12);
    expect(fiscalMonthName(2)).toBe("พ.ย.");
  });

  it("รวมเฉพาะโครงการสาธารณูปโภค และไม่นับเดือนของใบนี้เป็นเบิกครั้งก่อน", () => {
    const p = findUtilityProject(data)!;
    expect(sumActual(p.monthly)).toBe(9067.25);
    expect(sumActual(p.monthly, 2)).toBe(0);
    expect(sumActual(p.monthly, 3)).toBe(9067.25);
  });
});

describe("ประเภทจัดซื้อ/จัดจ้างจากระบบงบประมาณ", () => {
  const req = (description: string, amount: number, type: string) => ({ id: description + amount, date: "", description, amount, items: [], type });
  const requests = [
    req("โครงการทดสอบ ก", 111, "จัดซื้อ"),
    req("โครงการทดสอบ ก", 222, "จัดจ้าง"),
    req("โครงการทดสอบ ข", 333, "จัดจ้าง"),
    req("กิจกรรมทดสอบเดินทาง", 444, "ไปราชการ"),
  ];
  it("แปลงชื่อประเภท", () => {
    expect(kindFromBudgetType("จัดซื้อ")).toBe("buy");
    expect(kindFromBudgetType("จัดจ้าง")).toBe("hire");
    expect(kindFromBudgetType("ไปราชการ")).toBe("travel");
    expect(kindFromBudgetType("อื่นๆ")).toBe("other");
    expect(kindFromBudgetType("จัดซื้อ/จัดจ้าง")).toBe("other");
    expect(kindFromBudgetType("")).toBeNull();
  });
  it("จับคู่ด้วยยอดเงินและชื่อรายการ", () => {
    expect(budgetKindFor({ description: "จ่ายเงินโครงการทดสอบ ก", amount: 111 }, requests)).toBe("buy");
    expect(budgetKindFor({ description: "จ่ายเงินโครงการทดสอบ ก", amount: 222 }, requests)).toBe("hire");
    expect(budgetKindFor({ description: "จ่ายเงินโครงการทดสอบ ข", amount: 333 }, requests)).toBe("hire");
  });
  it("ไปราชการคืน travel ส่วนไม่พบยอดคืน null", () => {
    expect(budgetKindFor({ description: "จ่ายเงินกิจกรรมทดสอบเดินทาง", amount: 444 }, requests)).toBe("travel");
    expect(budgetKindFor({ description: "อะไรก็ได้", amount: 1 }, requests)).toBeNull();
  });
  it("ยอดซ้ำ ใช้ชื่อรายการแยก", () => {
    const dup = [req("ซื้อของทดสอบ", 500, "จัดซื้อ"), req("จ้างงานทดสอบ", 500, "จัดจ้าง")];
    expect(budgetKindFor({ description: "จ่ายเงินจ้างงานทดสอบ", amount: 500 }, dup)).toBe("hire");
  });
});

describe("คำขอไปราชการจากระบบงบประมาณ", () => {
  const travel = { department: "", project: "โครงการพัฒนาบุคลากร", activity: "ค่าพาหนะเดินทาง", purpose: "", fundType: "", responsible: "", travelers: [] as Traveler[], trip: {}, draft: {} };
  const r = (id: string, amount: number, activity: string) => ({ id, date: "", description: activity, amount, items: [], type: "ไปราชการ", travel: { ...travel, activity } });
  it("หาคำขอไปราชการด้วยยอดเงิน", () => {
    expect(travelRequestFor({ description: "จ่ายเงินโครงการพัฒนาบุคลากร", amount: 800 }, [r("1", 800, "ค่าพาหนะเดินทาง")])?.id).toBe("1");
    expect(travelRequestFor({ description: "x", amount: 1 }, [r("1", 800, "ก")])).toBeNull();
  });
  it("ยอดซ้ำ ใช้ชื่อกิจกรรมแยก ถ้าไม่ชัดคืน null", () => {
    const list = [r("1", 800, "ประชุมเขต"), r("2", 800, "อบรมครู")];
    expect(travelRequestFor({ description: "จ่ายเงินอบรมครู", amount: 800 }, list)?.id).toBe("2");
    expect(travelRequestFor({ description: "จ่ายเงินอื่น", amount: 800 }, list)).toBeNull();
  });
  it("จ่ายบางส่วน ยอดไม่ตรง ใช้ชื่อโครงการ/กิจกรรมจับคู่เมื่อได้คำขอเดียว", () => {
    const list = [r("1", 800, "ค่าพาหนะเดินทาง"), r("2", 500, "ประชุมเขต")];
    const e = { description: "จ่ายเงินโครงการพัฒนาบุคลากร กิจกรรมค่าเบี้ยเลี้ยงและที่พัก ค่าพาหนะเดินทาง", amount: 400 };
    expect(travelRequestFor(e, list)?.id).toBe("1");
  });
  it("เลขคำขอในรายการจับคู่แน่นอน แม้ยอดและชื่อซ้ำกัน", () => {
    const a = { ...r("17", 400, "ค่าเบี้ยเลี้ยง"), requestNo: "ดม017/2570" };
    const b = { ...r("18", 400, "ค่าเบี้ยเลี้ยง"), requestNo: "ดม018/2570" };
    const m = matchTravelRequest({ description: "จ่ายเงิน ค่าเบี้ยเลี้ยง (ดม 018/2570)", amount: 400 }, [a, b]);
    expect(m.request?.id).toBe("18");
    expect(m.via).toBe("key");
    expect(requestNoKey("ดม017/2570")).toBe("17/2570");
  });
  it("ยอด/ชื่อซ้ำและไม่มีเลขคำขอ ต้องไม่เดา · คำขอที่ผูกแล้วไม่ถูกเสนอซ้ำ", () => {
    const a = r("17", 400, "ค่าเบี้ยเลี้ยง");
    const b = r("18", 400, "ค่าเบี้ยเลี้ยง");
    const e = { description: "จ่ายเงินค่าเบี้ยเลี้ยง", amount: 400 };
    expect(matchTravelRequest(e, [a, b]).request).toBeNull();
    const m = matchTravelRequest(e, [a, b], { exclude: new Set(["17"]) });
    expect(m.request?.id).toBe("18");
    expect(m.via).toBe("auto");
    expect(matchTravelRequest(e, [a, b], { linkedId: "17" }).via).toBe("linked");
  });
  it("ยอดและชื่อซ้ำกัน แยกด้วยยอด/วันที่เบิกจริงที่บันทึกไว้", () => {
    const ra = r("17", 400, "ค่าเบี้ยเลี้ยง");
    const a = { ...ra, travel: { ...ra.travel, travelers: [{ name: "ก", position: "", days: 1, allowance: 0, lodging: 0, transport: 0, other: 0, note: "", total: 400 }] }, disbursement: { amount: 400, date: "2026-12-04" } };
    const b = r("18", 400, "ค่าเบี้ยเลี้ยง");
    const m = matchTravelRequest({ description: "จ่ายเงินค่าเบี้ยเลี้ยง", amount: 400, date: "2026-12-04" }, [b, a]);
    expect(m.request?.id).toBe("17");
    expect(m.via).toBe("disbursed");
    // วันที่ไม่ตรงแต่มีคำขอเดียวที่เบิกแล้ว: ให้คนยืนยัน
    expect(matchTravelRequest({ description: "x", amount: 400, date: "2026-12-05" }, [b, a]).via).toBe("auto");
  });
  it("ยอดผู้เดินทางไม่สอดคล้องกับยอดจ่าย ต้องให้คนยืนยัน และเลือกคำขอที่ยอดรวมตรงก่อน", () => {
    const withTotal = (id: string, total: number) => { const x = r(id, 400, "ค่าเบี้ยเลี้ยง"); return { ...x, travel: { ...x.travel, travelers: [{ name: "ก", position: "", days: 1, allowance: 0, lodging: 0, transport: 0, other: 0, note: "", total }] } }; };
    const a = { ...withTotal("17", 0), disbursement: { amount: 400, date: "2026-12-04" } };
    const b = withTotal("18", 400);
    const e = { description: "จ่ายเงินค่าเบี้ยเลี้ยง", amount: 400, date: "2026-12-04" };
    expect(matchTravelRequest(e, [a, b]).via).toBe("auto");
    expect(matchTravelRequest(e, [b]).request?.id).toBe("18");
  });
});
