import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** ทะเบียนคู่จ่าย (budgetdm) — รายการรับ–จ่ายจริง มีเลข บค และวันที่เบิก */
const EXPORT_URL = "https://budgetdm.lovable.app/api/public/finance-export";

function extractRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body as Record<string, unknown>[];
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    // finance-export ห่อข้อมูลเป็น { data: { budget_requests: [...] } }
    if (o["data"] && typeof o["data"] === "object" && !Array.isArray(o["data"])) return extractRows(o["data"]);
    for (const key of ["budget_requests", "data", "rows", "items", "records", "results", "transactions", "entries", "payments", "expenses", "finance"]) {
      if (Array.isArray(o[key])) return o[key] as Record<string, unknown>[];
    }
    // ไม่รู้ชื่อคีย์: ใช้อาร์เรย์ของอ็อบเจกต์ตัวแรกที่พบ
    for (const v of Object.values(o)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as Record<string, unknown>[];
    }
  }
  throw new Error(`รูปแบบข้อมูลที่ได้จาก finance-export ไม่ใช่รายการ: ${JSON.stringify(body).slice(0, 300)}`);
}

/**
 * ดึงรายการรับ–จ่ายจากทะเบียนคู่จ่าย (finance-export) ตามปีงบประมาณ
 * ทำฝั่งเซิร์ฟเวอร์เท่านั้น เพื่อไม่ให้ API key หลุดไปที่เบราว์เซอร์
 * ต้องตั้ง Secret ชื่อ FINANCE_EXPORT_API_KEY (ห้ามเขียนคีย์ลงในโค้ด)
 */
export const getLedgerExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }) => {
    const apiKey = process.env["FINANCE_EXPORT_API_KEY"]?.trim();
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ FINANCE_EXPORT_API_KEY");

    const url = new URL(EXPORT_URL);
    url.searchParams.set("fiscal_year", String(data.fiscalYear));
    // ส่งคีย์ทั้งสองรูปแบบที่พบบ่อย (เซิร์ฟเวอร์อ่านอย่างใดอย่างหนึ่ง)
    const res = await fetch(url, { headers: { "x-api-key": apiKey, Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) {
      throw new Error(`finance-export ตอบกลับ ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    return extractRows(await res.json());
  });
