import { createServerFn } from "@tanstack/react-start";

import type { Json } from "@/lib/budget-items";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** โปรแกรมการเงิน (voucher-log) — ทะเบียนคู่จ่ายจริง มีเลข บค (voucher_number) และวันที่เบิก */
const EXPORT_URL = "https://pgfkauiwkrgtnzhadcfr.supabase.co/functions/v1/export-data";

function extractRows(body: unknown): Record<string, Json>[] {
  if (Array.isArray(body)) return body as Record<string, Json>[];
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    // export-data ห่อข้อมูลเป็น { data: [...] } (ดึงเป็นหน้า ๆ ละไม่เกิน 1000 แถว)
    if (o["data"] && typeof o["data"] === "object" && !Array.isArray(o["data"])) return extractRows(o["data"]);
    for (const key of ["budget_requests", "data", "rows", "items", "records", "results", "transactions", "entries", "payments", "expenses", "finance"]) {
      if (Array.isArray(o[key])) return o[key] as Record<string, Json>[];
    }
    // ไม่รู้ชื่อคีย์: ใช้อาร์เรย์ของอ็อบเจกต์ตัวแรกที่พบ
    for (const v of Object.values(o)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as Record<string, Json>[];
    }
  }
  throw new Error(`รูปแบบข้อมูลที่ได้จาก finance-export ไม่ใช่รายการ: ${JSON.stringify(body).slice(0, 300)}`);
}

/**
 * ดึงรายการรับ–จ่ายจากทะเบียนคู่จ่าย (finance-export) ตามปีงบประมาณ
 * ทำฝั่งเซิร์ฟเวอร์เท่านั้น เพื่อไม่ให้ API key หลุดไปที่เบราว์เซอร์
 * ต้องตั้ง Secret ชื่อ FINANCE_EXPORT_API_KEY = ค่า EXPORT_API_KEY ของโปรแกรมการเงิน (ห้ามเขียนคีย์ลงในโค้ด)
 */
export const getLedgerExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }) => {
    const apiKey = process.env["FINANCE_EXPORT_API_KEY"]?.trim();
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ FINANCE_EXPORT_API_KEY");

    const rows: Record<string, Json>[] = [];
    let offset = 0;
    // ดึงทีละ 1000 แถวจนครบ (กันวนไม่รู้จบด้วยเพดาน 50 หน้า)
    for (let page = 0; page < 50; page++) {
      const url = new URL(EXPORT_URL);
      url.searchParams.set("type", "payment_register");
      url.searchParams.set("fiscal_year", String(data.fiscalYear));
      url.searchParams.set("limit", "1000");
      url.searchParams.set("offset", String(offset));
      const res = await fetch(url, { headers: { "x-api-key": apiKey } });
      if (!res.ok) {
        throw new Error(`export-data ตอบกลับ ${res.status}: ${(await res.text()).slice(0, 300)}`);
      }
      const body = (await res.json()) as { data?: unknown; pagination?: { has_more?: boolean; next_offset?: number | null } };
      rows.push(...extractRows(body));
      const next = body.pagination?.next_offset;
      if (!body.pagination?.has_more || typeof next !== "number") break;
      offset = next;
    }
    return rows;
  });
