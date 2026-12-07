import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const EXPORT_URL = "https://pgfkauiwkrgtnzhadcfr.supabase.co/functions/v1/export-data";
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

function extractRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body as Record<string, unknown>[];
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    for (const key of ["data", "rows", "items", "records", "results", "budget_requests"]) {
      if (Array.isArray(o[key])) return o[key] as Record<string, unknown>[];
    }
  }
  throw new Error(`รูปแบบข้อมูลที่ได้จาก export-data ไม่ใช่รายการ: ${JSON.stringify(body).slice(0, 300)}`);
}

/**
 * ดึงคำขอใช้งบประมาณ (budget_requests) จากทะเบียนคู่จ่ายผ่าน export-data
 * ทำฝั่งเซิร์ฟเวอร์เท่านั้น เพื่อไม่ให้ API key หลุดไปที่เบราว์เซอร์
 * ต้องตั้ง Secret ชื่อ LEDGER_EXPORT_API_KEY (ค่าเดียวกับ EXPORT_API_KEY ของทะเบียนคู่จ่าย)
 */
export const getLedgerExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fiscalYear: number }) => input)
  .handler(async ({ data }) => {
    const apiKey = process.env["LEDGER_EXPORT_API_KEY"];
    if (!apiKey) throw new Error("ยังไม่ได้ตั้งค่า Secret ชื่อ LEDGER_EXPORT_API_KEY");

    const all: Record<string, unknown>[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const url = new URL(EXPORT_URL);
      url.searchParams.set("type", "budget_requests");
      url.searchParams.set("fiscal_year", String(data.fiscalYear));
      url.searchParams.set("limit", String(PAGE_SIZE));
      url.searchParams.set("offset", String(page * PAGE_SIZE));
      const res = await fetch(url, { headers: { "x-api-key": apiKey } });
      if (!res.ok) {
        throw new Error(`export-data ตอบกลับ ${res.status}: ${(await res.text()).slice(0, 300)}`);
      }
      const rows = extractRows(await res.json());
      all.push(...rows);
      if (rows.length < PAGE_SIZE) break;
    }
    return all;
  });
