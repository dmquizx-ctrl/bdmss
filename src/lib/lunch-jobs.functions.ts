import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** ตาราง public.lunch_jobs (สร้างด้วย lunch-jobs.sql) — สิทธิ์ควบคุมด้วย RLS */
const db = (ctx: { supabase: unknown }) => ctx.supabase as unknown as SupabaseClient;

export const loadLunchJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: row, error } = await db(context).from("lunch_jobs").select("data,updated_at").eq("key", data.key).maybeSingle();
    if (error) throw new Error(error.message);
    return row ? { json: JSON.stringify(row.data), version: String(row.updated_at) } : null;
  });

/** บันทึกเฉพาะเมื่อฉบับกลางยังเป็นรุ่นที่เครื่องนี้เห็นล่าสุด ไม่อย่างนั้นคืน conflict */
export const saveLunchJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string; json: string; base: string | null }) => input)
  .handler(async ({ data, context }): Promise<{ version: string | null }> => {
    const row = { data: JSON.parse(data.json), updated_by: context.userId, updated_at: new Date().toISOString() };
    const table = db(context).from("lunch_jobs");
    const { data: saved, error } = data.base
      ? await table.update(row).eq("key", data.key).eq("updated_at", data.base).select("updated_at")
      : await table.insert({ key: data.key, ...row }).select("updated_at");
    if (error?.code === "23505") return { version: null };
    if (error) throw new Error(error.message);
    return { version: saved?.[0] ? String(saved[0].updated_at) : null };
  });
