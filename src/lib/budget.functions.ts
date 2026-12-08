import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findUtilityProject, type BudgetRequest, type MonthActual } from "@/lib/budget-items";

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

export type UtilityBudget = { amount: number | null; source: string; keys: string[]; monthly: MonthActual[] };

/** งบที่ตั้งไว้และยอดใช้จริงของโครงการค่าสาธารณูปโภค จากระบบงบประมาณ (ฝั่งเซิร์ฟเวอร์เท่านั้น) */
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
    const found = findUtilityProject(body.data);
    return found ? { ...found, keys } : { amount: null, source: "", keys, monthly: [] };
  });
