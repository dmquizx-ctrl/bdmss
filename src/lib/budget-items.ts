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
