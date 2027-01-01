import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** ทะเบียนวัสดุเก็บในตารางกลาง public.lunch_jobs (key/json) คีย์ขึ้นต้น "material:" — อ่าน/เขียนรายตัวด้วย loadLunchJob / saveLunchJob */
const db = (ctx: { supabase: unknown }) => ctx.supabase as unknown as SupabaseClient;

export const listMaterialDocs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ key: string; json: string; version: string }[]> => {
    const { data, error } = await db(context).from("lunch_jobs").select("key,data,updated_at").like("key", "material:%").order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as { key: string; data: unknown; updated_at: string }[]).map((r) => ({ key: String(r.key), json: JSON.stringify(r.data), version: String(r.updated_at) }));
  });
