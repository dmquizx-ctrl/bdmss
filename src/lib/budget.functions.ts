import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findUtilityProject, type BudgetRequest, type MonthActual, type TravelRequest, type Json } from "@/lib/budget-items";

const BUDGET_URL = "https://budgetdm.lovable.app/api/public/finance-export";

const TYPE_KEYS = ["type", "request_type", "requestType", "procurement_type", "procurementType", "category", "kind", "expense_type", "purchase_type"];
const TYPE_WORDS = /จัดซื้อ|จัดจ้าง|ไปราชการ/;

/** ประเภทของคำขอ (จัดซื้อ/จัดจ้าง/ไปราชการ) — ลองชื่อฟิลด์ที่น่าจะเป็นก่อน แล้วหาค่าข้อความที่เป็นชื่อประเภทจริง */
function typeOf(r: Record<string, unknown>): string {
  for (const k of TYPE_KEYS) {
    const v = r[k];
    if (typeof v === "string" && v.trim() && TYPE_WORDS.test(v)) return v.trim();
  }
  for (const v of Object.values(r)) {
    if (typeof v === "string" && v.length <= 20 && TYPE_WORDS.test(v)) return v.trim();
  }
  return "";
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const nm = (v: unknown) => Number(v) || 0;

function travelOf(r: Record<string, unknown>): TravelRequest | undefined {
  const t = r["travel"];
  if (!t || typeof t !== "object") return undefined;
  const o = t as Record<string, unknown>;
  const list = Array.isArray(o["travelers"]) ? (o["travelers"] as Record<string, unknown>[]) : [];
  const first = list[0]?.["trip"];
  return {
    department: str(o["department"]), project: str(o["project"]), activity: str(o["activity"]), purpose: str(o["purpose"]),
    fundType: str(o["fund_type"]), responsible: str(o["responsible"]),
    travelers: list.map((p) => ({
      name: str(p["name"]), position: str(p["position"]), days: nm(p["days"]), allowance: nm(p["allowance"]), lodging: nm(p["lodging"]),
      transport: nm(p["transport"]), other: nm(p["other"]), note: str(p["note"]), total: nm(p["total"]),
    })),
    trip: first && typeof first === "object" ? (first as Record<string, Json>) : {},
    draft: o["draft"] && typeof o["draft"] === "object" ? (o["draft"] as Record<string, Json>) : {},
  };
}

function disbursementOf(r: Record<string, unknown>): { amount: number; date: string } | undefined {
  const d = r["disbursement"];
  if (!d || typeof d !== "object") return undefined;
  const o = d as Record<string, unknown>;
  return { amount: nm(o["amount"]), date: str(o["date"]).slice(0, 10) };
}

async function fetchBudgetRequests(fiscalYear: number): Promise<{ requests: BudgetRequest[]; keys: string[] }> {
  const apiKey = process.env["BUDGET_EXPORT_API_KEY"]?.trim();
  if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ BUDGET_EXPORT_API_KEY");

  // ลองปี พ.ศ. ก่อน ถ้าระบบงบประมาณตอบ error (เช่น 500) ลองซ้ำ แล้วลองปี ค.ศ. อีกรอบ
  const attempts = [fiscalYear, fiscalYear, fiscalYear - 543];
  let res: Response | null = null;
  let lastError = "";
  for (const [n, fy] of attempts.entries()) {
    try {
      const url = new URL(BUDGET_URL);
      url.searchParams.set("fiscal_year", String(fy));
      const r = await fetch(url, { headers: { "x-api-key": apiKey } });
      if (r.ok) { res = r; break; }
      const detail = (await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120);
      lastError = `ระบบงบประมาณตอบกลับ ${r.status}${detail ? `: ${detail}` : ""}`;
      console.error("[budget] fiscal_year", fy, lastError);
      if (r.status === 401 || r.status === 403) break; // key ผิด ลองซ้ำไม่ช่วย
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      console.error("[budget] fiscal_year", fy, lastError);
    }
    if (n === 0) await new Promise((ok) => setTimeout(ok, 800));
  }
  if (!res) throw new Error(lastError || "เชื่อมต่อระบบงบประมาณไม่ได้");

  const body = (await res.json()) as { data?: { budget_requests?: unknown } };
  const list = body.data?.budget_requests;
  if (!Array.isArray(list)) throw new Error("ข้อมูลจากระบบงบประมาณไม่มี budget_requests");
  const rows = list as Record<string, unknown>[];
  return {
    keys: Array.from(new Set(rows.flatMap((r) => Object.keys(r)))),
    requests: rows.map((r) => ({
      type: typeOf(r),
      requestNo: str(r["request_no"]),
      status: str(r["status"]),
      travel: travelOf(r),
      disbursement: disbursementOf(r),
      id: String(r["id"] ?? ""),
      date: String(r["date"] ?? ""),
      description: String(r["description"] ?? ""),
      amount: Number(r["amount"]) || 0,
      items: (Array.isArray(r["items"]) ? (r["items"] as Record<string, unknown>[]) : []).map((i) => ({
        name: String(i["name"] ?? ""),
        amount: Number(i["amount"]) || 0,
      })),
    })),
  };
}

/**
 * ดึงคำขอใช้งบพร้อมรายการย่อยจากระบบงบประมาณ (ฝั่งเซิร์ฟเวอร์เท่านั้น)
 * ต้องตั้ง Secret ชื่อ BUDGET_EXPORT_API_KEY = ค่า FINANCE_READ_API_KEY ของระบบงบประมาณ
 */
export const getBudgetRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }): Promise<BudgetRequest[]> => (await fetchBudgetRequests(data.fiscalYear)).requests);

