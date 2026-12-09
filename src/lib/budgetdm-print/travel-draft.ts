import type { BudgetRequest } from "@/lib/budget-items";
import { buildMemoHtml } from "./request-memo-html";
import { num, travelerTotal, type RequestDraft, type RequestItem, type RequestTraveler } from "./request-core";

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const sn = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));
const isBlankItem = (i: RequestItem) => !i.name?.trim() && !num(i.unit_price);

/** คำขอไปราชการจากระบบงบประมาณ -> ข้อมูลสำหรับสร้างเอกสารพิมพ์ */
export function travelDraftOf(req: BudgetRequest): RequestDraft | null {
  const d = req.travel?.draft;
  if (!d || !Object.keys(d).length) return null;
  const items = (Array.isArray(d["items"]) ? d["items"] : []) as RequestItem[];
  const travelers = (Array.isArray(d["travelers"]) ? d["travelers"] : []) as RequestTraveler[];
  return {
    doc_no: sn(d["doc_no"]), doc_date: s(d["doc_date"]), group_name: sn(d["group_name"]),
    request_type: s(d["request_type"]) || "ไปราชการ", purpose: sn(d["purpose"]), amount: Number(d["amount"]) || 0,
    project_name: sn(d["project_name"]), activity_name: sn(d["activity_name"]),
    allocated_amount: Number(d["allocated_amount"]) || 0, used_amount: Number(d["used_amount"]) || 0,
    fund_type: sn(d["fund_type"]), responsible_name: sn(d["responsible_name"]), items, travelers,
  };
}

/** HTML ของบันทึกข้อความไปราชการ + ใบเบิกทั้งชุด (เหมือนที่พิมพ์ในระบบงบประมาณ) */
export function buildTravelPrintHtml(draft: RequestDraft): string {
  const travelSum = draft.travelers.reduce((t, p) => t + travelerTotal(p), 0);
  const amount = travelSum > 0 ? travelSum : num(draft.amount);
  const remainingAfter = num(draft.allocated_amount) - num(draft.used_amount) - amount;
  const showItems = draft.items.some((i) => !isBlankItem(i));
  return buildMemoHtml({ draft, amount, remainingAfter, isTravel: true, showItems });
}
