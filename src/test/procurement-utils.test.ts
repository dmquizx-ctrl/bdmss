import { describe, expect, it } from "vitest";

import { mapLedgerRows, parseCsv, parseCsvTable } from "@/lib/ledger";
import { addDaysIso, evidenceCountFor, formatThaiDate, guessJobKind, interestReturnMemoDefaults, projectLabel, thaiBahtText, thaiMonthsText, toThaiDigits } from "@/lib/procurement-utils";

describe("procurement utils", () => {
  it("reads baht amounts in Thai", () => {
    expect(thaiBahtText(500)).toBe("ห้าร้อยบาทถ้วน");
    expect(thaiBahtText(2000)).toBe("สองพันบาทถ้วน");
    expect(thaiBahtText(121)).toBe("หนึ่งร้อยยี่สิบเอ็ดบาทถ้วน");
    expect(thaiBahtText(2500.5)).toBe("สองพันห้าร้อยบาทห้าสิบสตางค์");
  });

  it("formats Thai dates and adds days", () => {
    expect(formatThaiDate("2026-08-27")).toBe("27 สิงหาคม 2569");
    expect(addDaysIso("2026-08-27", 6)).toBe("2026-09-02");
  });

  it("guesses purchase vs hire from the description", () => {
    expect(guessJobKind("ซื้อวัสดุสำนักงาน")).toBe("buy");
    expect(guessJobKind("จ้างซ่อมแอร์")).toBe("hire");
    expect(guessJobKind("จ่ายเงินโครงการทัศนศึกษา")).toBe("unknown");
    expect(guessJobKind("จ่ายเงินดอกเบี้ยคืนคลัง")).toBe("memo");
    expect(guessJobKind("จ่ายเงินค่าอาหารกลางวัน งวดที่ 3")).toBe("lunch");
    expect(guessJobKind("ส่งคืนดอกเบี้ยเงินอุดหนุนอาหารกลางวัน")).toBe("memo");
    expect(guessJobKind("จ่ายเงินคืน อบต")).toBe("memo");
  });
});

describe("ชุดเอกสารสาธารณูปโภค", () => {
  it("หลักฐานเดือนละ 2 ฉบับ", () => {
    expect(evidenceCountFor(1)).toBe(2);
    expect(evidenceCountFor(2)).toBe(4);
    expect(evidenceCountFor(0)).toBe(2);
  });
  it("เรียบเรียงชื่อเดือนและปี พ.ศ.", () => {
    expect(thaiMonthsText(["พ.ย."], "2026-12-08")).toBe("พฤศจิกายน พ.ศ. 2569");
    expect(thaiMonthsText(["ต.ค.", "พ.ย."], "2026-12-08")).toBe("ตุลาคมและพฤศจิกายน พ.ศ. 2569");
    expect(thaiMonthsText(["ต.ค.", "พ.ย.", "ธ.ค."], "2026-12-08")).toBe("ตุลาคม พฤศจิกายน และธันวาคม พ.ศ. 2569");
    expect(thaiMonthsText(["ธ.ค.", "ม.ค."], "2027-01-10")).toBe("ธันวาคมและมกราคม");
    expect(thaiMonthsText([""], "2026-12-08")).toBe("");
  });
  it("แปลงเลขอารบิกเป็นเลขไทย", () => {
    expect(toThaiDigits("คม008/2570 วันที่ 8 ธ.ค. 2569")).toBe("คม๐๐๘/๒๕๗๐ วันที่ ๘ ธ.ค. ๒๕๖๙");
    expect(toThaiDigits("ไม่มีตัวเลข")).toBe("ไม่มีตัวเลข");
  });
  it("ข้อความตั้งต้นบันทึกคืนดอกเบี้ย ใส่ยอดเงินและตัวอักษรให้ตรง", () => {
    const m = interestReturnMemoDefaults(52.43, "โรงเรียนบ้านดอนมูล");
    expect(m.enclosure).toBe("เงินดอกเบี้ยเงินอุดหนุนค่าอาหารกลางวัน จำนวน 52.43 บาท (ห้าสิบสองบาทสี่สิบสามสตางค์)");
    expect(m.paragraphs).toHaveLength(3);
    expect(m.paragraphs[1]).toContain("โรงเรียนบ้านดอนมูลขอส่งคืนเงินดอกเบี้ย");
  });
  it("ใส่คำว่าโครงการให้พอดี ไม่ซ้ำ", () => {
    expect(projectLabel("ทัศนศึกษา")).toBe("โครงการทัศนศึกษา");
    expect(projectLabel("โครงการทัศนศึกษา")).toBe("โครงการทัศนศึกษา");
    expect(projectLabel("")).toBe("โครงการ");
  });
});

describe("ledger mapping", () => {
  it("keeps expenses only and converts Thai dates", () => {
    const csv = "เลขที่,วันที่,รายการ,ประเภท,จำนวนเงิน\nบค16/70,04/12/2569,จ่ายเงินโครงการ,รายจ่าย,\"3,780.00\"\nรบ3/70,03/12/2569,รับเงิน,รายรับ,10000\n";
    const rows = mapLedgerRows(parseCsv(csv));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ref: "บค16/70", date: "2026-12-04", amount: 3780 });
  });
});

import { thaiDigitsInHtml } from "@/lib/procurement-utils";
describe("thaiDigitsInHtml", () => {
  it("แปลงเฉพาะข้อความ ไม่แตะแท็ก/สไตล์/เอนทิตี", () => {
    const html = '<style>.a{width:20mm}</style><p style="width:20mm">วันที่ 8 ธ.ค. 2569&#160;&nbsp;1,234.50</p><script>var x=1;</script>';
    expect(thaiDigitsInHtml(html)).toBe('<style>.a{width:20mm}</style><p style="width:20mm">วันที่ ๘ ธ.ค. ๒๕๖๙&#160;&nbsp;๑,๒๓๔.๕๐</p><script>var x=1;</script>');
  });
});

describe("parseCsvTable", () => {
  it("แปลง CSV เป็นตารางแถว × คอลัมน์ รองรับเครื่องหมายคำพูดและบรรทัดว่าง", () => {
    expect(parseCsvTable('วันที่,เมนู\n1/12/2569,"ข้าวผัด, ไข่ดาว"\n\n2/12/2569,แกงจืด\n')).toEqual([
      ["วันที่", "เมนู"],
      ["1/12/2569", "ข้าวผัด, ไข่ดาว"],
      ["2/12/2569", "แกงจืด"],
    ]);
  });
});