export type BudgetKindsInfo = { requests: BudgetRequest[]; keys: string[] };

/** คำขอพร้อมประเภทจากระบบงบประมาณ + รายชื่อฟิลด์ที่ระบบส่งมา (ไว้ตรวจเมื่อไม่พบประเภท) */
export const getBudgetKinds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }): Promise<BudgetKindsInfo> => fetchBudgetRequests(data.fiscalYear));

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

type Row = Record<string, Json>;
export type BudgetOverview = {
  projects: Row[];
  monthlyPlans: Row[];
  /** ชื่อกลุ่มข้อมูลระดับบนทั้งหมดที่ระบบงบประมาณส่งมา พร้อมจำนวนแถว (ไว้ตรวจโครงสร้าง) */
  sections: { key: string; count: number | null }[];
  fiscalYearUsed: number;
};

/** ภาพรวมโครงการ/กิจกรรมและยอดใช้จริงรายเดือนจากระบบงบประมาณ (อ่านอย่างเดียว ฝั่งเซิร์ฟเวอร์เท่านั้น) */
export const getBudgetOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }): Promise<BudgetOverview> => {
    const apiKey = process.env["BUDGET_EXPORT_API_KEY"]?.trim();
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ BUDGET_EXPORT_API_KEY");
    let lastError = "";
    for (const [n, fy] of [data.fiscalYear, data.fiscalYear, data.fiscalYear - 543].entries()) {
      try {
        const url = new URL(BUDGET_URL);
        url.searchParams.set("fiscal_year", String(fy));
        const res = await fetch(url, { headers: { "x-api-key": apiKey } });
        if (res.ok) {
          const body = (await res.json()) as { data?: Record<string, unknown> };
          const d = body.data ?? {};
          const rows = (k: string) => (Array.isArray(d[k]) ? (d[k] as Row[]) : []);
          return {
            projects: rows("projects"),
            monthlyPlans: rows("monthly_plans"),
            sections: Object.entries(d).map(([key, v]) => ({ key, count: Array.isArray(v) ? v.length : null })),
            fiscalYearUsed: fy,
          };
        }
        lastError = `ระบบงบประมาณตอบกลับ ${res.status}`;
        if (res.status === 401 || res.status === 403) break;
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
      if (n === 0) await new Promise((ok) => setTimeout(ok, 800));
    }
    throw new Error(lastError || "เชื่อมต่อระบบงบประมาณไม่ได้");
  });
