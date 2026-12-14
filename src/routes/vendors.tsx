import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";

import { AppShell } from "@/components/inventory/app-shell";
import { useVendorDirectory } from "@/components/procurement/vendor-directory";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { deleteVendor, saveVendor } from "@/lib/vendors.functions";
import { cleanVendor, normVendorName, type VendorFields, type VendorRecord } from "@/lib/vendors";

export const Route = createFileRoute("/vendors")({
  head: () => ({
    meta: [
      { title: "ผู้ขาย / ร้านค้า | โรงเรียนบ้านดอนมูล" },
      { name: "description", content: "รายชื่อผู้ขายและร้านค้ากลาง เพิ่ม แก้ไข ลบ และใช้เลือกในเอกสารจัดซื้อจัดจ้าง" },
    ],
  }),
  component: VendorsPage,
});

const EMPTY: VendorFields = { name: "", address1: "", address2: "", phone: "", taxId: "", repName: "", repPos: "" };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const thaiDateTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
};

const FIELDS: { key: keyof VendorFields; label: string; placeholder?: string; wide?: boolean }[] = [
  { key: "name", label: "ชื่อผู้ขาย / ร้านค้า *", placeholder: "เช่น ร้านสมหมายการค้า", wide: true },
  { key: "address1", label: "ที่อยู่ (บรรทัด 1)", placeholder: "เลขที่ ถนน ตำบล" },
  { key: "address2", label: "ที่อยู่ (บรรทัด 2)", placeholder: "อำเภอ จังหวัด รหัสไปรษณีย์" },
  { key: "phone", label: "โทรศัพท์" },
  { key: "taxId", label: "เลขประจำตัวผู้เสียภาษี (13 หลัก)" },
  { key: "repName", label: "ชื่อผู้ลงนามฝั่งผู้ขาย" },
  { key: "repPos", label: "ตำแหน่งผู้ลงนาม", placeholder: "เช่น เจ้าของร้าน" },
];

