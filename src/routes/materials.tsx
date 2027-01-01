import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownToLine, ArrowUpFromLine, Ban, BookOpen, Download, Pencil, Plus, Printer, RefreshCw, Search, Trash2 } from "lucide-react";

import { AppShell } from "@/components/inventory/app-shell";
import { useVendorDirectory } from "@/components/procurement/vendor-directory";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { loadLunchJob, saveLunchJob } from "@/lib/lunch-jobs.functions";
import { listMaterialDocs } from "@/lib/materials.functions";
import {
  buildLedger,
  materialKey,
  materialsToCsv,
  mergeMaterial,
  newMaterial,
  parseMaterial,
  summarize,
  validateMove,
  type Material,
  type Move,
  type MoveKind,
} from "@/lib/materials";
import { formatMoney, toIsoDate } from "@/lib/procurement-utils";

export const Route = createFileRoute("/materials")({
  head: () => ({
    meta: [
      { title: "ทะเบียนวัสดุ | โรงเรียนบ้านดอนมูล" },
      { name: "description", content: "ทะเบียนวัสดุ บัญชีรับ-จ่ายวัสดุ ยอดคงเหลือ และมูลค่า พิมพ์บัญชีวัสดุรายตัวได้" },
    ],
  }),
  component: MaterialsPage,
});

