/** รายการย่อยค่าสาธารณูปโภคจากระบบงบประมาณ (budgetdm) — ใช้เติมตารางในชุดเอกสารสาธารณูปโภคเท่านั้น */
export type BudgetItem = { name: string; amount: number };
export type BudgetRequest = { id: string; date: string; description: string; amount: number; items: BudgetItem[] };
export type UtilAmounts = { water: number; electric: number; internet: number; misc: number };

const satang = (n: number) => Math.round(n * 100);

/** แยกรายการย่อยลงช่อง น้ำ / ไฟ / อินเทอร์เน็ต / เบ็ดเตล็ด ตามชื่อรายการ */
export function splitUtilityItems(items: BudgetItem[]): UtilAmounts {
  const sum = { water: 0, electric: 0, internet: 0, misc: 0 };
  for (const it of items) {
    const key = /อินเ[ทต]อร์เน็ต|ค่าเน็ต|internet/i.test(it.name)
      ? "internet"
      : /ประปา|ค่าน้ำ(?!มัน)/.test(it.name)
        ? "water"
        : /ไฟฟ้า|ค่าไฟ/.test(it.name)
          ? "electric"
          : "misc";
    sum[key] += satang(it.amount);
  }
  return { water: sum.water / 100, electric: sum.electric / 100, internet: sum.internet / 100, misc: sum.misc / 100 };
}

/** คำขอที่มีรายการย่อยเป็นค่าน้ำ/ไฟ/อินเทอร์เน็ต */
export function utilityRequests(requests: BudgetRequest[]): BudgetRequest[] {
  return requests.filter((r) => {
    const s = splitUtilityItems(r.items);
    return /สาธารณูปโภค/.test(r.description) ? r.items.length > 0 : s.water + s.electric + s.internet > 0;
  });
}

/** คำขอที่ยอดตรงกับใบเบิกถึงระดับสตางค์ */
export function matchByAmount(requests: BudgetRequest[], amount: number): BudgetRequest[] {
  return utilityRequests(requests).filter((r) => satang(r.amount) === satang(amount));
}

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const FULL_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** เดือนที่เขียนไว้ในชื่อรายการ เช่น "ค่าไฟฟ้า ต.ค." หรือ "ค่าไฟฟ้า ตุลาคม" (ไม่มีคืน "") */
function monthInName(name: string): string {
  const i = MONTHS.findIndex((m, n) => name.includes(m) || name.includes(FULL_MONTHS[n] ?? m));
  return MONTHS[i] ?? "";
}

/**
 * แยกเป็นแถวละเดือน
 * - ชื่อรายการระบุเดือนครบทุกรายการ: จัดกลุ่มตามเดือนนั้น
 * - ไม่ระบุ: ค่าประเภทเดียวกันครั้งที่ 1 ลงแถวแรก ครั้งที่ 2 ลงแถวที่สอง (ตามลำดับที่บันทึก)
 *   ถ้ามีแถวเดียวใช้ fallbackMonth ถ้าหลายแถวเว้นชื่อเดือนไว้ให้ผู้ใช้กรอก (ไม่เดาเอง)
 */
export function splitByMonth(items: BudgetItem[], fallbackMonth: string): (UtilAmounts & { month: string })[] {
  const named = items.length > 0 && items.every((it) => monthInName(it.name));
  const seen: Record<string, number> = {};
  const groups = new Map<string, BudgetItem[]>();
  for (const it of items) {
    let key = monthInName(it.name);
    if (!named) {
      const s = splitUtilityItems([it]);
      const kind = s.water ? "water" : s.electric ? "electric" : s.internet ? "internet" : "misc";
      // เบ็ดเตล็ดไม่ใช้ตัดสินจำนวนเดือน รวมไว้แถวแรก
      const n = kind === "misc" ? 0 : (seen[kind] ?? 0);
      seen[kind] = n + 1;
      key = String(n);
    }
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  const single = groups.size === 1;
  return [...groups].map(([key, group]) => ({
    month: named ? key : single ? fallbackMonth : "",
    ...splitUtilityItems(group),
  }));
}