function VendorsPage() {
  const dir = useVendorDirectory();
  const [query, setQuery] = useState("");
  // editingName: null = ไม่ได้แก้ไข · "" = เพิ่มใหม่ · อื่นๆ = ชื่อเดิมของร้านที่กำลังแก้ไข
  const [editingName, setEditingName] = useState<string | null>(null);
  const [form, setForm] = useState<VendorFields>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const rows = useMemo(() => {
    const q = normVendorName(query);
    if (!q) return dir.list;
    return dir.list.filter((v) => [v.name, v.phone, v.taxId, v.address1, v.address2, v.repName].some((x) => normVendorName(x).includes(q)));
  }, [dir.list, query]);

  const openNew = () => { setForm(EMPTY); setEditingName(""); setNote(null); };
  const openEdit = (v: VendorRecord) => {
    setForm({ name: v.name, address1: v.address1, address2: v.address2, phone: v.phone, taxId: v.taxId, repName: v.repName, repPos: v.repPos });
    setEditingName(v.name);
    setNote(null);
  };
  const close = () => { setEditingName(null); setForm(EMPTY); };

  const taxDigits = form.taxId.replace(/\D/g, "");
  const taxWarn = form.taxId.trim() !== "" && taxDigits.length !== 13;

  const submit = async () => {
    const v = cleanVendor(form);
    if (!v.name) { setNote({ ok: false, text: "กรอกชื่อผู้ขายก่อนบันทึก" }); return; }
    const isNew = editingName === "";
    const renamed = !isNew && editingName !== null && normVendorName(editingName) !== normVendorName(v.name);
    const clash = dir.list.some((x) => normVendorName(x.name) === normVendorName(v.name) && normVendorName(x.name) !== normVendorName(editingName ?? ""));
    if (isNew && dir.list.some((x) => normVendorName(x.name) === normVendorName(v.name))) {
      setNote({ ok: false, text: `มีร้าน "${v.name}" อยู่ในรายชื่อแล้ว — ค้นหาแล้วกดแก้ไขที่ร้านเดิมแทน` });
      return;
    }
    if (clash) { setNote({ ok: false, text: `มีร้านชื่อ "${v.name}" อยู่แล้ว เปลี่ยนเป็นชื่ออื่น` }); return; }
    setBusy(true);
    setNote(null);
    try {
      await saveVendor({ data: { vendor: v } });
      if (renamed && editingName) await deleteVendor({ data: { name: editingName } });
      await dir.reload();
      setNote({ ok: true, text: renamed ? `เปลี่ยนชื่อและบันทึก "${v.name}" แล้ว` : `บันทึก "${v.name}" แล้ว` });
      close();
    } catch (e) {
      setNote({ ok: false, text: `ไม่สำเร็จ: ${msg(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (v: VendorRecord) => {
    if (!window.confirm(`ลบ "${v.name}" ออกจากรายชื่อกลาง?\nเอกสารที่ทำไปแล้วไม่ได้รับผลกระทบ`)) return;
    setBusy(true);
    setNote(null);
    try {
      await deleteVendor({ data: { name: v.name } });
      await dir.reload();
      setNote({ ok: true, text: `ลบ "${v.name}" แล้ว` });
      if (editingName && normVendorName(editingName) === normVendorName(v.name)) close();
    } catch (e) {
      setNote({ ok: false, text: `ไม่สำเร็จ: ${msg(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">ผู้ขาย / ร้านค้า</h1>
            <p className="text-sm text-muted-foreground">รายชื่อกลางที่ใช้เลือกในเอกสารจัดซื้อจัดจ้าง — เลือกชื่อร้านแล้วระบบเติมที่อยู่ เลขผู้เสียภาษี และผู้ลงนามให้เอง</p>
          </div>
          <Button onClick={openNew} className="gap-1.5" disabled={busy}><Plus className="size-4" /> เพิ่มผู้ขาย</Button>
        </div>

        {note ? <p className={`rounded-md border px-3 py-2 text-sm ${note.ok ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-700"}`}>{note.text}</p> : null}

        {editingName !== null ? (
          <Card className="border-primary/40">
            <CardHeader><CardTitle className="text-base">{editingName === "" ? "เพิ่มผู้ขายใหม่" : `แก้ไข: ${editingName}`}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className={`space-y-1 text-sm ${f.wide ? "sm:col-span-2" : ""}`}>
                    <span className="font-medium">{f.label}</span>
                    <Input value={form[f.key]} placeholder={f.placeholder} onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))} />
                  </label>
                ))}
              </div>
              {taxWarn ? <p className="text-xs text-amber-700">เลขประจำตัวผู้เสียภาษีมี {taxDigits.length} หลัก (ปกติ 13 หลัก) — ยังบันทึกได้ แต่ควรตรวจอีกครั้ง</p> : null}
              {editingName !== "" && normVendorName(editingName ?? "") !== normVendorName(form.name) && form.name.trim() ? (
                <p className="text-xs text-muted-foreground">เปลี่ยนชื่อร้าน: ระบบจะบันทึกเป็นชื่อใหม่และลบชื่อเดิมออกจากรายชื่อ (เอกสารที่ทำไว้แล้วไม่เปลี่ยน)</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void submit()} disabled={busy} className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700">{busy ? "กำลังบันทึก…" : "บันทึก"}</Button>
                <Button variant="outline" onClick={close} disabled={busy}>ยกเลิก</Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="gap-3">
            <CardTitle className="text-base">
              รายชื่อผู้ขาย {dir.status === "ok" ? `(${rows.length}${query ? ` จาก ${dir.list.length}` : ""} ร้าน)` : ""}
            </CardTitle>
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="ค้นหา ชื่อร้าน / โทรศัพท์ / เลขผู้เสียภาษี / ที่อยู่" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {dir.status === "loading" ? (
              <p className="text-sm text-muted-foreground">กำลังโหลดรายชื่อผู้ขาย…</p>
            ) : dir.status === "error" ? (
              <p className="text-sm text-red-600">เชื่อมต่อรายชื่อผู้ขายกลางไม่ได้: {dir.error}</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{dir.list.length === 0 ? "ยังไม่มีผู้ขายในรายชื่อ กด \"เพิ่มผู้ขาย\" หรือบันทึกจากหน้าทำเอกสารจัดซื้อ" : "ไม่พบผู้ขายที่ตรงกับคำค้น"}</p>
            ) : (
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="w-10 py-2">#</th><th className="py-2">ชื่อร้าน</th><th className="py-2">ที่อยู่</th>
                    <th className="py-2">โทรศัพท์</th><th className="py-2">เลขผู้เสียภาษี</th><th className="py-2">ผู้ลงนาม</th>
                    <th className="py-2">แก้ไขล่าสุด</th><th className="w-24 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((v, i) => (
                    <tr key={v.id} className="border-b align-top hover:bg-muted/30">
                      <td className="py-2 text-muted-foreground">{i + 1}</td>
                      <td className="py-2 font-medium">{v.name}</td>
                      <td className="py-2">{[v.address1, v.address2].filter(Boolean).join(" ") || "-"}</td>
                      <td className="py-2 whitespace-nowrap">{v.phone || "-"}</td>
                      <td className="py-2 whitespace-nowrap tabular-nums">{v.taxId || "-"}</td>
                      <td className="py-2">{[v.repName, v.repPos].filter(Boolean).join(" · ") || "-"}</td>
                      <td className="py-2 whitespace-nowrap text-xs text-muted-foreground">{thaiDateTime(v.updatedAt)}</td>
                      <td className="py-2">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" title="แก้ไข" aria-label={`แก้ไข ${v.name}`} disabled={busy} onClick={() => openEdit(v)}><Pencil className="size-4" /></Button>
                          <Button size="icon" variant="ghost" title="ลบ" aria-label={`ลบ ${v.name}`} className="text-red-600" disabled={busy} onClick={() => void remove(v)}><Trash2 className="size-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
