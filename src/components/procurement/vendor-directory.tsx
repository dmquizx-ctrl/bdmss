import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { deleteVendor, importVendors, listVendors, saveVendor } from "@/lib/vendors.functions";
import { normVendorName, sameVendorData, type VendorFields, type VendorRecord } from "@/lib/vendors";

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** รายชื่อผู้ขายกลางบนเซิร์ฟเวอร์ — โหลดใหม่ทุกครั้งที่เปิดเอกสาร จึงเห็นข้อมูลล่าสุดจากทุกเครื่อง */
export function useVendorDirectory() {
  const [list, setList] = useState<VendorRecord[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const reload = useCallback(async () => {
    try {
      setList(await listVendors());
      setStatus("ok");
      setError("");
    } catch (e) {
      setStatus("error");
      setError(msg(e));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNote("");
    try {
      setNote(await fn());
      await reload();
    } catch (e) {
      setNote(`ไม่สำเร็จ: ${msg(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return {
    list, status, error, busy, note,
    save: (v: Partial<VendorFields>) => run(async () => { await saveVendor({ data: { vendor: v } }); return "บันทึกลงรายชื่อกลางแล้ว"; }),
    remove: (name: string) => run(async () => { await deleteVendor({ data: { name } }); return "ลบออกจากรายชื่อกลางแล้ว"; }),
    importLocal: (vs: Partial<VendorFields>[]) => run(async () => { const r = await importVendors({ data: { vendors: vs } }); return `อัปโหลดผู้ขายขึ้นรายชื่อกลาง ${r.added} ร้าน`; }),
  };
}

export type VendorDirectory = ReturnType<typeof useVendorDirectory>;

/** แถบสถานะ/ปุ่มจัดการรายชื่อกลาง วางใต้ช่อง "ชื่อผู้ขาย/ร้านค้า" */
export function VendorSyncBar({
  vendor, dir, localOnly,
}: {
  vendor: Partial<VendorFields>;
  dir: VendorDirectory;
  /** ผู้ขายที่มีเฉพาะในเครื่องนี้ (ยังไม่อยู่ในรายชื่อกลาง) */
  localOnly: Partial<VendorFields>[];
}) {
  const name = (vendor.name ?? "").trim();
  const central = name ? dir.list.find((v) => normVendorName(v.name) === normVendorName(name)) : undefined;
  const changed = central ? !sameVendorData(vendor, central) : false;

  return (
    <div className="space-y-1.5 text-xs sm:col-span-2">
      {dir.status === "error" ? (
        <p className="text-red-600">เชื่อมต่อรายชื่อผู้ขายกลางไม่ได้ (ยังใช้รายชื่อในเครื่องนี้ได้): {dir.error}</p>
      ) : dir.status === "loading" ? (
        <p className="text-muted-foreground">กำลังโหลดรายชื่อผู้ขายกลาง…</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {!name ? (
            <span className="text-muted-foreground">เลือกร้านจากรายชื่อกลาง {dir.list.length} ร้าน หรือพิมพ์ชื่อร้านใหม่</span>
          ) : !central ? (
            <>
              <span className="text-amber-700">ร้านนี้ยังไม่อยู่ในรายชื่อกลาง</span>
              <Button type="button" size="sm" variant="outline" disabled={dir.busy} onClick={() => void dir.save(vendor)}>บันทึกเข้ารายชื่อกลาง</Button>
            </>
          ) : changed ? (
            <>
              <span className="text-amber-700">ข้อมูลที่กรอกต่างจากรายชื่อกลาง</span>
              <Button type="button" size="sm" disabled={dir.busy} onClick={() => void dir.save(vendor)}>อัปเดตรายชื่อกลางให้ตรงกับที่กรอก</Button>
            </>
          ) : (
            <span className="text-emerald-700">✓ ตรงกับรายชื่อกลาง</span>
          )}
          {central ? (
            <Button
              type="button" size="sm" variant="ghost" className="text-red-600" disabled={dir.busy}
              onClick={() => { if (window.confirm(`ลบ "${central.name}" ออกจากรายชื่อกลาง?\nเอกสารที่ทำไปแล้วไม่ได้รับผลกระทบ`)) void dir.remove(central.name); }}
            >
              ลบออกจากรายชื่อกลาง
            </Button>
          ) : null}
        </div>
      )}
      {dir.status === "ok" && localOnly.length > 0 ? (
        <div>
          <Button type="button" size="sm" variant="outline" disabled={dir.busy} onClick={() => void dir.importLocal(localOnly)}>
            อัปโหลดผู้ขายที่เคยกรอกไว้ในเครื่องนี้ ({localOnly.length} ร้าน) ขึ้นรายชื่อกลาง
          </Button>
        </div>
      ) : null}
      {dir.note ? <p className={dir.note.startsWith("ไม่สำเร็จ") ? "text-red-600" : "text-emerald-700"}>{dir.note}</p> : null}
      {changed ? <p className="text-muted-foreground">การแก้รายชื่อกลางมีผลกับเอกสารที่เปิดทำครั้งต่อไป เอกสารที่ทำไว้แล้วยังใช้ข้อมูลเดิมที่บันทึกไว้ในเอกสารนั้น</p> : null}
    </div>
  );
}