type Loaded = { m: Material; version: string | null };
type Dlg = { t: "item"; id: string | null } | { t: "move"; id: string; kind: MoveKind } | { t: "ledger"; id: string } | null;

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);
const qtyText = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const thaiShort = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""} ${Number(m[1]) + 543}` : iso;
};
const fiscalStart = () => {
  const d = new Date();
  return `${d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1}-10-01`;
};
const CATEGORIES = ["วัสดุสำนักงาน", "วัสดุการเรียนการสอน", "วัสดุงานบ้านงานครัว", "วัสดุคอมพิวเตอร์", "วัสดุไฟฟ้าและวิทยุ", "วัสดุก่อสร้าง", "วัสดุกีฬา", "วัสดุอื่น ๆ"];
const UNITS = ["ชิ้น", "อัน", "กล่อง", "รีม", "ขวด", "ด้าม", "เล่ม", "ม้วน", "แพ็ค", "ถุง", "โหล", "ชุด"];

function MaterialsPage() {
  const [items, setItems] = useState<Loaded[]>([]);
  const itemsRef = useRef<Loaded[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [dlg, setDlg] = useState<Dlg>(null);

  const setAll = (next: Loaded[]) => { itemsRef.current = next; setItems(next); };

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const rows = await listMaterialDocs();
      const list: Loaded[] = [];
      for (const r of rows) {
        const m = parseMaterial(r.json);
        if (m) list.push({ m, version: r.version });
      }
      itemsRef.current = list;
      setItems(list);
      setStatus("ok");
      setError("");
    } catch (e) {
      setStatus("error");
      setError(msg(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  /** บันทึกวัสดุหนึ่งรายการ (ชนกับเครื่องอื่นจะรวมรายการรับ/จ่ายให้เอง) */
  const persist = async (next: Material): Promise<Material> => {
    const key = materialKey(next.id);
    let base = itemsRef.current.find((x) => x.m.id === next.id)?.version ?? null;
    let toSave = next;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { version } = await saveLunchJob({ data: { key, json: JSON.stringify(toSave), base } });
      if (version) {
        const rest = itemsRef.current.filter((x) => x.m.id !== toSave.id);
        setAll([...rest, { m: toSave, version }]);
        return toSave;
      }
      const remote = await loadLunchJob({ data: { key } });
      if (!remote) { base = null; continue; }
      const rm = parseMaterial(remote.json);
      if (rm) toSave = mergeMaterial(toSave, rm);
      base = remote.version;
    }
    throw new Error("บันทึกชนกับผู้ใช้อื่นหลายครั้ง กดโหลดใหม่แล้วลองอีกครั้ง");
  };

  const active = useMemo(() => items.map((x) => x.m).filter((m) => !m.deleted).sort((a, b) => a.name.localeCompare(b.name, "th")), [items]);
  const summaries = useMemo(() => new Map(active.map((m) => [m.id, summarize(m)])), [active]);
  const categories = useMemo(() => Array.from(new Set([...CATEGORIES, ...active.map((m) => m.category).filter(Boolean)])), [active]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return active.filter((m) => {
      if (cat !== "all" && m.category !== cat) return false;
      if (lowOnly && !summaries.get(m.id)?.low) return false;
      return !s || `${m.code} ${m.name} ${m.category} ${m.location}`.toLowerCase().includes(s);
    });
  }, [active, q, cat, lowOnly, summaries]);
  const totalValue = active.reduce((t, m) => t + (summaries.get(m.id)?.value ?? 0), 0);
  const lowCount = active.filter((m) => summaries.get(m.id)?.low).length;
  const findM = (id: string) => items.find((x) => x.m.id === id)?.m ?? null;

  const exportCsv = () => {
    const blob = new Blob([materialsToCsv(rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ทะเบียนวัสดุ-${toIsoDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const removeMaterial = async (m: Material) => {
    if (!window.confirm(`ซ่อน "${m.name}" ออกจากทะเบียน?\nประวัติรับ-จ่ายยังเก็บไว้ในฐานข้อมูล`)) return;
    try { await persist({ ...m, deleted: true }); setNote({ ok: true, text: `ซ่อน "${m.name}" แล้ว` }); }
    catch (e) { setNote({ ok: false, text: `ไม่สำเร็จ: ${msg(e)}` }); }
  };

  const dlgMaterial = dlg && dlg.id ? findM(dlg.id) : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">ทะเบียนวัสดุ</h1>
            <p className="text-sm text-muted-foreground">บัญชีรับ–จ่ายวัสดุ ยอดคงเหลือ และมูลค่า (คิดราคาเฉลี่ย) พิมพ์บัญชีวัสดุรายตัวได้</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void load()} disabled={status === "loading"}><RefreshCw className="size-4" /> โหลดใหม่</Button>
            <Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download className="size-4" /> ส่งออก CSV</Button>
            <Button onClick={() => setDlg({ t: "item", id: null })} disabled={status !== "ok"}><Plus className="size-4" /> เพิ่มวัสดุ</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">จำนวนรายการวัสดุ</p><p className="text-2xl font-bold tabular-nums">{active.length}</p></CardContent></Card>
          <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">มูลค่าคงเหลือรวม (บาท)</p><p className="text-2xl font-bold tabular-nums">{formatMoney(totalValue)}</p></CardContent></Card>
          <Card className={lowCount ? "border-amber-300 bg-amber-50" : ""}>
            <CardContent className="pt-5"><p className="text-xs text-muted-foreground">ใกล้หมด / ต่ำกว่าขั้นต่ำ</p><p className={`text-2xl font-bold tabular-nums ${lowCount ? "text-amber-700" : ""}`}>{lowCount}</p></CardContent>
          </Card>
        </div>

        {note ? <p className={`rounded-md border px-3 py-2 text-sm ${note.ok ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-700"}`}>{note.text}</p> : null}

        <Card>
          <CardHeader className="gap-3">
            <CardTitle className="text-base">รายการวัสดุ {status === "ok" ? `(${rows.length}${rows.length !== active.length ? ` จาก ${active.length}` : ""})` : ""}</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56 flex-1 md:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="ค้นหา รหัส / ชื่อวัสดุ / หมวดหมู่ / ที่เก็บ" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="หมวดหมู่">
                <option value="all">ทุกหมวดหมู่</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> เฉพาะใกล้หมด</label>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {status === "loading" ? <p className="text-sm text-muted-foreground">กำลังโหลดทะเบียนวัสดุ…</p> : null}
            {status === "error" ? (
              <div className="space-y-1 text-sm text-red-600">
                <p>อ่านทะเบียนวัสดุจากฐานข้อมูลกลางไม่ได้: {error}</p>
                <p className="text-muted-foreground">ตารางเก็บข้อมูลกลาง (lunch_jobs) ต้องอนุญาตให้ผู้ใช้ที่ล็อกอินอ่าน/เขียนคีย์ขึ้นต้น “material:” ได้ ถ้าข้อความนี้ยังขึ้นอยู่ แจ้งผู้ดูแลระบบ</p>
              </div>
            ) : null}
            {status === "ok" && rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{active.length === 0 ? "ยังไม่มีวัสดุในทะเบียน กด “เพิ่มวัสดุ” เพื่อเริ่มต้น" : "ไม่พบวัสดุที่ตรงกับตัวกรอง"}</p>
            ) : null}
            {status === "ok" && rows.length > 0 ? (
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2">รหัส</th><th className="py-2">ชื่อวัสดุ</th><th className="py-2">หมวดหมู่</th><th className="py-2">หน่วย</th>
                    <th className="py-2 text-right">คงเหลือ</th><th className="py-2 text-right">ขั้นต่ำ</th><th className="py-2 text-right">มูลค่า (บาท)</th><th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => {
                    const s = summaries.get(m.id)!;
                    return (
                      <tr key={m.id} className={`border-b align-top ${s.negative ? "bg-red-50" : s.low ? "bg-amber-50" : "hover:bg-muted/30"}`}>
                        <td className="py-2 whitespace-nowrap text-muted-foreground">{m.code || "-"}</td>
                        <td className="py-2 font-medium">
                          {m.name}
                          {m.location ? <span className="block text-xs font-normal text-muted-foreground">ที่เก็บ: {m.location}</span> : null}
                        </td>
                        <td className="py-2">{m.category || "-"}</td>
                        <td className="py-2">{m.unit}</td>
                        <td className="py-2 text-right tabular-nums">
                          <span className={s.low ? "font-bold text-amber-700" : ""}>{qtyText(s.qty)}</span>
                          {s.negative ? <Badge variant="destructive" className="ml-1">ติดลบ</Badge> : s.low ? <Badge className="ml-1 bg-amber-500 text-white hover:bg-amber-500">ใกล้หมด</Badge> : null}
                        </td>
                        <td className="py-2 text-right tabular-nums text-muted-foreground">{m.minQty ? qtyText(m.minQty) : "-"}</td>
                        <td className="py-2 text-right tabular-nums">{formatMoney(s.value)}</td>
                        <td className="py-2">
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button size="sm" variant="outline" className="border-emerald-300 text-emerald-700" onClick={() => setDlg({ t: "move", id: m.id, kind: "in" })}><ArrowDownToLine className="size-4" /> รับ</Button>
                            <Button size="sm" variant="outline" className="border-sky-300 text-sky-700" onClick={() => setDlg({ t: "move", id: m.id, kind: "out" })}><ArrowUpFromLine className="size-4" /> จ่าย</Button>
                            <Button size="icon" variant="ghost" title="ดูบัญชีรับ-จ่าย / พิมพ์" aria-label={`ดูบัญชี ${m.name}`} onClick={() => setDlg({ t: "ledger", id: m.id })}><BookOpen className="size-4" /></Button>
                            <Button size="icon" variant="ghost" title="แก้ไขข้อมูลวัสดุ" aria-label={`แก้ไข ${m.name}`} onClick={() => setDlg({ t: "item", id: m.id })}><Pencil className="size-4" /></Button>
                            <Button size="icon" variant="ghost" title="ซ่อนออกจากทะเบียน" aria-label={`ซ่อน ${m.name}`} className="text-red-600" onClick={() => void removeMaterial(m)}><Trash2 className="size-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {dlg?.t === "item" ? (
        <ItemDialog
          existing={dlg.id ? dlgMaterial : null}
          categories={categories}
          onClose={() => setDlg(null)}
          onSave={async (m) => { const saved = await persist(m); setNote({ ok: true, text: `บันทึก "${saved.name}" แล้ว` }); }}
        />
      ) : null}
      {dlg?.t === "move" && dlgMaterial ? (
        <MoveDialog
          m={dlgMaterial}
          kind={dlg.kind}
          onClose={() => setDlg(null)}
          onSave={async (next, label) => { await persist(next); setNote({ ok: true, text: label }); }}
        />
      ) : null}
      {dlg?.t === "ledger" && dlgMaterial ? (
        <LedgerDialog
          m={dlgMaterial}
          onClose={() => setDlg(null)}
          onVoid={async (moveId, reason) => {
            const m = findM(dlgMaterial.id);
            if (!m) return;
            await persist({ ...m, moves: m.moves.map((x) => (x.id === moveId ? { ...x, void: true, voidReason: reason } : x)) });
          }}
        />
      ) : null}
    </AppShell>
  );
}

