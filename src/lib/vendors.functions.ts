import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanVendor, rowToVendor, vendorToRow, type VendorFields, type VendorRecord, type VendorRow } from "@/lib/vendors";

/**
 * รายชื่อผู้ขายกลาง (ตาราง public.vendors) — ทุกเครื่องที่ล็อกอินเห็นชุดเดียวกัน
 * ตารางนี้ยังไม่อยู่ในไฟล์ชนิดข้อมูลที่สร้างอัตโนมัติ (types.ts) จึงใช้ client แบบไม่ผูกชนิด
 * สิทธิ์การอ่าน/เขียนควบคุมด้วย RLS ในฐานข้อมูล (ดู docs/vendors.sql)
 */
const db = (ctx: { supabase: unknown }) => ctx.supabase as unknown as SupabaseClient;

const COLUMNS = "id,name,address1,address2,phone,tax_id,rep_name,rep_pos,updated_at";

export const listVendors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<VendorRecord[]> => {
    const { data, error } = await db(context).from("vendors").select(COLUMNS).order("name", { ascending: true });
    if (error) throw new Error(`โหลดรายชื่อผู้ขายไม่ได้: ${error.message}`);
    return ((data ?? []) as VendorRow[]).map(rowToVendor);
  });

/** บันทึกผู้ขาย: ถ้ามีชื่อนี้อยู่แล้วให้อัปเดตข้อมูล (แก้ไขเลขผู้เสียภาษี/ที่อยู่ได้) ถ้ายังไม่มีให้เพิ่มใหม่ */
export const saveVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { vendor: Partial<VendorFields> }) => input)
  .handler(async ({ data, context }): Promise<VendorRecord> => {
    const v = cleanVendor(data.vendor);
    if (!v.name) throw new Error("กรอกชื่อผู้ขายก่อนบันทึก");
    const { data: row, error } = await db(context)
      .from("vendors")
      .upsert({ ...vendorToRow(v), updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: "name" })
      .select(COLUMNS)
      .single();
    if (error) throw new Error(`บันทึกผู้ขายไม่ได้: ${error.message}`);
    return rowToVendor(row as VendorRow);
  });

/** นำผู้ขายที่เคยกรอกไว้ในเครื่องนี้ขึ้นรายชื่อกลาง — ชื่อที่มีอยู่แล้วจะไม่ถูกเขียนทับ */
export const importVendors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { vendors: Partial<VendorFields>[] }) => input)
  .handler(async ({ data, context }): Promise<{ added: number }> => {
    const seen = new Set<string>();
    const rows = data.vendors
      .map(cleanVendor)
      .filter((v) => {
        const k = v.name.toLowerCase();
        if (!v.name || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((v) => ({ ...vendorToRow(v), updated_by: context.userId }));
    if (rows.length === 0) return { added: 0 };
    const { data: inserted, error } = await db(context)
      .from("vendors")
      .upsert(rows, { onConflict: "name", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(`นำเข้าผู้ขายไม่ได้: ${error.message}`);
    return { added: inserted?.length ?? 0 };
  });

export const deleteVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string }) => input)
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const name = cleanVendor({ name: data.name }).name;
    if (!name) throw new Error("ไม่พบชื่อผู้ขายที่จะลบ");
    const { error } = await db(context).from("vendors").delete().eq("name", name);
    if (error) throw new Error(`ลบผู้ขายไม่ได้: ${error.message}`);
    return { ok: true };
  });
