import { describe, expect, it } from "vitest";

import { addRice, parseDateCell, parseLunchTable } from "@/lib/lunch-import";

describe("lunch import", () => {
  it("reads Excel dates, Thai text dates and numeric dates", () => {
    expect(parseDateCell(new Date(Date.UTC(2026, 11, 1)))).toBe("2026-12-01");
    expect(parseDateCell("2 ธันวาคม 2569")).toBe("2026-12-02");
    expect(parseDateCell("วันพุธที่ 9 ธ.ค. 69")).toBe("2026-12-09");
    expect(parseDateCell("10/12/2569")).toBe("2026-12-10");
    expect(parseDateCell("2026-12-11")).toBe("2026-12-11");
    expect(parseDateCell("๑๔ ธันวาคม ๒๕๖๙")).toBe("2026-12-14");
    expect(parseDateCell(46373)).toBe("2026-12-17");
    expect(parseDateCell("พุธ")).toBeNull();
    expect(parseDateCell("31/02/2569")).toBeNull();
  });

  it("maps template columns, skips holidays and joins menu lines", () => {
    const table = [
      ["สัปดาห์", "วัน", "วัน/เดือน/ปี", "เมนูอาหาร", "ของหวาน/ผลไม้"],
      [1, "อังคาร", "1 ธันวาคม 2569", "แกงเขียวหวานไก่", "ลอดช่อง"],
      ["", "พุธ", "2 ธันวาคม 2569", "หยุด", ""],
      ["", "พฤหัสบดี", "3 ธันวาคม 2569", "ข้าวซอยไก่", "แตงโม"],
    ];
    const r = parseLunchTable(table);
    expect(r.rows).toEqual([
      { date: "2026-12-01", menu: "แกงเขียวหวานไก่\nลอดช่อง" },
      { date: "2026-12-03", menu: "ข้าวซอยไก่\nแตงโม" },
    ]);
    expect(r.holidays).toEqual(["2026-12-02"]);
  });

  it("supports the downloadable template with a holiday column", () => {
    const table = [
      ["วันที่", "วัน", "เมนู 1", "เมนู 2", "เมนู 3", "หยุด (พิมพ์ x)"],
      [new Date(Date.UTC(2026, 11, 7)), null, "ลาบหมู", "ผัดกะเพรา", "ฟักทองแกงบวด", null],
      [new Date(Date.UTC(2026, 11, 16)), null, null, null, null, "x"],
    ];
    const r = parseLunchTable(table);
    expect(r.rows).toEqual([{ date: "2026-12-07", menu: "ลาบหมู\nผัดกะเพรา\nฟักทองแกงบวด" }]);
    expect(r.holidays).toEqual(["2026-12-16"]);
  });

  it("adds plain rice only when the day has no rice or noodles", () => {
    expect(addRice("แกงจืดหมูสับ\nฝรั่ง")).toBe("ข้าวสวยขาว\nแกงจืดหมูสับ\nฝรั่ง");
    expect(addRice("ข้าวซอยไก่\nแตงโม")).toBe("ข้าวซอยไก่\nแตงโม");
    expect(addRice("ขนมจีนน้ำเงี้ยว")).toBe("ขนมจีนน้ำเงี้ยว");
  });
});
