/**
 * งานอาหารกลางวันที่ "ยังไม่มีเลข บค"
 *
 * เลข บค ออกจากโปรแกรมการเงินตอนลงสมุดคู่จ่ายเท่านั้น พัสดุจึงเคยเปิดงานอาหารกลางวันไม่ได้จนกว่าการเงินจะลงรายการ
 * ที่นี่ดึงคำขออาหารกลางวันจากระบบงบประมาณ (มีเลขคำขอ ดม…/ปี อยู่ก่อนเบิก) มาเป็นรายการ "รอเลข บค"
 * ให้เตรียมเอกสารล่วงหน้าได้ และจับคู่กับรายการในทะเบียนเมื่อการเงินลงสมุดแล้ว
 */
import { requestNoKey, type BudgetRequest } from "./budget-items";
import type { LedgerEntry } from "./ledger";

/** ข้อความที่พิมพ์ลงช่อง "ที่" ของเอกสารระหว่างยังไม่มีเลข บค (เว้นให้เขียนเพิ่มเอง) */
export const PENDING_REF_TEXT = "……………………";

const satang = (n: number) => Math.round(n * 100);

/** คำขอที่ยังใช้ได้ — ถ้าระบบงบประมาณไม่ส่งสถานะมา (รุ่นเก่า) ถือว่าใช้ได้ */
export function isActiveRequest(r: BudgetRequest): boolean {
  const s = (r.status ?? "").trim().toLowerCase();
  return !s || s === "submitted" || s === "approved";
}

export function isLunchRequest(r: BudgetRequest): boolean {
  return /อาหารกลางวัน/.test([r.description, r.type ?? "", ...r.items.map((i) => i.name)].join(" "));
}

export type LunchPlan = {
  /** รายการรอเลข บค (สร้างเป็น LedgerEntry เสมือน ref = เลขคำขอ) */
  pending: LedgerEntry[];
  /** เลขคำขอ -> รายการในทะเบียนที่จับคู่ได้แล้ว */
  matched: Map<string, LedgerEntry>;
};

/**
 * จับคู่คำขออาหารกลางวันกับรายการในทะเบียนคู่จ่าย เรียงจากแน่นอนที่สุด
 * 1) links = เจ้าหน้าที่ผูกเอง  2) มีเลขคำขอเขียนอยู่ในรายการของทะเบียน
 * 3) ยอดเงินเท่ากัน (ยอดคำขอ หรือยอดเบิกจริงที่บันทึกไว้) และวันที่ในทะเบียนไม่ก่อนวันที่คำขอ — ใช้รายการที่เก่าสุดก่อน
 */
export function planLunch(
  requests: BudgetRequest[],
  entries: LedgerEntry[],
  isLunchEntry: (e: LedgerEntry) => boolean,
  links: Record<string, string> = {},
): LunchPlan {
  const reqs = requests
    .map((r) => ({ r, no: (r.requestNo ?? "").trim() }))
    .filter(({ r, no }) => no && isLunchRequest(r) && isActiveRequest(r))
    .sort((a, b) => (a.r.date || "").localeCompare(b.r.date || "") || a.no.localeCompare(b.no));
  const byRef = new Map(entries.map((e) => [e.ref, e]));
  const taken = new Set<string>();
  const matched = new Map<string, LedgerEntry>();
  const take = (no: string, e: LedgerEntry | undefined) => {
    if (!e || taken.has(e.ref)) return false;
    taken.add(e.ref);
    matched.set(no, e);
    return true;
  };

  for (const { no } of reqs) {
    const linked = links[no];
    if (linked) take(no, byRef.get(linked));
  }
  for (const { no } of reqs) {
    if (matched.has(no)) continue;
    const key = requestNoKey(no);
    if (!key) continue;
    take(no, entries.find((e) => !taken.has(e.ref) && requestNoKey(`${e.description} ${e.typeText}`) === key));
  }
  const byDate = [...entries].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  for (const { r, no } of reqs) {
    if (matched.has(no)) continue;
    const amounts = new Set([satang(r.amount), ...(r.disbursement ? [satang(r.disbursement.amount)] : [])]);
    take(no, byDate.find((e) => !taken.has(e.ref) && isLunchEntry(e) && amounts.has(satang(e.amount)) && (!e.date || !r.date || e.date >= r.date)));
  }

  const pending: LedgerEntry[] = reqs
    .filter(({ no }) => !matched.has(no))
    .map(({ r, no }) => ({
      ref: no,
      date: r.date.slice(0, 10),
      description: r.description,
      amount: r.amount,
      category: "",
      group: "",
      typeText: "อาหารกลางวัน",
      pending: true,
      requestNo: no,
    }));
  return { pending, matched };
}
