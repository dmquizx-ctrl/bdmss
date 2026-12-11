import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * ส่งรูปอาหารไปเก็บใน Google Drive ผ่าน Apps Script (lunch-photos.gs)
 * ต้องตั้ง Secret: LUNCH_PHOTO_SCRIPT_URL (URL เว็บแอป ลงท้าย /exec) และ LUNCH_PHOTO_TOKEN (รหัสเดียวกับ TOKEN ในสคริปต์)
 */
async function callScript(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const url = process.env["LUNCH_PHOTO_SCRIPT_URL"]?.trim();
  const token = process.env["LUNCH_PHOTO_TOKEN"]?.trim();
  if (!url || !token) throw new Error("ยังไม่ได้ตั้งค่า Secret LUNCH_PHOTO_SCRIPT_URL / LUNCH_PHOTO_TOKEN");
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, token }) });
  if (!res.ok) throw new Error(`Google ตอบกลับ ${res.status}`);
  const text = await res.text();
  let json: Record<string, unknown>;
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { throw new Error("Google ตอบกลับไม่ใช่ข้อมูลที่คาดไว้ (ตรวจว่าตั้งค่า Who has access เป็น Anyone)"); }
  if (typeof json["error"] === "string") throw new Error(json["error"] === "unauthorized" ? "รหัส LUNCH_PHOTO_TOKEN ไม่ตรงกับในสคริปต์" : String(json["error"]));
  return json;
}

export const uploadLunchPhotoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { date: string; data: string }) => input)
  .handler(async ({ data }): Promise<{ id: string }> => {
    if (data.data.length > 1_500_000) throw new Error("รูปใหญ่เกินไป");
    const r = await callScript({ action: "upload", date: data.date, data: data.data });
    if (typeof r["id"] !== "string") throw new Error("ไม่ได้รับรหัสไฟล์จาก Google");
    return { id: r["id"] };
  });

export const deleteLunchPhotoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    if (!/^[\w-]{10,}$/.test(data.id)) return { ok: false };
    await callScript({ action: "delete", id: data.id });
    return { ok: true };
  });