function Labeled({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 text-sm ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ItemDialog({ existing, categories, onClose, onSave }: { existing: Material | null; categories: string[]; onClose: () => void; onSave: (m: Material) => Promise<void> }) {
  const isNew = !existing;
  const [f, setF] = useState({
    code: existing?.code ?? "", name: existing?.name ?? "", unit: existing?.unit ?? "", category: existing?.category ?? "",
    location: existing?.location ?? "", minQty: existing ? String(existing.minQty || "") : "", note: existing?.note ?? "",
    openQty: "", openPrice: "", openDate: fiscalStart(),
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    setErr("");
    if (!f.name.trim()) return setErr("กรอกชื่อวัสดุ");
    if (!f.unit.trim()) return setErr("กรอกหน่วยนับ เช่น รีม กล่อง ชิ้น");
    const minQty = f.minQty.trim() === "" ? 0 : Number(f.minQty);
    if (!Number.isFinite(minQty) || minQty < 0) return setErr("จำนวนขั้นต่ำต้องเป็นตัวเลขไม่ติดลบ");
    const now = new Date().toISOString();
    let m: Material;
    if (existing) {
      m = { ...existing, code: f.code.trim(), name: f.name.trim(), unit: f.unit.trim(), category: f.category.trim(), location: f.location.trim(), minQty, note: f.note.trim() };
    } else {
      m = newMaterial({ code: f.code, name: f.name, unit: f.unit, category: f.category, location: f.location, minQty, note: f.note }, newId(), now);
      const oq = f.openQty.trim() === "" ? 0 : Number(f.openQty);
      if (oq) {
        const op = f.openPrice.trim() === "" ? 0 : Number(f.openPrice);
        const draft = { date: f.openDate, kind: "in" as const, qty: oq, unitPrice: op, docNo: "ยอดยกมา", party: "", note: "ยอดยกมา" };
        const bad = validateMove(m, draft);
        if (bad) return setErr(`ยอดยกมา: ${bad}`);
        m.moves.push({ ...draft, id: newId(), createdAt: now });
      }
    }
    setBusy(true);
    try { await onSave(m); onClose(); } catch (e) { setErr(`ไม่สำเร็จ: ${msg(e)}`); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "เพิ่มวัสดุใหม่" : `แก้ไขข้อมูลวัสดุ: ${existing.name}`}</DialogTitle>
          <DialogDescription>{isNew ? "กรอกข้อมูลวัสดุ ถ้ามีของเหลืออยู่แล้วกรอกเป็น “ยอดยกมา” ได้เลย" : "แก้ข้อมูลทั่วไป ยอดรับ-จ่ายแก้ที่หน้าบัญชี"}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Labeled label="ชื่อวัสดุ *" className="sm:col-span-2"><Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="เช่น กระดาษถ่ายเอกสาร A4 80 แกรม" autoFocus /></Labeled>
          <Labeled label="รหัส (ถ้ามี)"><Input value={f.code} onChange={(e) => set("code", e.target.value)} placeholder="เช่น วส-001" /></Labeled>
          <Labeled label="หน่วยนับ *">
            <Input list="mat-units" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="เช่น รีม" />
            <datalist id="mat-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          </Labeled>
          <Labeled label="หมวดหมู่">
            <Input list="mat-cats" value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="เลือกหรือพิมพ์เอง" />
            <datalist id="mat-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Labeled>
          <Labeled label="ที่เก็บ"><Input value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="เช่น ห้องพัสดุ ตู้ 2" /></Labeled>
          <Labeled label="จำนวนขั้นต่ำ (เตือนเมื่อคงเหลือ ≤ ค่านี้)"><Input type="number" min={0} value={f.minQty} onChange={(e) => set("minQty", e.target.value)} placeholder="เว้นว่าง = ไม่เตือน" /></Labeled>
          <Labeled label="หมายเหตุ"><Input value={f.note} onChange={(e) => set("note", e.target.value)} /></Labeled>
          {isNew ? (
            <div className="grid gap-3 rounded-lg border border-dashed bg-muted/20 p-3 sm:col-span-2 sm:grid-cols-3">
              <p className="text-xs text-muted-foreground sm:col-span-3">ยอดยกมา (ไม่บังคับ): ของที่มีอยู่ก่อนเริ่มใช้ทะเบียนนี้</p>
              <Labeled label="จำนวน"><Input type="number" min={0} value={f.openQty} onChange={(e) => set("openQty", e.target.value)} /></Labeled>
              <Labeled label="ราคาต่อหน่วย (บาท)"><Input type="number" min={0} step="0.01" value={f.openPrice} onChange={(e) => set("openPrice", e.target.value)} /></Labeled>
              <Labeled label="ยกมา ณ วันที่"><Input type="date" value={f.openDate} onChange={(e) => set("openDate", e.target.value)} /></Labeled>
            </div>
          ) : null}
        </div>
        {err ? <p className="text-sm text-red-600">{err}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>ยกเลิก</Button>
          <Button onClick={() => void submit()} disabled={busy} className="bg-emerald-600 text-white hover:bg-emerald-700">{busy ? "กำลังบันทึก…" : "บันทึก"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({ m, kind, onClose, onSave }: { m: Material; kind: MoveKind; onClose: () => void; onSave: (next: Material, label: string) => Promise<void> }) {
  const vendorDir = useVendorDirectory();
  const s = summarize(m);
  const [f, setF] = useState({ date: toIsoDate(new Date()), qty: "", unitPrice: "", docNo: "", party: "", note: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const isIn = kind === "in";
  const qty = Number(f.qty);
  const estCost = !isIn && Number.isFinite(qty) && qty > 0 ? qty * s.avgPrice : 0;

  const submit = async () => {
    setErr("");
    const draft = { date: f.date, kind, qty, unitPrice: isIn ? (f.unitPrice.trim() === "" ? 0 : Number(f.unitPrice)) : 0, docNo: f.docNo.trim(), party: f.party.trim(), note: f.note.trim() };
    const bad = validateMove(m, draft);
    if (bad) return setErr(bad);
    const move: Move = { ...draft, id: newId(), createdAt: new Date().toISOString() };
    setBusy(true);
    try {
      await onSave({ ...m, moves: [...m.moves, move] }, `${isIn ? "รับเข้า" : "จ่ายออก"} ${m.name} ${qtyText(qty)} ${m.unit} แล้ว`);
      onClose();
    } catch (e) { setErr(`ไม่สำเร็จ: ${msg(e)}`); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isIn ? "รับวัสดุเข้า" : "จ่ายวัสดุออก"}: {m.name}</DialogTitle>
          <DialogDescription>คงเหลือ {qtyText(s.qty)} {m.unit} · ราคาเฉลี่ย {formatMoney(s.avgPrice)} บาท/{m.unit}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Labeled label="วันที่ *"><Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Labeled>
          <Labeled label={`จำนวน (${m.unit}) *`}><Input type="number" min={0} step="any" value={f.qty} onChange={(e) => set("qty", e.target.value)} autoFocus /></Labeled>
          {isIn ? (
            <Labeled label="ราคาต่อหน่วย (บาท)"><Input type="number" min={0} step="0.01" value={f.unitPrice} onChange={(e) => set("unitPrice", e.target.value)} /></Labeled>
          ) : (
            <div className="space-y-1 text-sm"><span className="text-xs font-medium text-muted-foreground">มูลค่าที่จ่าย (คิดตามราคาเฉลี่ย)</span><p className="flex h-9 items-center tabular-nums">{formatMoney(estCost)} บาท</p></div>
          )}
          <Labeled label={isIn ? "เลขที่เอกสาร (เช่น บค16/70 ใบส่งของ)" : "เลขที่ใบเบิก"}><Input value={f.docNo} onChange={(e) => set("docNo", e.target.value)} /></Labeled>
          <Labeled label={isIn ? "รับจาก (ผู้ขาย/แหล่งที่มา)" : "ผู้เบิก / หน่วยงานที่เบิก"} className="sm:col-span-2">
            <Input list={isIn ? "mat-vendors" : undefined} value={f.party} onChange={(e) => set("party", e.target.value)} />
            {isIn ? <datalist id="mat-vendors">{vendorDir.list.map((v) => <option key={v.id} value={v.name} />)}</datalist> : null}
          </Labeled>
          <Labeled label="หมายเหตุ" className="sm:col-span-2"><Input value={f.note} onChange={(e) => set("note", e.target.value)} /></Labeled>
        </div>
        {err ? <p className="text-sm text-red-600">{err}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>ยกเลิก</Button>
          <Button onClick={() => void submit()} disabled={busy} className={isIn ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-sky-600 text-white hover:bg-sky-700"}>{busy ? "กำลังบันทึก…" : isIn ? "บันทึกการรับ" : "บันทึกการจ่าย"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LedgerDialog({ m, onClose, onVoid }: { m: Material; onClose: () => void; onVoid: (moveId: string, reason: string) => Promise<void> }) {
  const ledger = buildLedger(m.moves);
  const s = summarize(m);
  const [err, setErr] = useState("");
  const doVoid = async (mv: Move) => {
    const reason = window.prompt(`ยกเลิกรายการ ${mv.kind === "in" ? "รับ" : "จ่าย"} ${qtyText(mv.qty)} ${m.unit} วันที่ ${thaiShort(mv.date)}\nระบุเหตุผล (เช่น คีย์ผิด)`);
    if (reason === null) return;
    try { await onVoid(mv.id, reason.trim() || "ยกเลิก"); setErr(""); } catch (e) { setErr(`ไม่สำเร็จ: ${msg(e)}`); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>บัญชีวัสดุ: {m.name}</DialogTitle>
          <DialogDescription>
            {m.code ? `รหัส ${m.code} · ` : ""}หน่วย {m.unit} · คงเหลือ {qtyText(s.qty)} {m.unit} · มูลค่า {formatMoney(s.value)} บาท
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th rowSpan={2} className="py-1 text-left">วันที่</th><th rowSpan={2} className="py-1 text-left">เลขที่เอกสาร</th><th rowSpan={2} className="py-1 text-left">รับจาก/จ่ายให้</th>
                <th colSpan={3} className="border-l py-1 text-center">รับ</th><th colSpan={2} className="border-l py-1 text-center">จ่าย</th><th colSpan={2} className="border-l py-1 text-center">คงเหลือ</th><th rowSpan={2} className="py-1" />
              </tr>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="border-l py-1 text-right">จำนวน</th><th className="py-1 text-right">ราคา/หน่วย</th><th className="py-1 text-right">เป็นเงิน</th>
                <th className="border-l py-1 text-right">จำนวน</th><th className="py-1 text-right">เป็นเงิน</th>
                <th className="border-l py-1 text-right">จำนวน</th><th className="py-1 text-right">เป็นเงิน</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length === 0 ? <tr><td colSpan={11} className="py-6 text-center text-muted-foreground">ยังไม่มีรายการรับ-จ่าย</td></tr> : null}
              {ledger.map((r) => {
                const mv = r.move;
                return (
                  <tr key={mv.id} className={`border-b align-top ${mv.void ? "text-muted-foreground line-through" : ""} ${r.negative ? "bg-red-50" : ""}`}>
                    <td className="py-1.5 whitespace-nowrap">{thaiShort(mv.date)}</td>
                    <td className="py-1.5">{mv.docNo || "-"}</td>
                    <td className="py-1.5">{mv.party || "-"}{mv.note ? <span className="block text-xs text-muted-foreground">{mv.note}</span> : null}{mv.void ? <span className="block text-xs no-underline">ยกเลิก: {mv.voidReason}</span> : null}</td>
                    <td className="border-l py-1.5 text-right tabular-nums">{r.inQty ? qtyText(r.inQty) : ""}</td>
                    <td className="py-1.5 text-right tabular-nums">{r.inQty ? formatMoney(mv.unitPrice) : ""}</td>
                    <td className="py-1.5 text-right tabular-nums">{r.inQty ? formatMoney(r.inValue) : ""}</td>
                    <td className="border-l py-1.5 text-right tabular-nums">{r.outQty ? qtyText(r.outQty) : ""}</td>
                    <td className="py-1.5 text-right tabular-nums">{r.outQty ? formatMoney(r.outValue) : ""}</td>
                    <td className="border-l py-1.5 text-right tabular-nums">{qtyText(r.balQty)}{r.negative ? <Badge variant="destructive" className="ml-1">ติดลบ</Badge> : null}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatMoney(r.balValue)}</td>
                    <td className="py-1.5 text-right">{mv.void ? null : <Button size="icon" variant="ghost" title="ยกเลิกรายการนี้" aria-label="ยกเลิกรายการ" className="size-7 text-red-600" onClick={() => void doVoid(mv)}><Ban className="size-4" /></Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {err ? <p className="text-sm text-red-600">{err}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>ปิด</Button>
          <Button onClick={() => printLedger(m)}><Printer className="size-4" /> พิมพ์บัญชีวัสดุ</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** พิมพ์บัญชีวัสดุรายตัว (เปิดหน้าต่างใหม่เฉพาะตาราง กระดาษ A4 แนวนอน) */
function printLedger(m: Material) {
  const rows = buildLedger(m.moves).filter((r) => !r.move.void);
  const s = summarize(m);
  const n = (v: number) => (v ? formatMoney(v) : "");
  const body = rows
    .map((r) => {
      const mv = r.move;
      return `<tr><td>${esc(thaiShort(mv.date))}</td><td>${esc(mv.docNo)}</td><td>${esc(mv.party)}</td>
        <td class="r">${r.inQty ? qtyText(r.inQty) : ""}</td><td class="r">${r.inQty ? formatMoney(mv.unitPrice) : ""}</td><td class="r">${n(r.inValue)}</td>
        <td class="r">${r.outQty ? qtyText(r.outQty) : ""}</td><td class="r">${r.outQty ? formatMoney(r.outValue / r.outQty) : ""}</td><td class="r">${n(r.outValue)}</td>
        <td class="r">${qtyText(r.balQty)}</td><td class="r">${formatMoney(r.balUnitPrice)}</td><td class="r">${formatMoney(r.balValue)}</td><td>${esc(mv.note)}</td></tr>`;
    })
    .join("");
  const blanks = Array.from({ length: Math.max(0, 18 - rows.length) }).map(() => `<tr>${"<td>&nbsp;</td>".repeat(13)}</tr>`).join("");
  const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ทะเบียนวัสดุ ${esc(m.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet">
<style>
@page{size:A4 landscape;margin:10mm}
body{font-family:"TH Sarabun New","Sarabun",sans-serif;font-size:13pt;margin:0}
h1{font-size:18pt;text-align:center;margin:0 0 2mm}
.meta{display:flex;flex-wrap:wrap;gap:1mm 8mm;margin-bottom:3mm}
table{width:100%;border-collapse:collapse;font-size:11pt}
th,td{border:1px solid #000;padding:1mm 1.5mm}
th{text-align:center;font-weight:700;background:#f0f0f0}
td.r{text-align:right;white-space:nowrap}
.sum{margin-top:3mm}
</style></head><body>
<h1>ทะเบียนวัสดุ (บัญชีวัสดุ) โรงเรียนบ้านดอนมูล</h1>
<div class="meta"><span><b>ชื่อวัสดุ</b> ${esc(m.name)}</span><span><b>รหัส</b> ${esc(m.code) || "-"}</span><span><b>หน่วยนับ</b> ${esc(m.unit)}</span><span><b>หมวดหมู่</b> ${esc(m.category) || "-"}</span><span><b>ที่เก็บ</b> ${esc(m.location) || "-"}</span><span><b>ขั้นต่ำ</b> ${m.minQty ? qtyText(m.minQty) : "-"}</span></div>
<table><thead>
<tr><th rowspan="2">วัน เดือน ปี</th><th rowspan="2">เลขที่เอกสาร</th><th rowspan="2">รับจาก / จ่ายให้</th><th colspan="3">รับ</th><th colspan="3">จ่าย</th><th colspan="3">คงเหลือ</th><th rowspan="2">หมายเหตุ</th></tr>
<tr><th>จำนวน</th><th>ราคา/หน่วย</th><th>จำนวนเงิน</th><th>จำนวน</th><th>ราคา/หน่วย</th><th>จำนวนเงิน</th><th>จำนวน</th><th>ราคา/หน่วย</th><th>จำนวนเงิน</th></tr>
</thead><tbody>${body}${blanks}</tbody></table>
<p class="sum">ยอดคงเหลือปัจจุบัน ${qtyText(s.qty)} ${esc(m.unit)} มูลค่า ${formatMoney(s.value)} บาท (คิดราคาเฉลี่ย) · พิมพ์เมื่อ ${esc(thaiShort(toIsoDate(new Date())))}</p>
</body></html>`;
  const w = window.open("", "_blank");
  if (!w) { window.alert("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ — อนุญาตป๊อปอัปสำหรับเว็บนี้แล้วลองอีกครั้ง"); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 700);
}
