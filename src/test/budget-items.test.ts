import { describe, expect, it } from "vitest";

import { matchByAmount, splitByMonth, splitUtilityItems } from "@/lib/budget-items";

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

import { findUtilityProject, fiscalMonthName, fiscalMonthOf, sumActual } from "@/lib/budget-items";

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
