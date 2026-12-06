import { describe, expect, it } from "vitest";

import { mapLedgerRows, parseCsv } from "@/lib/ledger";
import { addDaysIso, formatThaiDate, guessJobKind, thaiBahtText } from "@/lib/procurement-utils";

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
