import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { BudgetRequest } from "@/lib/budget-items";

const BUDGET_URL = "https://budgetdm.lovable.app/api/public/finance-export";

/**
 * ดึงคำขอใช้งบพร้อมรายการย่อยจากระบบงบประมาณ (ฝั่งเซิร์ฟเวอร์เท่านั้น)
 * ต้องตั้ง Secret ชื่อ BUDGET_EXPORT_API_KEY = ค่า FINANCE_READ_API_KEY ของระบบงบประมาณ
 */
export const getBudgetRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }): Promise<BudgetRequest[]> => {
    const apiKey = process.env["BUDGET_EXPORT_API_KEY"]?.trim();
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ BUDGET_EXPORT_API_KEY");

    const url = new URL(BUDGET_URL);
    url.searchParams.set("fiscal_year", String(data.fiscalYear));
    const res = await fetch(url, { headers: { "x-api-key": apiKey } });
    if (!res.ok) throw new Error(`ระบบงบประมาณตอบกลับ ${res.status}`);

    const body = (await res.json()) as { data?: { budget_requests?: unknown } };
    const list = body.data?.budget_requests;
    if (!Array.isArray(list)) throw new Error("ข้อมูลจากระบบงบประมาณไม่มี budget_requests");
    return (list as Record<string, unknown>[]).map((r) => ({
      id: String(r["id"] ?? ""),
      date: String(r["date"] ?? ""),
      description: String(r["description"] ?? ""),
      amount: Number(r["amount"]) || 0,
      items: (Array.isArray(r["items"]) ? (r["items"] as Record<string, unknown>[]) : []).map((i) => ({
        name: String(i["name"] ?? ""),
        amount: Number(i["amount"]) || 0,
      })),
    }));
  });

export type UtilityBudget = { amount: number | null; source: string; keys: string[] };

const BUDGET_FIELDS = ["budget", "budget_amount", "allocated", "allocated_amount", "allocation", "approved_budget", "total_budget", "planned_amount", "budget_total"];
const NAME_FIELDS = ["name", "title", "project_name", "project", "description"];

/** หาโครงการค่าสาธารณูปโภคในข้อมูลที่ระบบงบประมาณส่งมา (ไม่นับ budget_requests) แล้วอ่านยอดงบที่ตั้งไว้ */
function findProjectBudget(node: unknown, skipKey = "budget_requests", depth = 0): { name: string; amount: number } | null {
  if (depth > 4 || node === null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const el of node) {
      if (el && typeof el === "object" && !Array.isArray(el)) {
        const o = el as Record<string, unknown>;
        const name = NAME_FIELDS.map((k) => o[k]).find((v) => typeof v === "string" && /สาธารณูปโภค/.test(v)) as string | undefined;
        const field = BUDGET_FIELDS.find((k) => o[k] !== undefined && o[k] !== null && Number.isFinite(Number(o[k])));
        if (name && field) return { name, amount: Number(o[field]) };
      }
      const deeper = findProjectBudget(el, skipKey, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  }
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === skipKey) continue;
    const found = findProjectBudget(v, skipKey, depth + 1);
    if (found) return found;
  }
  return null;
}

/** งบที่ได้รับจัดสรรของโครงการค่าสาธารณูปโภค จากระบบงบประมาณ (ฝั่งเซิร์ฟเวอร์เท่านั้น) */
export const getUtilityBudget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }): Promise<UtilityBudget> => {
    const apiKey = process.env["BUDGET_EXPORT_API_KEY"]?.trim();
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ BUDGET_EXPORT_API_KEY");
    const url = new URL(BUDGET_URL);
    url.searchParams.set("fiscal_year", String(data.fiscalYear));
    const res = await fetch(url, { headers: { "x-api-key": apiKey } });
    if (!res.ok) throw new Error(`ระบบงบประมาณตอบกลับ ${res.status}`);
    const body = (await res.json()) as { data?: Record<string, unknown> };
    const keys = Object.keys(body.data ?? {});
    const found = findProjectBudget(body.data);
    return found ? { amount: found.amount, source: found.name, keys } : { amount: null, source: "", keys };
  });
