import { describe, expect, it } from "vitest";

import { matchByAmount, splitUtilityItems } from "@/lib/budget-items";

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
  it("จับคู่ด้วยยอดถึงสตางค์", () => {
    expect(matchByAmount([request], 9067.25)).toHaveLength(1);
    expect(matchByAmount([request], 9067)).toHaveLength(0);
  });
});
