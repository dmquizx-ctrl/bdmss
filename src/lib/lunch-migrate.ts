/**
 * ย้ายงานอาหารกลางวันที่เตรียมไว้ล่วงหน้า (กุญแจ = เลขคำขอ ดม…/ปี) ไปผูกกับเลข บค
 * เมื่อการเงินลงสมุดคู่จ่ายแล้ว · ไม่เขียนทับงานที่มีอยู่แล้วที่เลข บค นั้น
 */
import { loadLunchJob, saveLunchJob } from "@/lib/lunch-jobs.functions";

export const lunchKey = (ref: string) => `lunch:${ref}`;

type Dated = { docDate: string };

/** วันที่เอกสารที่ยังเป็นค่าเริ่มต้น (= วันที่คำขอ) ให้เปลี่ยนเป็นวันที่ลงทะเบียนจริง · ที่แก้เองไว้คงเดิม */
export function rebaseJob<T extends Dated>(job: T, requestDate: string, entryDate: string): T {
  return entryDate && job.docDate === requestDate ? { ...job, docDate: entryDate } : job;
}

export type MigrateResult =
  | { state: "moved"; job: unknown }
  | { state: "nothing" } // ไม่มีงานที่เตรียมไว้ให้ย้าย
  | { state: "exists" } // มีงานที่เลข บค นี้อยู่แล้ว ไม่แตะ
  | { state: "retry" }; // บันทึกส่วนกลางชนกับเครื่องอื่น ลองใหม่รอบหน้า

/**
 * ย้ายฉบับส่วนกลาง (และใช้ฉบับในเครื่องถ้ามี) จาก `lunch:<เลขคำขอ>` ไป `lunch:<บค>`
 * แล้วทิ้งป้าย migratedTo ไว้ที่กุญแจเดิม เพื่อไม่ให้ปรากฏซ้ำในรายการตัวเลือกผู้รับจ้าง
 */
export async function migrateLunchRemote<T extends Dated>(
  requestNo: string, ref: string, requestDate: string, entryDate: string, local: T | undefined,
): Promise<MigrateResult> {
  const oldRow = await loadLunchJob({ data: { key: lunchKey(requestNo) } });
  let source: T | undefined = local;
  if (!source && oldRow) {
    const parsed = JSON.parse(oldRow.json) as (T & { migratedTo?: string }) | null;
    if (parsed && !parsed.migratedTo) source = parsed;
  }
  if (!source) return { state: "nothing" };

  const newRow = await loadLunchJob({ data: { key: lunchKey(ref) } });
  if (newRow) return { state: "exists" };

  const moved = rebaseJob(source, requestDate, entryDate);
  const saved = await saveLunchJob({ data: { key: lunchKey(ref), json: JSON.stringify(moved), base: null } });
  if (!saved.version) return { state: "retry" };
  if (oldRow) {
    await saveLunchJob({ data: { key: lunchKey(requestNo), json: JSON.stringify({ migratedTo: ref }), base: oldRow.version } }).catch(() => undefined);
  }
  return { state: "moved", job: moved };
}
