import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, FileUp, ImagePlus, Printer, RefreshCw, Plus, Trash2, Wand2 } from "lucide-react";

import { AppShell } from "@/components/inventory/app-shell";
import {
  documentCss,
  documentTitles,
  hireTitles,
  renderDocument,
  renderHireDocument,
  renderUtilityDocument,
  renderMemoDocument,
  printDocs,
  useDocFit,
  utilityTitles,
  type MemoData,
  type UtilData,
  type UtilRow,
  type DocData,
  type DocItem,
  type Person,
  type LunchData,
  type LunchRow,
  lunchTitles,
  renderLunchDocument,
  lunchTotal,
  lunchTax,
  lunchNet,
  lunchDayAmount,
} from "@/components/procurement/documents";
import { BudgetFill } from "@/components/procurement/budget-fill";
import { removeLunchPhoto, uploadLunchPhoto } from "@/lib/lunch-photos";
import { LunchSyncBar } from "@/components/procurement/lunch-sync-bar";
import { listLunchJobs, loadLunchJob, saveLunchJob } from "@/lib/lunch-jobs.functions";
import { getBudgetKinds, getUtilityBudget, type UtilityBudget } from "@/lib/budget.functions";
import { budgetKindFor, fiscalMonthName, fiscalMonthOf, sumActual, matchTravelRequest, type BudgetRequest } from "@/lib/budget-items";
import { TravelPanel } from "@/components/procurement/travel-panel";
import { STAFF_NAMES, POSITION_OPTIONS, getStaffPosition, isStaffName, rememberStaffPosition } from "@/lib/budgetdm-print/staff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getLedgerExport } from "@/lib/ledger.functions";
import { PENDING_REF_TEXT, planLunch } from "@/lib/lunch-pending";
import { migrateLunchRemote, type MigrateResult } from "@/lib/lunch-migrate";
import { analyzeLedgerRows, mapLedgerRows, parseCsv, parseCsvTable, type LedgerEntry, type LedgerSkip } from "@/lib/ledger";
import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";
import { useVendorDirectory, VendorPicker, VendorSyncBar } from "@/components/procurement/vendor-directory";
import { normVendorName } from "@/lib/vendors";
import { addRice, parseLunchTable } from "@/lib/lunch-import";
import { downloadLunchTemplate, fiscalMonths } from "@/lib/lunch-template";
import {
  addDaysIso,
  defaultProjectName,
  formatMoney,
  formatThaiDate,
  evidenceCountFor,
  guessJobKind,
  interestReturnMemoDefaults,
  projectLabel,
  thaiShortMonth,
  toIsoDate,
  type JobKind,
} from "@/lib/procurement-utils";

export const Route = createFileRoute("/procurement")({
  head: () => ({ meta: [{ title: "จัดทำเอกสารจัดซื้อจัดจ้าง | โรงเรียนบ้านดอนมูล" }] }),
  component: ProcurementPage,
});

type Vendor = DocData["vendor"];
type Job = {
  project: string;
  purpose: string;
  days: number;
  docDate: string;
  /** true = เจ้าหน้าที่แก้วันที่ทำเอกสารเอง (ไม่ยึดวันที่เบิกในทะเบียนคู่จ่าย) */
  docDateManual?: boolean;
  inspectDate: string;
  vatIncluded: boolean;
  vendor: Vendor;
  items: DocItem[];
  inspector: Person;
  requester: Person;
  done: boolean;
  /** งานจัดจ้าง: แนบใบสำคัญรับเงินในชุดเอกสารหรือไม่ (ไม่ระบุ = แนบ) */
  attachReceipt?: boolean;
};
type Settings = {
  school: DocData["school"];
  officer: Person;
  head: Person;
  inspector: Person;
  requester: Person;
  finance: Person;
  director: Person;
};

type UtilJob = {
  docDate: string; docDateManual?: boolean; docNo: string; rows: UtilRow[]; payerName: string; bank: string; budget: number; previous: number;
  /** ชื่อโครงการที่พิมพ์เอง (ว่าง = ใช้ชื่อโครงการจากระบบงบประมาณ) */
  projectName?: string;
  /** จำนวนฉบับหลักฐานที่แก้เอง (ไม่ระบุ = เดือนละ 2 ฉบับอัตโนมัติ) */
  evidenceCount?: number | null;
};

type LunchJob = {
  docDate: string; contractNo: string; contractDate: string; contractTotal: number; periodNo: string;
  contractor: { name: string; address: string; taxId: string };
  students: number; rate: number; whtRate: number; rows: LunchRow[]; committee: Person[];
  projectNo: string; contractCtrlNo: string; inspectCtrlNo: string; schoolTaxId: string;
};

type MemoJob = { docDate: string; docNo: string; subject: string; to: string; enclosure: string; paragraphs: string[] };

const emptyVendor: Vendor = {
  name: "", address1: "", address2: "", phone: "", taxId: "",
  quoteNo: "", quoteDate: "", repName: "", repPos: "", deliveryNoteNo: "",
};

const defaultSettings: Settings = {
  school: {
    name: "โรงเรียนบ้านดอนมูล",
    area: "ตำบลบ้านปวง อำเภอทุ่งหัวช้าง จังหวัดลำพูน",
    address1: "164 หมู่ 8 ตำบลบ้านปวง",
    address2: "อำเภอทุ่งหัวช้าง จังหวัดลำพูน 51160",
    phone: "083-3201368",
  },
  officer: { name: "นางสาวปัทมาภรณ์ ธิปัญจะ", pos: "เจ้าหน้าที่พัสดุ" },
  head: { name: "นางณัฐวรรณ ชัยนำ", pos: "หัวหน้าเจ้าหน้าที่" },
  inspector: { name: "", pos: "ครูชำนาญการ" },
  requester: { name: "", pos: "ครู" },
  finance: { name: "ว่าที่ร้อยตรีหญิงอันธิกา ตาเจริญเมือง", pos: "ครูการเงิน" },
  director: { name: "นายธนภูมิ ต๊ะสินธุ", pos: "ผู้อำนวยการโรงเรียน" },
};

function usePersistent<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {
      /* ใช้ค่าเริ่มต้น */
    }
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* เต็มหรือถูกบล็อก */
    }
  }, [key, value, ready]);
  return [value, setValue] as const;
}

/** เจ้าหน้าที่การเงิน (ผู้สำรองจ่าย) — ตัวแรกเป็นค่าเริ่มต้น */
const FINANCE_STAFF = ["ว่าที่ร้อยตรีหญิงอันธิกา ตาเจริญเมือง", "นายฐปนนท์ สีวิจี๋"] as const;
const CUSTOM_PAYER = "__custom__";
/** วงเงินเกินนี้ไม่ทำในระบบนี้ ต้องส่งต่อให้ผู้รับผิดชอบดำเนินการใน e-GP */
const EGP_LIMIT = 5000;
const isOverEgp = (amount: number) => amount > EGP_LIMIT;
function EgpBadge({ amount, className = "ml-2" }: { amount: number; className?: string }) {
  if (!isOverEgp(amount)) return null;
  return <Badge variant="destructive" className={`whitespace-nowrap ${className}`}>เกิน {formatMoney(EGP_LIMIT)} · ทำใน e-GP</Badge>;
}
/** บัญชีธนาคารของโรงเรียน (ตามรายการบัญชีในทะเบียนคู่จ่าย) — ตัวแรกเป็นค่าเริ่มต้นของชุดค่าสาธารณูปโภค */
const SCHOOL_ACCOUNTS = [
  { name: "บัญชีโรงเรียนบ้านดอนมูล (เงินอุดหนุนอื่นๆ)", no: "983-4-80284-6" },
  { name: "บัญชีอาหารกลางวันโรงเรียนบ้านดอนมูล", no: "020009350125" },
  { name: "บัญชีระดมทรัพยากรเพื่อการศึกษาโรงเรียนบ้านดอนมูล", no: "662-2-07415-1" },
  { name: "บัญชี กสศ.เพื่อโรงเรียนบ้านดอนมูล", no: "677-5-60236-7" },
  { name: "บัญชีเงินรายได้สถานศึกษา", no: "983-7-64355-2" },
].map((a) => ({ ...a, text: `${a.name} เลขที่บัญชี ${a.no}` }));

const kindLabel: Record<JobKind, string> = { buy: "จัดซื้อ", hire: "จัดจ้าง", travel: "ไปราชการ", utility: "ค่าสาธารณูปโภค", memo: "บันทึกข้อความ", lunch: "อาหารกลางวัน", unknown: "ยังไม่จัดประเภท" };

/** วัดความกว้างกล่องพรีวิว เพื่อซูมเอกสารให้พอดีจอ (ไม่ต้องเลื่อนซ้าย-ขวา) */
function useBoxWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const PX_PER_MM = 96 / 25.4;
type ZoomMode = "fit" | number;

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** ช่องชื่อบุคลากร: เลือกจากรายชื่อครู (เติมตำแหน่งให้อัตโนมัติ) หรือเลือก "อื่น ๆ" เพื่อพิมพ์เอง */
function StaffPersonFields({
  nameLabel, posLabel, value, onChange,
}: { nameLabel: string; posLabel: string; value: Person; onChange: (p: Person) => void }) {
  const [custom, setCustom] = useState(false);
  const known = isStaffName(value.name);
  const isCustom = custom || (value.name.trim() !== "" && !known);
  return (
    <>
      <Field label={nameLabel}>
        <select
          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          value={isCustom ? CUSTOM_PAYER : value.name}
          onChange={(e) => {
            const v = e.target.value;
            if (v === CUSTOM_PAYER) { setCustom(true); onChange({ ...value, name: "" }); return; }
            setCustom(false);
            onChange({ name: v, pos: v ? getStaffPosition(v) || value.pos : value.pos });
          }}
        >
          <option value="">— เลือกรายชื่อ —</option>
          {STAFF_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
          <option value={CUSTOM_PAYER}>อื่น ๆ (พิมพ์ชื่อเอง)</option>
        </select>
        {isCustom && (
          <Input className="mt-2" autoFocus placeholder="พิมพ์ชื่อ-สกุล" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
        )}
      </Field>
      <Field label={posLabel}>
        <Input list="position-list" value={value.pos} onChange={(e) => { rememberStaffPosition(value.name, e.target.value); onChange({ ...value, pos: e.target.value }); }} />
      </Field>
    </>
  );
}
function PositionDatalist() {
  const all = Array.from(new Set([...POSITION_OPTIONS, "ผู้อำนวยการโรงเรียน", "ครูอัตราจ้าง", "เจ้าหน้าที่ธุรการ", "นักการภารโรง"]));
  return <datalist id="position-list">{all.map((n) => <option key={n} value={n} />)}</datalist>;
}

function ProcurementPage() {
  const [ledger, setLedger] = useState<{ status: "loading" | "ok" | "error"; entries: LedgerEntry[]; source: string; error: string; rawCount: number; columns: string[]; sample: Record<string, unknown> | null; skipped?: LedgerSkip[] }>({
    status: "loading", entries: [], source: "", error: "", rawCount: 0, columns: [], sample: null,
  });
  const [kinds, setKinds] = usePersistent<Record<string, JobKind>>("bdmss.kinds.v1", {});
  // จำประเภทที่เลือกไว้ตาม "ชื่อรายการ" — รายการอื่นที่ชื่อเหมือนกันจะถูกจัดประเภทให้อัตโนมัติ
  const [jobs, setJobs] = usePersistent<Record<string, Job>>("bdmss.jobs.v1", {});
  const [rawSettings, setSettings] = usePersistent<Settings>("bdmss.docsettings.v1", defaultSettings);
  const settings: Settings = { ...defaultSettings, ...rawSettings };
  const [utilJobs, setUtilJobs] = usePersistent<Record<string, UtilJob>>("bdmss.utiljobs.v1", {});
  const [memoJobs, setMemoJobs] = usePersistent<Record<string, MemoJob>>("bdmss.memojobs.v1", {});
  const [lunchJobs, setLunchJobs] = usePersistent<Record<string, LunchJob>>("bdmss.lunchjobs.v1", {});
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | JobKind>("all");
  const [month, setMonth] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fiscalYear, setFiscalYear] = useState(() => getThaiFiscalYear(new Date()));

  async function load(fy = fiscalYear) {
    setLedger((s) => ({ ...s, status: "loading", error: "" }));
    try {
      const rows = await getLedgerExport({ data: { fiscalYear: fy } });
      const a = analyzeLedgerRows(rows);
      setLedger({ status: "ok", entries: a.entries, source: `ทะเบียนคู่จ่าย ปีงบประมาณ ${fy}`, error: "", rawCount: a.rawCount, columns: a.columns, sample: a.sample, skipped: a.skipped });
    } catch (e) {
      setLedger({ status: "error", entries: [], source: "", error: e instanceof Error ? e.message : String(e), rawCount: 0, columns: [], sample: null });
    }
  }
  useEffect(() => { void load(fiscalYear); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalYear]);

  async function importCsv(file: File) {
    try {
      const entries = mapLedgerRows(parseCsv(await file.text()));
      setLedger({ status: "ok", entries, source: `ไฟล์ ${file.name}`, error: "", rawCount: entries.length, columns: [], sample: null });
    } catch (e) {
      setLedger((s) => ({ ...s, status: "error", error: e instanceof Error ? e.message : String(e) }));
    }
  }

  const descKey = (e: LedgerEntry) => e.description.replace(/\s+/g, "");
  // ประเภทจัดซื้อ/จัดจ้างที่ดึงจากระบบงบประมาณ (จับคู่ด้วยยอดเงิน + ชื่อรายการ)
  const [budgetKinds, setBudgetKinds] = useState<Record<string, "buy" | "hire" | "travel">>({});
  // รายการทะเบียน (เลข บค) -> รหัสคำขอไปราชการที่เจ้าหน้าที่ยืนยันแล้ว
  const [travelLinks, setTravelLinks] = usePersistent<Record<string, string>>("bdmss.travellinks.v1", {});
  const [budgetRequests, setBudgetRequests] = useState<BudgetRequest[]>([]);
  // เลขคำขอ (ดม…/ปี) -> เลข บค ที่เจ้าหน้าที่ผูกเอง (กรณีจับคู่อัตโนมัติไม่ได้) · lunchMigrated = ย้ายงานที่เตรียมไว้ล่วงหน้าไปที่ บค แล้ว
  const [lunchLinks, setLunchLinks] = usePersistent<Record<string, string>>("bdmss.lunchlinks.v1", {});
  const [lunchMigrated, setLunchMigrated] = usePersistent<Record<string, string>>("bdmss.lunchmigrated.v1", {});
  const lunchPlan = useMemo(
    () => planLunch(budgetRequests, ledger.entries, (e) => (kinds[e.ref] ? kinds[e.ref] === "lunch" : guessJobKind(`${e.typeText} ${e.description}`) === "lunch"), lunchLinks),
    [budgetRequests, ledger.entries, kinds, lunchLinks],
  );
  // รายการทั้งหมดที่แสดง = ทะเบียนคู่จ่าย + อาหารกลางวันที่ยังรอเลข บค (ใหม่ → เก่า)
  const allEntries = useMemo(
    () => [...lunchPlan.pending, ...ledger.entries].sort((a, b) => (b.date || "").localeCompare(a.date || "")),
    [lunchPlan.pending, ledger.entries],
  );
  const [budgetKindInfo, setBudgetKindInfo] = useState<{ state: "idle" | "loading" | "ok" | "error"; total: number; typed: number; keys: string[]; error: string }>({ state: "idle", total: 0, typed: 0, keys: [], error: "" });
  useEffect(() => {
    if (ledger.status !== "ok") return;
    let alive = true;
    setBudgetKindInfo((s) => ({ ...s, state: "loading", error: "" }));
    const years = Array.from(new Set([fiscalYear, ...ledger.entries.filter((e) => e.date).map((e) => getThaiFiscalYear(new Date(e.date)))]));
    Promise.all(years.map((fiscalYear) => getBudgetKinds({ data: { fiscalYear } }).then((v) => ({ v, err: "" })).catch((e) => ({ v: null, err: e instanceof Error ? e.message : String(e) }))))
      .then((results) => {
        if (!alive) return;
        const ok = results.flatMap((r) => (r.v ? [r.v] : []));
        if (!ok.length) { setBudgetKindInfo({ state: "error", total: 0, typed: 0, keys: [], error: results.find((r) => r.err)?.err ?? "" }); return; }
        const requests = ok.flatMap((v) => v.requests);
        const found: Record<string, "buy" | "hire" | "travel"> = {};
        // ยอดเงินซ้ำกันหลายรายการในทะเบียน (เช่น 9,067.25 สองรายการ) จับคู่กับคำขอรายใดไม่ได้แน่ชัด -> ไม่เดาประเภทให้ทั้งกลุ่ม
        const amountCount = new Map<number, number>();
        for (const e of ledger.entries) { const c = Math.round(e.amount * 100); amountCount.set(c, (amountCount.get(c) ?? 0) + 1); }
        for (const e of ledger.entries) {
          if ((amountCount.get(Math.round(e.amount * 100)) ?? 0) > 1) continue;
          const k = budgetKindFor(e, requests);
          if (k) found[e.ref] = k;
        }
        setBudgetKinds(found);
        setBudgetRequests(requests);
        setBudgetKindInfo({ state: "ok", total: requests.length, typed: requests.filter((q) => q.type).length, keys: Array.from(new Set(ok.flatMap((v) => v.keys))), error: "" });
      });
    return () => { alive = false; };
  }, [ledger.status, ledger.entries, fiscalYear]);
  const kindOf = (e: LedgerEntry): JobKind => {
    if (e.pending) return "lunch"; // รอเลข บค มีเฉพาะอาหารกลางวัน
    const guess = guessJobKind(`${e.typeText} ${e.description}`);
    // ชื่อรายการเป็นสาธารณูปโภค -> เป็นค่าสาธารณูปโภคเสมอ แม้เคยเลือกเป็นจัดซื้อ/จัดจ้างไว้ผิด (เลือกประเภทอื่นที่ไม่ใช่ซื้อ/จ้างเองยังได้)
    if (guess === "utility" && (!kinds[e.ref] || kinds[e.ref] === "buy" || kinds[e.ref] === "hire" || kinds[e.ref] === "unknown")) return "utility";
    const chosen = kinds[e.ref];
    if (chosen) return chosen;
    // อาหารกลางวัน / สาธารณูปโภค / บันทึกข้อความ: ชื่อรายการบอกชัดเจน ใช้ก่อนประเภทจากระบบงบประมาณ (ที่มีแค่ซื้อ/จ้าง/ไปราชการ)
    if (guess === "lunch" || guess === "utility" || guess === "memo") return guess;
    return budgetKinds[e.ref] ?? guess;
  };
  // ประเภทผูกกับเลข บค ของรายการนั้นเท่านั้น — ไม่จำตามชื่อรายการ เพื่อไม่ให้ไปเปลี่ยนรายการอื่นที่ชื่อเหมือนกัน
  const chooseKind = (e: LedgerEntry, kind: JobKind) => {
    if (kind === "unknown") {
      setKinds((all) => { const { [e.ref]: _drop, ...rest } = all; return rest; });
    } else {
      setKinds((all) => ({ ...all, [e.ref]: kind }));
    }
  };
  const months = useMemo(
    () => Array.from(new Set(allEntries.map((e) => e.date.slice(0, 7)).filter(Boolean))).sort().reverse(),
    [allEntries],
  );
  const rows = allEntries.filter((e) => {
    if (kindFilter !== "all" && kindOf(e) !== kindFilter) return false;
    if (month !== "all" && !e.date.startsWith(month)) return false;
    const q = search.trim().toLowerCase();
    return !q || `${e.ref} ${e.description} ${e.category}`.toLowerCase().includes(q);
  });

  // การเงินลงสมุดคู่จ่ายแล้ว (จับคู่คำขอกับ บค ได้) -> ย้ายงานอาหารกลางวันที่เตรียมไว้ล่วงหน้าไปผูกกับเลข บค
  const lunchJobsRef = useRef(lunchJobs);
  lunchJobsRef.current = lunchJobs;
  const migrating = useRef(false);
  useEffect(() => {
    const todo = [...lunchPlan.matched].filter(([no, e]) => lunchMigrated[no] !== e.ref);
    if (!todo.length || migrating.current) return;
    migrating.current = true;
    void (async () => {
      try {
        for (const [requestNo, e] of todo) {
          const req = budgetRequests.find((r) => r.requestNo === requestNo);
          const local = lunchJobsRef.current[requestNo];
          let result: MigrateResult;
          try {
            result = await migrateLunchRemote<LunchJob>(requestNo, e.ref, req?.date.slice(0, 10) ?? "", e.date, local);
          } catch {
            continue; // ติดต่อส่วนกลางไม่ได้ ลองใหม่เมื่อโหลดหน้าครั้งหน้า
          }
          if (result.state === "retry") continue;
          // มีงานที่ บค นี้อยู่แล้ว ("exists") = ไม่เขียนทับ ใช้ของเดิม
          if (result.state === "moved") {
            const movedJob = result.job as LunchJob;
            setLunchJobs((all) => {
              const { [requestNo]: _old, ...rest } = all;
              return rest[e.ref] ? rest : { ...rest, [e.ref]: movedJob };
            });
          }
          setLunchMigrated((all) => ({ ...all, [requestNo]: e.ref }));
          setSelected((cur) => (cur === requestNo ? e.ref : cur));
        }
      } finally {
        migrating.current = false;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lunchPlan.matched, lunchMigrated, budgetRequests]);

  const entry = allEntries.find((e) => e.ref === selected);

  /** ประวัติเบิกค่าสาธารณูปโภคจากทะเบียนคู่จ่าย ก่อนรายการนี้ ในปีงบประมาณเดียวกัน (เรียงตามวันที่เบิก) */
  const utilHistoryFor = (cur: LedgerEntry): LedgerEntry[] => {
    if (!cur.date) return [];
    const fy = getThaiFiscalYear(new Date(cur.date));
    return ledger.entries
      .filter((x) => x.ref !== cur.ref && x.date && x.date < cur.date && kindOf(x) === "utility" && getThaiFiscalYear(new Date(x.date)) === fy)
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  if (entry && kindOf(entry) === "utility") {
    const lastUtil = Object.values(utilJobs).at(-1);
    const savedUj = utilJobs[entry.ref];
    // เลขบัญชีจากทะเบียนคู่จ่าย (ถ้ามีคอลัมน์ธนาคาร/เลขที่บัญชี)
    const sourceBank = [entry.bank, entry.account ? `เลขที่บัญชี ${entry.account}` : ""].filter(Boolean).join(" ");
    const baseUj: UtilJob = savedUj ?? {
      docDate: entry.date || toIsoDate(new Date()),
      docNo: entry.ref,
      rows: [{ month: thaiShortMonth(entry.date), water: 0, electric: 0, internet: 0, misc: 0 }],
      payerName: lastUtil?.payerName?.trim() || FINANCE_STAFF[0],
      bank: sourceBank || lastUtil?.bank || SCHOOL_ACCOUNTS[0]!.text,
      budget: lastUtil?.budget ?? 70000,
      previous: Math.round(utilHistoryFor(entry).reduce((t, x) => t + x.amount, 0) * 100) / 100,
    };
    // งานที่บันทึกไว้แล้วแต่ยังว่าง: ใช้เลข บค จากทะเบียนเป็นเลขหนังสือ และอันธิกาเป็นผู้สำรองจ่ายเริ่มต้น
    // แถวเดือนที่ยังว่างทั้งแถว: ใช้เดือนจากวันที่เบิกในทะเบียนคู่จ่ายเสมอ (ไม่ใช้เดือนที่เคยบันทึกไว้)
    const rowsFromLedger = baseUj.rows.length === 1 && !(baseUj.rows[0]!.water || baseUj.rows[0]!.electric || baseUj.rows[0]!.internet || baseUj.rows[0]!.misc)
      ? [{ ...baseUj.rows[0]!, month: thaiShortMonth(entry.date) }]
      : baseUj.rows;
    const uj: UtilJob = { ...baseUj, rows: rowsFromLedger, docDate: baseUj.docDateManual && baseUj.docDate ? baseUj.docDate : entry.date || baseUj.docDate, docNo: baseUj.docNo.trim() || entry.ref, payerName: baseUj.payerName === "" ? FINANCE_STAFF[0] : baseUj.payerName, bank: baseUj.bank.trim() ? baseUj.bank : sourceBank || SCHOOL_ACCOUNTS[0]!.text };
    return (
      <AppShell>
        <style>{documentCss}</style>
        <UtilityEditor
          entry={entry}
          job={uj}
          history={utilHistoryFor(entry)}
          update={(patch) => setUtilJobs((all) => ({ ...all, [entry.ref]: { ...uj, ...patch } }))}
          hasLocal={entry.ref in utilJobs}
          applyRemote={(data) => setUtilJobs((all) => ({ ...all, [entry.ref]: data }))}
          settings={settings}
          onBack={() => setSelected(null)}
        />
      </AppShell>
    );
  }

  if (entry && kindOf(entry) === "travel") {
    return (
      <AppShell>
        <TravelPanel
          entry={entry}
          match={matchTravelRequest(entry, budgetRequests, {
            linkedId: travelLinks[entry.ref],
            extraText: entry.typeText,
            exclude: new Set(Object.entries(travelLinks).filter(([ref]) => ref !== entry.ref).map(([, id]) => id)),
          })}
          requests={budgetRequests}
          usedIds={new Map(Object.entries(travelLinks).filter(([ref]) => ref !== entry.ref).map(([ref, id]) => [id, ref]))}
          onLink={(id) => setTravelLinks((all) => ({ ...all, [entry.ref]: id }))}
          onUnlink={() => setTravelLinks((all) => ({ ...all, [entry.ref]: "" }))}
          linkedId={travelLinks[entry.ref] ?? ""}
          hasLocalLink={entry.ref in travelLinks}
          applyRemoteLink={(id) => setTravelLinks((all) => ({ ...all, [entry.ref]: id }))}
          loading={budgetKindInfo.state === "loading"}
          onBack={() => setSelected(null)}
        />
      </AppShell>
    );
  }

  if (entry && kindOf(entry) === "lunch") {
    const prev = Object.values(lunchJobs).at(-1);
    const lj: LunchJob = lunchJobs[entry.ref] ?? defaultLunchJob(entry, prev);
    return (
      <AppShell>
        <style>{documentCss}</style>
        <LunchEditor
          entry={entry}
          job={lj}
          update={(patch) => setLunchJobs((all) => ({ ...all, [entry.ref]: { ...lj, ...patch } }))}
          hasLocal={entry.ref in lunchJobs}
          applyRemote={(data) => setLunchJobs((all) => ({ ...all, [entry.ref]: data }))}
          settings={settings}
          onBack={() => setSelected(null)}
          linkable={entry.pending ? ledger.entries.filter((x) => kindOf(x) === "lunch" && !lunchJobs[x.ref] && ![...lunchPlan.matched.values()].some((m) => m.ref === x.ref)) : []}
          onLink={(ref) => setLunchLinks((all) => ({ ...all, [entry.requestNo ?? entry.ref]: ref }))}
        />
      </AppShell>
    );
  }

  if (entry && kindOf(entry) === "memo") {
    const defaults = interestReturnMemoDefaults(entry.amount, settings.school.name);
    const savedMj = memoJobs[entry.ref];
    const mj: MemoJob = savedMj ?? { docDate: entry.date || toIsoDate(new Date()), docNo: entry.ref, ...defaults };
    return (
      <AppShell>
        <style>{documentCss}</style>
        <MemoEditor
          entry={entry}
          job={mj}
          update={(patch) => setMemoJobs((all) => ({ ...all, [entry.ref]: { ...mj, ...patch } }))}
          resetText={() => setMemoJobs((all) => ({ ...all, [entry.ref]: { ...mj, ...defaults } }))}
          hasLocal={entry.ref in memoJobs}
          applyRemote={(data) => setMemoJobs((all) => ({ ...all, [entry.ref]: data }))}
          settings={settings}
          onBack={() => setSelected(null)}
        />
      </AppShell>
    );
  }

  if (entry) {
    const lastJob = Object.values(jobs).at(-1);
    // งานที่ทำไว้แล้วของรายการชื่อเดียวกัน (ล่าสุดก่อน) — ดึงผู้ขาย/ผู้ตรวจรับ/จำนวนวัน/รายการสินค้ามาใช้อัตโนมัติ
    const similar = ledger.entries
      .filter((x) => x.ref !== entry.ref && descKey(x) === descKey(entry) && jobs[x.ref])
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((x) => jobs[x.ref])[0];
    const src = similar ?? lastJob;
    const isBlankItems = (its: DocItem[]) => its.length === 1 && !its[0]!.name.trim() && !its[0]!.price;
    const itemsTotal = (its: DocItem[]) => Math.round(its.reduce((t, i) => t + i.qty * i.price, 0) * 100) / 100;
    const project0 = similar?.project || defaultProjectName(entry.description);
    // รายการสินค้าอัตโนมัติ: ใช้ของงานชื่อเดียวกันถ้ายอดรวมตรงกับยอดในทะเบียน ไม่งั้นใส่เป็น 1 รายการเท่ายอดทะเบียน
    const isHireKind = kindOf(entry) === "hire";
    const autoItems: DocItem[] = similar && !isBlankItems(similar.items) && itemsTotal(similar.items) === Math.round(entry.amount * 100) / 100
      ? similar.items.map((i) => ({ ...i }))
      : [{ name: isHireKind ? `จ้างเหมาบริการสำหรับ${projectLabel(project0)}` : `วัสดุอุปกรณ์สำหรับ${projectLabel(project0)}`, qty: 1, unit: "รายการ", price: entry.amount }];
    const baseJob: Job = jobs[entry.ref] ?? {
      project: project0,
      purpose: similar?.purpose || "ใช้ในการจัดกิจกรรมตามโครงการ",
      days: similar?.days ?? 5,
      docDate: entry.date || toIsoDate(new Date()),
      inspectDate: addDaysIso(entry.date || toIsoDate(new Date()), (similar?.days ?? 5) - 1),
      vatIncluded: similar?.vatIncluded ?? true,
      vendor: src ? { ...emptyVendor, ...src.vendor, quoteNo: "", quoteDate: "", deliveryNoteNo: "" } : emptyVendor,
      items: autoItems,
      inspector: src?.inspector ?? settings.inspector,
      requester: src?.requester ?? settings.requester,
      done: false,
    };
    // วันที่ทำเอกสาร: ปกติยึดวันที่เบิกจากทะเบียนคู่จ่าย แต่ถ้าเจ้าหน้าที่แก้เอง (เช่น ต้องขอก่อนวันเบิก) ใช้ค่าที่แก้
    // รายการสินค้าที่ยังว่าง (เคยเปิดไว้แต่ไม่ได้กรอก) ให้เติมอัตโนมัติ
    const job: Job = { ...baseJob, attachReceipt: baseJob.attachReceipt ?? true, docDate: baseJob.docDateManual && baseJob.docDate ? baseJob.docDate : entry.date || baseJob.docDate, items: isBlankItems(baseJob.items) ? autoItems : baseJob.items };
    const update = (patch: Partial<Job>) => setJobs((all) => ({ ...all, [entry.ref]: { ...job, ...patch } }));
    return (
      <AppShell>
        <style>{documentCss}</style>
        <Editor
          entry={entry}
          kind={kindOf(entry)}
          job={job}
          update={update}
          jobs={jobs}
          hasLocal={entry.ref in jobs}
          applyRemote={(data) => setJobs((all) => ({ ...all, [entry.ref]: data }))}
          settings={settings}
          onBack={() => setSelected(null)}
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
        <div>
          <h1 className="text-2xl font-bold">จัดทำเอกสารจัดซื้อจัดจ้าง</h1>
          <p className="text-sm text-muted-foreground">
            ดึงรายการจ่ายจากทะเบียนใบสำคัญคู่จ่าย (อ้างอิงเลข บค) เลือกรายการ กรอกรายการสินค้า แล้วพิมพ์ทั้งชุดได้ทันที
          </p>
        </div>

        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 pt-6">
            <Field label="ค้นหา (เลข บค / รายการ)" className="min-w-56 flex-1">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="เช่น บค16 หรือ ทัศนศึกษา" />
            </Field>
            <Field label="ปีงบประมาณ">
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))}>
                {[0, 1, 2, 3].map((n) => {
                  const y = getThaiFiscalYear(new Date()) - n;
                  return <option key={y} value={y}>{y}</option>;
                })}
              </select>
            </Field>
            <Field label="ประเภท">
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as "all" | JobKind)}>
                <option value="all">ทั้งหมด</option>
                <option value="buy">จัดซื้อ</option>
                <option value="hire">จัดจ้าง</option>
                <option value="travel">ไปราชการ</option>
                <option value="utility">ค่าสาธารณูปโภค</option>
                <option value="memo">บันทึกข้อความ</option>
                <option value="lunch">อาหารกลางวัน</option>
                <option value="unknown">ยังไม่จัดประเภท</option>
              </select>
            </Field>
            <Field label="เดือน">
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="all">ทั้งหมด</option>
                {months.map((m) => (
                  <option key={m} value={m}>{formatThaiDate(`${m}-01`).replace(/^1 /, "")}</option>
                ))}
              </select>
            </Field>
            <Button variant="outline" onClick={() => void load(fiscalYear)}><RefreshCw className="size-4" /> โหลดใหม่</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp className="size-4" /> นำเข้า CSV</Button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); e.target.value = ""; }} />
          </CardContent>
        </Card>

        {ledger.status === "loading" && <p className="text-sm text-muted-foreground">กำลังโหลดข้อมูลจากทะเบียนคู่จ่าย...</p>}
        {ledger.status === "error" && (
          <Card className="border-destructive/40">
            <CardHeader><CardTitle className="text-base">ยังอ่านข้อมูลจากทะเบียนคู่จ่ายไม่ได้</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs">{ledger.error}</pre>
              <p>
                ตรวจว่าตั้ง Secret ชื่อ <code>FINANCE_EXPORT_API_KEY</code> แล้ว และค่าถูกต้อง
                ระหว่างนี้ใช้ปุ่ม “นำเข้า CSV” ที่ export จากทะเบียนคู่จ่ายแทนได้
              </p>
            </CardContent>
          </Card>
        )}
        {ledger.status === "ok" && (
          <p className="text-xs text-muted-foreground">
            แหล่งข้อมูล: {ledger.source} · เฉพาะรายจ่าย {ledger.entries.length} รายการ · แสดง {rows.length} รายการ
          </p>
        )}
        {ledger.status === "ok" && (() => {
          const dates = ledger.entries.map((e) => e.date).filter(Boolean).sort();
          const latest = dates.at(-1);
          const skipped = ledger.skipped ?? [];
          return (
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                รายการล่าสุดในทะเบียนที่แสดง: {latest ? formatThaiDate(latest) : "-"} · ทะเบียนส่งมา {ledger.rawCount} แถว · ไม่แสดง {skipped.length} แถว
              </p>
              {skipped.length > 0 && (
                <details className="rounded-md border bg-muted/20 px-3 py-2">
                  <summary className="cursor-pointer select-none font-medium">ดูแถวที่ระบบไม่แสดงและเหตุผล ({skipped.length}) — ถ้ารายการที่หาอยู่หายไป ดูที่นี่</summary>
                  <ul className="mt-2 space-y-1">
                    {skipped.slice(0, 200).map((x, i) => (
                      <li key={i} className="border-b border-dashed pb-1">
                        <span className="font-medium text-foreground">{x.ref || "(ไม่มีเลข บค)"}</span>{x.date ? ` · ${formatThaiDate(x.date)}` : ""}{x.description ? ` · ${x.description}` : ""}{x.amount ? ` · ${x.amount} บาท` : ""}
                        <span className="block text-amber-700">→ {x.reason}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          );
        })()}
        {ledger.status === "ok" && budgetKindInfo.state !== "idle" && (
          <p className={`text-xs ${budgetKindInfo.state === "ok" && budgetKindInfo.typed === 0 ? "text-destructive" : budgetKindInfo.state === "error" ? "text-amber-600" : "text-muted-foreground"}`}>
            {budgetKindInfo.state === "loading" && "กำลังดึงประเภทจัดซื้อ/จัดจ้างจากระบบงบประมาณ..."}
            {budgetKindInfo.state === "error" && `ยังดึงประเภทจากระบบงบประมาณไม่ได้ จึงเดาจากชื่อรายการแทน (เลือกประเภทเองได้ในช่อง “ประเภท”)${budgetKindInfo.error ? ` · ${budgetKindInfo.error}` : ""}`}
            {budgetKindInfo.state === "ok" && budgetKindInfo.typed > 0 && `ประเภทจากระบบงบประมาณ: พบคำขอ ${budgetKindInfo.total} รายการ มีประเภท ${budgetKindInfo.typed} รายการ · จับคู่กับทะเบียนได้ ${Object.keys(budgetKinds).length} รายการ`}
            {budgetKindInfo.state === "ok" && budgetKindInfo.typed === 0 && `ระบบงบประมาณส่งคำขอมา ${budgetKindInfo.total} รายการ แต่ไม่พบฟิลด์ประเภท (จัดซื้อ/จัดจ้าง) — ฟิลด์ที่ส่งมา: ${budgetKindInfo.keys.join(", ") || "-"}`}
          </p>
        )}

        {ledger.status === "ok" && ledger.entries.length === 0 && (
          <Card className="border-amber-400/60">
            <CardHeader><CardTitle className="text-base">ไม่พบรายการให้ทำเอกสาร</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {ledger.rawCount === 0 ? (
                <p>ทะเบียนคู่จ่ายตอบกลับมา 0 แถวสำหรับปีงบประมาณ {fiscalYear} ลองเลือกปีงบประมาณอื่นในช่อง “ปีงบประมาณ” ด้านบน</p>
              ) : (
                <>
                  <p>ได้ข้อมูล {ledger.rawCount} แถว แต่แปลงเป็นรายการไม่ได้ (ไม่มีเลข บค หรือจำนวนเงินเป็น 0) ส่งข้อความด้านล่างนี้ให้ผู้พัฒนาเพื่อปรับให้ตรง</p>
                  <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs">{`คอลัมน์: ${ledger.columns.join(", ")}\nตัวอย่าง: ${JSON.stringify(ledger.sample, null, 1)?.slice(0, 1200)}`}</pre>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="block w-full text-sm md:table">
            <thead className="hidden bg-muted/60 text-left text-xs text-muted-foreground md:table-header-group">
              <tr><th className="p-3">เลข บค</th><th className="p-3">วันที่</th><th className="p-3">รายการ</th><th className="p-3 text-right">จำนวนเงิน</th><th className="p-3">ประเภท</th><th className="p-3" /></tr>
            </thead>
            <tbody className="block md:table-row-group">
              {rows.map((e, idx) => {
                const k = kindOf(e);
                const egp = isOverEgp(e.amount) && (k === "buy" || k === "hire" || k === "unknown"); // ป้ายแดงเฉพาะงานจัดซื้อ/จัดจ้างที่ต้องทำใน e-GP (สาธารณูปโภค อาหารกลางวัน ไปราชการ บันทึกข้อความ ไม่ใช่)
                const ym = e.date.slice(0, 7);
                const newMonth = idx === 0 || rows[idx - 1]!.date.slice(0, 7) !== ym;
                const inMonth = newMonth ? rows.filter((x) => x.date.slice(0, 7) === ym) : [];
                return (
                  <Fragment key={e.ref}>
                  {newMonth && (
                    <tr className="block border-t bg-primary/5 md:table-row">
                      <td colSpan={6} className="block p-3 text-sm font-semibold md:table-cell">
                        {ym ? formatThaiDate(`${ym}-01`).replace(/^1 /, "") : "ไม่ระบุวันที่"}
                        <span className="ml-3 font-normal text-muted-foreground">
                          {inMonth.filter((x) => !x.pending).length} รายการ · รวม {formatMoney(inMonth.filter((x) => !x.pending).reduce((t, x) => t + x.amount, 0))} บาท
                          {inMonth.some((x) => x.pending) ? <span className="ml-3 text-amber-700">รอเลข บค {inMonth.filter((x) => x.pending).length} รายการ (ไม่รวมในยอด)</span> : null}
                        </span>
                      </td>
                    </tr>
                  )}
                  <tr className={`flow-root border-t px-3 py-2.5 md:table-row md:px-0 md:py-0 ${e.pending ? "bg-amber-50/70 hover:bg-amber-100/70" : k === "utility" ? "bg-sky-50 hover:bg-sky-100" : k === "memo" ? "bg-amber-50 hover:bg-amber-100" : egp ? "bg-red-50 text-red-700 hover:bg-red-100" : "hover:bg-muted/30"}`}>
                    <td className="inline-block px-0 py-1 align-middle md:table-cell md:p-3">
                      {e.pending ? (
                        <>
                          <Badge variant="outline" className="border-amber-400 bg-amber-100 text-amber-900">รอเลข บค</Badge>
                          <div className="mt-1 text-[11px] text-muted-foreground">คำขอ {e.requestNo}</div>
                        </>
                      ) : <Badge variant="outline">{e.ref}</Badge>}
                    </td>
                    <td className="inline-block whitespace-nowrap px-2 py-1 align-middle text-xs text-muted-foreground md:table-cell md:p-3 md:text-sm md:text-inherit">{formatThaiDate(e.date)}</td>
                    <td className="block px-0 py-1 md:table-cell md:p-3">
                      <div>{e.description}</div>
                      {egp || jobs[e.ref]?.done ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {egp ? <EgpBadge amount={e.amount} className="" /> : null}
                          {jobs[e.ref]?.done ? <Badge>ทำเอกสารแล้ว</Badge> : null}
                        </div>
                      ) : null}
                    </td>
                    <td className={`inline-block py-1 pr-3 text-left tabular-nums md:table-cell md:p-3 md:text-right ${egp ? "font-bold text-red-600" : "font-semibold md:font-normal"}`}>{formatMoney(e.amount)}</td>
                    <td className="inline-block px-0 py-1 align-middle md:table-cell md:p-3">
                      {e.pending ? <Badge className="bg-amber-500 hover:bg-amber-500">{kindLabel.lunch}</Badge> : <select className={`h-8 rounded-md border px-1 text-xs ${k === "utility" ? "border-sky-300 bg-sky-100 text-sky-900" : k === "memo" ? "border-amber-300 bg-amber-100 text-amber-900" : "bg-background"}`} value={k} onChange={(ev) => chooseKind(e, ev.target.value as JobKind)}>
                        <option value="unknown">{kindLabel.unknown}</option>
                        <option value="buy">{kindLabel.buy}</option>
                        <option value="hire">{kindLabel.hire}</option>
                        <option value="travel">{kindLabel.travel}</option>
                        <option value="utility">{kindLabel.utility}</option>
                        <option value="memo">{kindLabel.memo}</option>
                        <option value="lunch">{kindLabel.lunch}</option>
                      </select>}
                      {!e.pending && !kinds[e.ref] && budgetKinds[e.ref] === k ? <p className="mt-0.5 text-[10px] text-emerald-600">จากระบบงบประมาณ</p> : null}
                    </td>
                    <td className="float-right px-0 py-1 md:float-none md:table-cell md:p-3 md:text-right">
                      <Button size="sm" variant={e.pending ? "outline" : "default"} onClick={() => setSelected(e.ref)}>{e.pending ? "เตรียมเอกสาร" : "ทำเอกสาร"}</Button>
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
              {rows.length === 0 && ledger.status === "ok" && (
                <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">ไม่พบรายการ</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <details className="rounded-xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold">ตั้งค่าโรงเรียนและผู้ลงนาม (กรอกครั้งเดียว)</summary>
          <SettingsForm settings={settings} setSettings={setSettings} />
        </details>
      </div>
    </AppShell>
  );
}

function SettingsForm({ settings, setSettings }: { settings: Settings; setSettings: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...settings, [k]: v });
  const person = (k: "officer" | "head" | "inspector" | "requester" | "finance" | "director", label: string) => (
    <div className="grid grid-cols-2 gap-2">
      <Field label={`${label} (ชื่อ)`}><Input value={settings[k].name} onChange={(e) => set(k, { ...settings[k], name: e.target.value })} /></Field>
      <Field label="ตำแหน่ง"><Input value={settings[k].pos} onChange={(e) => set(k, { ...settings[k], pos: e.target.value })} /></Field>
    </div>
  );
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <Field label="ชื่อโรงเรียน"><Input value={settings.school.name} onChange={(e) => set("school", { ...settings.school, name: e.target.value })} /></Field>
      <Field label="ตำบล อำเภอ จังหวัด (ใต้หัวกระดาษ)"><Input value={settings.school.area} onChange={(e) => set("school", { ...settings.school, area: e.target.value })} /></Field>
      <Field label="ที่อยู่ บรรทัด 1"><Input value={settings.school.address1} onChange={(e) => set("school", { ...settings.school, address1: e.target.value })} /></Field>
      <Field label="ที่อยู่ บรรทัด 2"><Input value={settings.school.address2} onChange={(e) => set("school", { ...settings.school, address2: e.target.value })} /></Field>
      <Field label="โทรศัพท์"><Input value={settings.school.phone} onChange={(e) => set("school", { ...settings.school, phone: e.target.value })} /></Field>
      <div />
      {person("officer", "เจ้าหน้าที่พัสดุ")}
      {person("head", "หัวหน้าเจ้าหน้าที่")}
      {person("inspector", "ผู้ตรวจรับ (ค่าเริ่มต้น)")}
      {person("requester", "ผู้เบิก (ค่าเริ่มต้น)")}
      {person("finance", "ครูการเงิน (ชุดสาธารณูปโภค)")}
      {person("director", "ผู้อำนวยการ")}
    </div>
  );
}

function Editor({
  entry, kind, job, update, jobs, hasLocal, applyRemote, settings, onBack,
}: {
  entry: LedgerEntry;
  kind: JobKind;
  job: Job;
  update: (patch: Partial<Job>) => void;
  jobs: Record<string, Job>;
  hasLocal: boolean;
  applyRemote: (data: Job) => void;
  settings: Settings;
  onBack: () => void;
}) {
  const fitRef = useDocFit<HTMLDivElement>();
  const printNow = (idx: number | null) => { if (fitRef.current) printDocs(fitRef.current, idx); };
  const zoom: ZoomMode = "fit";
  const [boxRef, boxW] = useBoxWidth<HTMLDivElement>();
  const scale = (mm: number) => (zoom === "fit" ? (boxW ? Math.max(0.3, Math.min(1.5, (boxW - 32) / (mm * PX_PER_MM))) : 1) : zoom);
  const catalog = useMemo(() => {
    const m = new Map<string, { unit: string; price: number }>();
    Object.values(jobs).forEach((j) => j.items.forEach((i) => i.name && m.set(i.name, { unit: i.unit, price: i.price })));
    return m;
  }, [jobs]);
  const vendorDir = useVendorDirectory();
  // ผู้ขายที่เคยกรอกในเครื่องนี้ (เดิม) รวมกับรายชื่อกลางบนเซิร์ฟเวอร์ — ถ้าชื่อซ้ำ ใช้ข้อมูลจากรายชื่อกลาง
  const localVendors = useMemo(() => {
    const m = new Map<string, Vendor>();
    Object.values(jobs).forEach((j) => j.vendor.name && m.set(j.vendor.name, j.vendor));
    return m;
  }, [jobs]);
  const vendors = useMemo(() => {
    const m = new Map<string, Vendor>(localVendors);
    vendorDir.list.forEach((v) =>
      m.set(v.name, { ...emptyVendor, name: v.name, address1: v.address1, address2: v.address2, phone: v.phone, taxId: v.taxId, repName: v.repName, repPos: v.repPos }),
    );
    return m;
  }, [localVendors, vendorDir.list]);
  const localOnlyVendors = useMemo(() => {
    const central = new Set(vendorDir.list.map((v) => normVendorName(v.name)));
    return Array.from(localVendors.values()).filter((v) => !central.has(normVendorName(v.name)));
  }, [localVendors, vendorDir.list]);

  const total = job.items.reduce((s, i) => s + i.qty * i.price, 0);
  const diff = Math.round((total - entry.amount) * 100) / 100;
  const usable = job.items.filter((i) => i.name.trim());
  // ชุดเอกสารและคำเรียกตามประเภท: จัดซื้อ = ผู้ขาย/สินค้า · จัดจ้าง = ผู้รับจ้าง/งานจ้าง
  const isHire = kind === "hire";
  // งานจัดจ้าง: ใบสำคัญรับเงินเป็นใบสุดท้าย แนบเมื่อติ๊กเท่านั้น
  const docTitles: readonly string[] = isHire ? (job.attachReceipt === false ? hireTitles.slice(0, -1) : hireTitles) : documentTitles;
  const renderDoc = isHire ? renderHireDocument : renderDocument;
  const W = isHire
    ? { party: "ผู้รับจ้าง", partyShop: "ผู้รับจ้าง", itemsTitle: "รายการงานจ้าง", itemName: "ชื่องานจ้าง", deliver: "แล้วเสร็จภายใน (วัน)", note: "หนังสือส่งมอบงานเลขที่", oneItem: `จ้างเหมาบริการสำหรับ${projectLabel(job.project)}` }
    : { party: "ผู้ขาย", partyShop: "ผู้ขาย/ร้านค้า", itemsTitle: "รายการสินค้า", itemName: "ชื่อสินค้า", deliver: "ส่งมอบภายใน (วัน)", note: "ใบส่งของเลขที่", oneItem: `วัสดุอุปกรณ์สำหรับ${projectLabel(job.project)}` };
  const blocked =
    kind === "travel" ? "แบบฟอร์มไปราชการยังไม่พร้อมใช้ (ส่งตัวอย่างฟอร์มไปราชการมาเพิ่มได้)" :
    !job.vendor.name.trim() ? `กรอกชื่อ${W.party}ก่อนพิมพ์` :
    usable.length === 0 ? `กรอก${W.itemsTitle}อย่างน้อย 1 รายการ` :
    diff !== 0 ? `ยอดรวม${W.itemsTitle}ต้องเท่ากับยอดในทะเบียนคู่จ่าย` : "";

  const setItem = (i: number, patch: Partial<DocItem>) =>
    update({ items: job.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });
  const setVendor = (patch: Partial<Vendor>) => update({ vendor: { ...job.vendor, ...patch } });
  // เลือกผู้ขายจากรายชื่อ: เติมข้อมูลร้านทั้งหมด แต่คงเลขใบเสนอราคา/วันที่/ใบส่งของของเอกสารนี้ไว้
  const pickVendor = (name: string) => {
    const known = vendors.get(name);
    if (known) setVendor({ ...known, quoteNo: job.vendor.quoteNo, quoteDate: job.vendor.quoteDate, deliveryNoteNo: job.vendor.deliveryNoteNo });
  };

  const data: DocData = {
    ref: entry.ref,
    project: job.project,
    purpose: job.purpose,
    amount: entry.amount,
    items: usable,
    days: job.days,
    docDate: job.docDate,
    inspectDate: job.inspectDate,
    dueDate: addDaysIso(job.docDate, job.days),
    vendor: job.vendor,
    vatIncluded: job.vatIncluded,
    officer: settings.officer,
    head: settings.head,
    director: settings.director,
    inspector: job.inspector,
    requester: job.requester,
    payer: settings.finance,
    school: settings.school,
  };

  return (
    <div id="editor-top" className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <div className="doc-skip flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับรายการ</Button>
        <Badge variant="outline">{entry.ref}</Badge>
        <span className="font-semibold">{entry.description}</span>
        <span className={`ml-auto text-lg font-bold tabular-nums ${isOverEgp(entry.amount) ? "text-red-600" : ""}`}>{formatMoney(entry.amount)} บาท<EgpBadge amount={entry.amount} /></span>
      </div>

      <LunchSyncBar syncKey={`job:${entry.ref}`} job={job} hasLocal={hasLocal} apply={applyRemote} />

      <div className="doc-skip grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">1) ข้อมูลโครงการ (เติมจากทะเบียนแล้ว)</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="ชื่อโครงการ/กิจกรรม" className="sm:col-span-2"><Input value={job.project} onChange={(e) => update({ project: e.target.value })} /></Field>
            <Field label="เพื่อ (วัตถุประสงค์)" className="sm:col-span-2"><Input value={job.purpose} onChange={(e) => update({ purpose: e.target.value })} /></Field>
            <Field label="วันที่ทำเอกสาร (แก้ได้ · ปกติตามวันที่เบิกในทะเบียนคู่จ่าย)">
            <div className="space-y-1">
              <Input
                type="date"
                value={job.docDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (!next) return;
                  // วันตรวจรับที่เคยคำนวณอัตโนมัติจากวันที่เดิม ให้เลื่อนตามวันที่ใหม่
                  const followed = job.inspectDate === addDaysIso(job.docDate, job.days - 1) ? { inspectDate: addDaysIso(next, job.days - 1) } : {};
                  update({ docDate: next, docDateManual: true, ...followed });
                }}
              />
              {entry.date && job.docDate !== entry.date ? (
                <p className="text-xs text-muted-foreground">
                  วันที่เบิกในทะเบียน: {formatThaiDate(entry.date)} ·{" "}
                  <button type="button" className="underline" onClick={() => update({ docDate: entry.date, docDateManual: false, ...(job.inspectDate === addDaysIso(job.docDate, job.days - 1) ? { inspectDate: addDaysIso(entry.date, job.days - 1) } : {}) })}>ใช้ตามทะเบียน</button>
                </p>
              ) : null}
              {entry.date && job.docDate > entry.date ? <p className="text-xs text-amber-700">วันที่ทำเอกสารอยู่หลังวันที่เบิก — ปกติต้องทำก่อนหรือวันเดียวกับวันที่เบิก</p> : null}
            </div>
          </Field>
            <Field label="วันที่ตรวจรับ/เบิก"><Input type="date" value={job.inspectDate} onChange={(e) => update({ inspectDate: e.target.value })} /></Field>
            <Field label={W.deliver}><Input type="number" min={1} value={job.days} onChange={(e) => update({ days: Number(e.target.value) || 1 })} /></Field>
            <StaffPersonFields nameLabel="ผู้ตรวจรับพัสดุ (ชื่อ)" posLabel="ตำแหน่งผู้ตรวจรับ" value={job.inspector} onChange={(p) => update({ inspector: p })} />
            <StaffPersonFields nameLabel="ผู้เบิก (ชื่อ)" posLabel="ตำแหน่งผู้เบิก" value={job.requester} onChange={(p) => update({ requester: p })} />
            <PositionDatalist />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">2) {W.party}</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <VendorPicker list={vendorDir.list} status={vendorDir.status} selectedName={job.vendor.name} onPick={pickVendor} />
            <Field label={`ชื่อ${W.partyShop}`} className="sm:col-span-2">
              <Input list="vendor-list" value={job.vendor.name} onChange={(e) => {
                if (vendors.get(e.target.value)) pickVendor(e.target.value);
                else setVendor({ name: e.target.value });
              }} />
              <datalist id="vendor-list">{Array.from(vendors.keys()).map((n) => <option key={n} value={n} />)}</datalist>
            </Field>
            <VendorSyncBar vendor={job.vendor} dir={vendorDir} localOnly={vendorDir.status === "ok" ? localOnlyVendors : []} />
            <Field label="ที่อยู่ บรรทัด 1"><Input value={job.vendor.address1} onChange={(e) => setVendor({ address1: e.target.value })} /></Field>
            <Field label="ที่อยู่ บรรทัด 2"><Input value={job.vendor.address2} onChange={(e) => setVendor({ address2: e.target.value })} /></Field>
            <Field label="โทรศัพท์"><Input value={job.vendor.phone} onChange={(e) => setVendor({ phone: e.target.value })} /></Field>
            <Field label="เลขประจำตัวผู้เสียภาษี"><Input value={job.vendor.taxId} onChange={(e) => setVendor({ taxId: e.target.value })} /></Field>
            <Field label="ใบเสนอราคาเลขที่"><Input value={job.vendor.quoteNo} onChange={(e) => setVendor({ quoteNo: e.target.value })} /></Field>
            <Field label="ลงวันที่ใบเสนอราคา"><Input type="date" value={job.vendor.quoteDate} onChange={(e) => setVendor({ quoteDate: e.target.value })} /></Field>
            <Field label={`ผู้ลงนามฝั่ง${W.party}`}><Input value={job.vendor.repName} onChange={(e) => setVendor({ repName: e.target.value })} /></Field>
            <Field label="ตำแหน่ง"><Input value={job.vendor.repPos} onChange={(e) => setVendor({ repPos: e.target.value })} /></Field>
            <Field label={W.note}><Input value={job.vendor.deliveryNoteNo} onChange={(e) => setVendor({ deliveryNoteNo: e.target.value })} /></Field>
            <label className="flex items-center gap-2 pt-5 text-sm">
              <input type="checkbox" checked={job.vatIncluded} onChange={(e) => update({ vatIncluded: e.target.checked })} />
              ราคารวมภาษีมูลค่าเพิ่ม 7%
            </label>
          </CardContent>
        </Card>
      </div>

      <Card className="doc-skip">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">3) {W.itemsTitle}</CardTitle>
          <Button variant="outline" size="sm" onClick={() => update({ items: [{ name: W.oneItem, qty: 1, unit: "รายการ", price: entry.amount }] })}>
            <Wand2 className="size-4" /> ใส่เป็น 1 รายการเท่ายอดทะเบียน
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <datalist id="item-list">{Array.from(catalog.keys()).map((n) => <option key={n} value={n} />)}</datalist>
          <div className="hidden grid-cols-[1fr_5rem_6rem_7rem_7rem_2.5rem] gap-2 text-xs text-muted-foreground md:grid">
            <span>{W.itemName}</span><span>จำนวน</span><span>หน่วย</span><span>ราคา/หน่วย</span><span className="text-right">รวม</span><span />
          </div>
          {job.items.map((it, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[1fr_5rem_6rem_7rem_7rem_2.5rem]">
              <Input className="col-span-2 md:col-span-1" list="item-list" placeholder={W.itemName} value={it.name} onChange={(e) => {
                const known = catalog.get(e.target.value);
                setItem(i, known && it.price === 0 ? { name: e.target.value, unit: known.unit, price: known.price } : { name: e.target.value });
              }} />
              <Input type="number" min={0} value={it.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} />
              <Input placeholder="หน่วย" value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} />
              <Input type="number" min={0} value={it.price} onChange={(e) => setItem(i, { price: Number(e.target.value) })} />
              <div className="flex items-center justify-end text-sm tabular-nums">{formatMoney(it.qty * it.price)}</div>
              <Button variant="ghost" size="icon" aria-label="ลบรายการ" onClick={() => update({ items: job.items.filter((_, idx) => idx !== i) })}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => update({ items: [...job.items, { name: "", qty: 1, unit: "", price: 0 }] })}><Plus className="size-4" /> เพิ่มรายการ</Button>
            <p className={`text-sm font-medium ${diff === 0 ? "text-emerald-600" : "text-destructive"}`}>
              รวม {formatMoney(total)} บาท {diff === 0 ? "· ตรงกับทะเบียนคู่จ่าย" : `· ต่างจากทะเบียน ${formatMoney(diff)} บาท`}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="doc-skip sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button size="lg" onClick={() => { if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) { update({ done: true }); printNow(null); } }}>
          <Printer className="size-5" /> พิมพ์ออกเครื่องพิมพ์ ({docTitles.length} หน้า)
        </Button>
        <select className="h-10 rounded-md border bg-background px-2 text-sm" value="" onChange={(e) => { if (e.target.value === "") return; if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) printNow(Number(e.target.value)); e.target.value = ""; }}>
          <option value="">พิมพ์ทีละใบ...</option>
          {docTitles.map((t, i) => <option key={i} value={i}>{i + 1}. {t}</option>)}
        </select>
        {isHire ? (
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">
            <input type="checkbox" className="size-4" checked={job.attachReceipt !== false} onChange={(e) => update({ attachReceipt: e.target.checked })} />
            แนบใบสำคัญรับเงิน
          </label>
        ) : null}
        <span className="text-sm text-muted-foreground">{blocked ? `⚠ ${blocked}` : "พร้อมพิมพ์ — เลือกเครื่องพิมพ์ในหน้าต่างที่ขึ้นมา (กระดาษ A4, ขอบกระดาษ: ค่าเริ่มต้น, ปิดส่วนหัว/ท้ายกระดาษ)"}</span>
      </div>


      <div ref={boxRef} className="doc-zoom overflow-x-hidden rounded-xl bg-muted/50 p-3">
        <div ref={fitRef} className="doc-print-area doc-sheet">
          {docTitles.map((_, i) => (
            <div key={i} data-doc={i} style={{ zoom: scale(210) }}>
              <div className="doc-skip mb-1 flex items-center justify-between gap-2 px-1">
                <span className="text-xs text-muted-foreground">{i + 1}. {docTitles[i]}</span>
                <Button variant="outline" size="sm" onClick={() => { if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) printNow(i); }}><Printer className="size-4" /> พิมพ์ใบนี้</Button>
              </div>
              {renderDoc(i, data)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MemoEditor({
  entry, job, update, resetText, hasLocal, applyRemote, settings, onBack,
}: {
  entry: LedgerEntry;
  job: MemoJob;
  update: (patch: Partial<MemoJob>) => void;
  resetText: () => void;
  hasLocal: boolean;
  applyRemote: (data: MemoJob) => void;
  settings: Settings;
  onBack: () => void;
}) {
  const fitRef = useDocFit<HTMLDivElement>();
  const [boxRef, boxW] = useBoxWidth<HTMLDivElement>();
  const scale = boxW ? Math.max(0.3, Math.min(1.5, (boxW - 32) / (210 * PX_PER_MM))) : 1;
  const blocked = !job.subject.trim() ? "กรอกเรื่องก่อนพิมพ์" : !job.to.trim() ? "กรอกชื่อผู้รับ (เรียน) ก่อนพิมพ์" : "";
  const printNow = () => { if (fitRef.current && (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`))) printDocs(fitRef.current, null); };
  const setPara = (i: number, v: string) => update({ paragraphs: job.paragraphs.map((t, idx) => (idx === i ? v : t)) });
  const data: MemoData = {
    docNo: job.docNo.trim() || entry.ref,
    docDate: job.docDate,
    subject: job.subject,
    to: job.to,
    enclosure: job.enclosure,
    paragraphs: job.paragraphs,
    signer: settings.director,
    school: settings.school,
  };

  return (
    <div id="editor-top" className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <div className="doc-skip flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับรายการ</Button>
        <Badge variant="outline">{entry.ref}</Badge>
        <Badge>บันทึกข้อความ</Badge>
        <span className="font-semibold">{entry.description}</span>
        <span className="ml-auto text-lg font-bold tabular-nums">{formatMoney(entry.amount)} บาท</span>
      </div>

      <LunchSyncBar syncKey={`memo:${entry.ref}`} job={job} hasLocal={hasLocal} apply={applyRemote} />

      <Card className="doc-skip">
        <CardHeader><CardTitle className="text-base">ข้อความบันทึก</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="ที่ (เลขหนังสือ) — ใช้เลข บค จากทะเบียน"><Input value={job.docNo} placeholder={entry.ref} onChange={(e) => update({ docNo: e.target.value })} /></Field>
          <Field label="วันที่ (ตามวันที่ในทะเบียนคู่จ่าย)"><Input type="date" value={job.docDate} onChange={(e) => update({ docDate: e.target.value })} /></Field>
          <Field label="เรื่อง" className="sm:col-span-2"><Input value={job.subject} onChange={(e) => update({ subject: e.target.value })} /></Field>
          <Field label="เรียน" className="sm:col-span-2"><Input value={job.to} onChange={(e) => update({ to: e.target.value })} /></Field>
          <Field label="สิ่งที่ส่งมาด้วย (เว้นว่าง = ไม่แสดงบรรทัดนี้)" className="sm:col-span-2"><Input value={job.enclosure} onChange={(e) => update({ enclosure: e.target.value })} /></Field>
          {job.paragraphs.map((t, i) => (
            <div key={i} className="space-y-1 sm:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">ย่อหน้าที่ {i + 1}</span>
                <Button variant="ghost" size="icon" aria-label="ลบย่อหน้า" onClick={() => update({ paragraphs: job.paragraphs.filter((_, idx) => idx !== i) })}><Trash2 className="size-4" /></Button>
              </div>
              <Textarea rows={3} value={t} onChange={(e) => setPara(i, e.target.value)} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button variant="outline" size="sm" onClick={() => update({ paragraphs: [...job.paragraphs, ""] })}><Plus className="size-4" /> เพิ่มย่อหน้า</Button>
            <Button variant="outline" size="sm" onClick={() => { if (window.confirm("แทนที่ข้อความทั้งหมดด้วยข้อความตัวอย่างขอส่งคืนเงินดอกเบี้ยให้ อบต. ?")) resetText(); }}><Wand2 className="size-4" /> ใช้ข้อความตัวอย่าง: ส่งคืนเงินดอกเบี้ย</Button>
          </div>
          <p className="text-sm text-muted-foreground sm:col-span-2">ผู้ลงนาม: {settings.director.name} ({settings.director.pos}) — แก้ได้ที่การตั้งค่าเอกสาร</p>
        </CardContent>
      </Card>

      <div className="doc-skip sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button size="lg" onClick={printNow}><Printer className="size-5" /> พิมพ์ออกเครื่องพิมพ์ (1 หน้า)</Button>
        <span className="text-sm text-muted-foreground">{blocked ? `⚠ ${blocked}` : "พร้อมพิมพ์ — เลือกเครื่องพิมพ์ในหน้าต่างที่ขึ้นมา (กระดาษ A4, ขอบกระดาษ: ค่าเริ่มต้น, ปิดส่วนหัว/ท้ายกระดาษ)"}</span>
      </div>

      <div ref={boxRef} className="doc-zoom overflow-x-hidden rounded-xl bg-muted/50 p-3">
        <div ref={fitRef} className="doc-print-area doc-sheet">
          <div data-doc={0} style={{ zoom: scale }}>
            {renderMemoDocument(data)}
          </div>
        </div>
      </div>
    </div>
  );
}

const defaultLunchJob = (entry: LedgerEntry, prev?: LunchJob): LunchJob => ({
  docDate: entry.date || toIsoDate(new Date()),
  contractNo: prev?.contractNo ?? "",
  contractDate: prev?.contractDate ?? "",
  contractTotal: prev?.contractTotal ?? 0,
  periodNo: prev && /^\d+$/.test(prev.periodNo) ? String(Number(prev.periodNo) + 1) : "",
  contractor: prev?.contractor ?? { name: "", address: "", taxId: "" },
  students: prev?.students ?? 0,
  rate: prev?.rate ?? 27,
  whtRate: prev?.whtRate ?? 1,
  rows: [],
  committee: prev?.committee ?? [
    { name: "นายเกรียงศักดิ์ สุทา", pos: "" },
    { name: "นางสาวพิมพ์ใจ เกื้อกูลวงศ์", pos: "" },
    { name: "นางสาวชลากร อุ่นปวง", pos: "" },
  ],
  projectNo: prev?.projectNo ?? "",
  contractCtrlNo: prev?.contractCtrlNo ?? "",
  inspectCtrlNo: "",
  schoolTaxId: prev?.schoolTaxId ?? "0 9940 00459 49 1",
});

/** วันทำการ (จันทร์–ศุกร์) ระหว่างสองวันที่ — วันหยุดนักขัตฤกษ์ให้ลบแถวเอง */
function weekdaysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const a = new Date(`${from}T00:00:00`), b = new Date(`${to}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return out;
  for (let d = a; d <= b && out.length < 62; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(toIsoDate(d));
  }
  return out;
}

/** ช่องรูปอาหารของแต่ละวัน: ถ่าย/เลือกรูป → ย่ออัตโนมัติ → อัปโหลด · แสดงรูปย่อ · ลบได้ */
function LunchPhotoCell({ row, onChange }: { row: LunchRow; onChange: (photo: string | undefined) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setErr("");
    try {
      const url = await uploadLunchPhoto(row.date, file);
      if (row.photo) void removeLunchPhoto(row.photo);
      onChange(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1">
      {row.photo ? (
        <div className="relative">
          <img src={row.photo} alt="ภาพอาหาร" className="h-20 w-full rounded border object-cover" />
          <button type="button" className="absolute right-1 top-1 rounded bg-background/90 p-1 shadow" aria-label="ลบรูป" onClick={() => { void removeLunchPhoto(row.photo!); onChange(undefined); }}><Trash2 className="size-3.5" /></button>
        </div>
      ) : null}
      <label className="flex cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs hover:bg-muted">
        <ImagePlus className="size-4" /> {busy ? "กำลังอัปโหลด…" : row.photo ? "เปลี่ยนรูป" : "เพิ่มรูปอาหาร"}
        <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

function LunchEditor({
  entry, job, update, hasLocal, applyRemote, settings, onBack, linkable = [], onLink,
}: {
  entry: LedgerEntry;
  job: LunchJob;
  update: (patch: Partial<LunchJob>) => void;
  hasLocal: boolean;
  applyRemote: (data: LunchJob) => void;
  settings: Settings;
  onBack: () => void;
  /** (เฉพาะรายการรอเลข บค) รายการอาหารกลางวันในทะเบียนที่ยังไม่มีงาน ให้เลือกผูกเองเมื่อจับคู่อัตโนมัติไม่ได้ */
  linkable?: LedgerEntry[];
  onLink?: (ref: string) => void;
}) {
  const fitRef = useDocFit<HTMLDivElement>();
  const [boxRef, boxW] = useBoxWidth<HTMLDivElement>();
  const scale = boxW ? Math.max(0.3, Math.min(1.5, (boxW - 32) / (210 * PX_PER_MM))) : 1;
  const [gen, setGen] = useState({ from: "", to: "" });
  type ImpRow = { date: string; raw: string; edited?: string; skip?: boolean };
  const [imp, setImp] = useState<null | { file: string; rows: ImpRow[]; holidays: string[]; warnings: string[]; from: string; to: string }>(null);
  const [rice, setRice] = useState(true);
  const tplMonths = fiscalMonths(job.docDate || entry.date || toIsoDate(new Date()));
  const [tplMonth, setTplMonth] = useState("");
  const tplKey = tplMonths.find((m) => m.key === (tplMonth || job.docDate.slice(0, 7)))?.key ?? tplMonths[0]!.key;
  const [impBusy, setImpBusy] = useState(false);

  // ผู้รับจ้าง/สัญญาที่เคยกรอกไว้ใน บค อื่น (จากส่วนกลาง ทุกเครื่องเห็นตรงกัน) + รายชื่อกลาง
  const contractorDir = useVendorDirectory();
  type LunchSrc = { ref: string; job: LunchJob; updatedAt: string };
  const [lunchSrc, setLunchSrc] = useState<LunchSrc[] | null>(null);
  const [lunchSrcErr, setLunchSrcErr] = useState("");
  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const rows = await listLunchJobs();
        const found: LunchSrc[] = [];
        for (const r of rows) {
          const ref = r.key.replace(/^lunch:/, "");
          if (ref === entry.ref) continue;
          try {
            const j = JSON.parse(r.json) as LunchJob;
            if (j?.contractor?.name?.trim()) found.push({ ref, job: j, updatedAt: r.updatedAt });
          } catch { /* ข้ามรายการที่อ่านไม่ได้ */ }
        }
        if (!off) setLunchSrc(found);
      } catch (e) {
        if (!off) setLunchSrcErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { off = true; };
  }, [entry.ref]);
  // รวมเป็น "ผู้รับจ้าง + สัญญา" ชุดเดียวกัน (ใช้ซ้ำหลาย บค) ใหม่สุดก่อน
  // รายการที่ลบออกจากตัวเลือกแล้ว (เก็บที่ส่วนกลาง ทุกเครื่องเห็นตรงกัน) — ลบแค่ตัวเลือก ไม่ได้แก้เอกสารของ บค ต้นทาง
  const HIDDEN_KEY = "cfg:hidden-contractors";
  const [hidden, setHidden] = useState<string[]>([]);
  const [hiddenNote, setHiddenNote] = useState("");
  const hiddenVersion = useRef<string | null>(null);
  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const r = await loadLunchJob({ data: { key: HIDDEN_KEY } });
        if (off) return;
        hiddenVersion.current = r?.version ?? null;
        const list = r ? (JSON.parse(r.json) as unknown) : [];
        setHidden(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
      } catch { /* โหลดไม่ได้ = ไม่ซ่อนอะไร */ }
    })();
    return () => { off = true; };
  }, []);
  const saveHidden = async (next: string[]) => {
    setHiddenNote("");
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { version } = await saveLunchJob({ data: { key: HIDDEN_KEY, json: JSON.stringify(next), base: hiddenVersion.current } });
        if (version) { hiddenVersion.current = version; setHidden(next); return; }
        // มีคนแก้พร้อมกัน: โหลดรุ่นล่าสุดแล้วรวมกัน
        const r = await loadLunchJob({ data: { key: HIDDEN_KEY } });
        hiddenVersion.current = r?.version ?? null;
        const remote = r ? (JSON.parse(r.json) as string[]) : [];
        next = next.length >= hidden.length ? Array.from(new Set([...remote, ...next])) : next;
      } catch (e) {
        setHiddenNote(`ลบไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
        return;
      }
    }
    setHiddenNote("ลบไม่สำเร็จ มีการแก้ไขพร้อมกัน ลองอีกครั้ง");
  };
  const allLunchGroups = useMemo(() => {
    const m = new Map<string, { key: string; src: LunchSrc; refs: string[] }>();
    for (const x of lunchSrc ?? []) {
      const k = `${normVendorName(x.job.contractor.name)}|${x.job.contractNo.trim()}`;
      const g = m.get(k);
      if (g) g.refs.push(x.ref); else m.set(k, { key: k, src: x, refs: [x.ref] });
    }
    return Array.from(m.values());
  }, [lunchSrc]);
  const lunchGroups = useMemo(() => allLunchGroups.filter((g) => !hidden.includes(g.key)), [allLunchGroups, hidden]);
  const hiddenCount = allLunchGroups.length - lunchGroups.length;
  const [impErr, setImpErr] = useState("");
  const readMenuFile = async (file: File) => {
    setImpErr(""); setImpBusy(true);
    try {
      let table: unknown[][];
      if (/\.csv$/i.test(file.name)) table = parseCsvTable(await file.text());
      else {
        const { readSheet } = await import("read-excel-file/universal-single-thread");
        table = (await readSheet(file)) as unknown[][];
      }
      const res = parseLunchTable(table);
      if (!res.rows.length) { setImp(null); setImpErr('ไม่พบรายการอาหารในไฟล์ — ตรวจว่ามีหัวตาราง "วันที่" และ "เมนู 1…" (ดาวน์โหลดไฟล์ต้นแบบด้านบนเป็นตัวอย่าง)'); return; }
      setImp({ file: file.name, rows: res.rows.map((r) => ({ date: r.date, raw: r.menu })), holidays: res.holidays, warnings: res.warnings, from: res.rows[0]!.date, to: res.rows[res.rows.length - 1]!.date });
    } catch {
      setImp(null); setImpErr("อ่านไฟล์ไม่ได้ — ใช้ไฟล์ .xlsx (ไม่ใช่ .xls เก่า) หรือ .csv ที่บันทึกเป็น UTF-8");
    } finally { setImpBusy(false); }
  };
  const impMenu = (r: ImpRow) => r.edited ?? (rice ? addRice(r.raw) : r.raw);
  const impInRange = (r: ImpRow) => !!imp && r.date >= imp.from && r.date <= imp.to;
  const impPicked = imp ? imp.rows.filter((r) => impInRange(r) && !r.skip) : [];
  const setImpRow = (date: string, patch: Partial<ImpRow>) => setImp((cur) => (cur ? { ...cur, rows: cur.rows.map((r) => (r.date === date ? { ...r, ...patch } : r)) } : cur));
  const doImport = () => {
    if (!impPicked.length) return;
    if (job.rows.length && !window.confirm(`แทนที่รายการอาหารเดิม ${job.rows.length} วัน ด้วยรายการที่นำเข้า ${impPicked.length} วัน ?`)) return;
    const photos = new Map(job.rows.filter((r) => r.photo).map((r) => [r.date, r.photo as string]));
    update({ rows: impPicked.map((r) => ({ date: r.date, menu: impMenu(r), ...(photos.has(r.date) ? { photo: photos.get(r.date) as string } : {}) })) });
    setImp(null);
    document.getElementById("lunch-rows")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const printNow = (idx: number | null) => { if (fitRef.current) printDocs(fitRef.current, idx); };

  const data: LunchData = {
    ref: entry.pending ? PENDING_REF_TEXT : entry.ref,
    docDate: job.docDate,
    contractNo: job.contractNo,
    contractDate: job.contractDate,
    contractTotal: job.contractTotal,
    periodNo: job.periodNo,
    contractor: job.contractor,
    students: job.students,
    rate: job.rate,
    whtRate: job.whtRate,
    rows: job.rows,
    committee: job.committee,
    projectNo: job.projectNo,
    contractCtrlNo: job.contractCtrlNo,
    inspectCtrlNo: job.inspectCtrlNo,
    schoolTaxId: job.schoolTaxId,
    officer: settings.officer,
    head: settings.head,
    director: settings.director,
    payer: settings.finance,
    school: settings.school,
  };
  const total = lunchTotal(data), tax = lunchTax(data), net = lunchNet(data);
  const matches = Math.abs(total - entry.amount) < 0.005 || Math.abs(net - entry.amount) < 0.005;
  const pendingNote = entry.pending ? "ยังไม่มีเลข บค (การเงินยังไม่ลงสมุดคู่จ่าย) ช่อง “ที่” ของเอกสารจะว่างไว้ ต้องเขียนเลข บค เพิ่มเองหลังพิมพ์" : "";
  const blockedBase = !job.contractor.name.trim() ? "กรอกชื่อผู้รับจ้างก่อนพิมพ์"
    : !job.rows.length ? "เพิ่มรายการอาหารรายวันก่อนพิมพ์"
    : !job.students ? "กรอกจำนวนนักเรียนก่อนพิมพ์"
    : !matches ? `ยอดรวมในเอกสาร ${formatMoney(total)} ไม่ตรงกับ${entry.pending ? "ยอดคำขอ" : "ยอดทะเบียน"} ${formatMoney(entry.amount)}` : "";
  const blocked = [pendingNote, blockedBase].filter(Boolean).join("\n");
  const confirmPrint = (fn: () => void) => { if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) fn(); };
  const setRow = (i: number, patch: Partial<LunchRow>) => update({ rows: job.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const setContractor = (patch: Partial<LunchJob["contractor"]>) => update({ contractor: { ...job.contractor, ...patch } });
  const num = (v: string) => (v === "" ? 0 : Number(v) || 0);

  return (
    <div id="editor-top" className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <div className="doc-skip flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับรายการ</Button>
        {entry.pending ? (
          <>
            <Badge variant="outline" className="border-amber-400 bg-amber-100 text-amber-900">รอเลข บค</Badge>
            <Badge variant="outline">คำขอ {entry.requestNo}</Badge>
          </>
        ) : <Badge variant="outline">{entry.ref}</Badge>}
        <Badge>อาหารกลางวัน</Badge>
        <span className="font-semibold">{entry.description}</span>
        <span className="ml-auto text-lg font-bold tabular-nums">{formatMoney(entry.amount)} บาท</span>
      </div>

      {entry.pending && (
        <div className="doc-skip space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            <b>เตรียมล่วงหน้าได้เลย</b> — รายการนี้มาจากคำขอ {entry.requestNo} ในระบบงบประมาณ ยังไม่มีเลข บค ข้อมูลที่กรอกจะบันทึกไว้ที่ส่วนกลาง
            และย้ายไปผูกกับเลข บค ให้อัตโนมัติเมื่อการเงินลงสมุดคู่จ่าย (ยอดตรงกัน หรือมีเลขคำขอเขียนไว้ในรายการ)
            ช่อง “ที่” ในเอกสารจะว่างไว้จนกว่าจะมีเลข บค
          </p>
          {linkable.length > 0 && onLink ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium">การเงินลงสมุดแล้วแต่ระบบยังไม่จับคู่ให้ (ยอดไม่ตรง)? เลือกเลข บค ที่ตรงกับคำขอนี้เพื่อผูกเอง</span>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground"
                value=""
                onChange={(ev) => {
                  const ref = ev.target.value;
                  if (!ref) return;
                  const t = linkable.find((x) => x.ref === ref);
                  if (window.confirm(`ผูกคำขอ ${entry.requestNo} กับ ${ref}${t ? ` (${t.description} · ${formatMoney(t.amount)} บาท)` : ""} ?\nงานที่เตรียมไว้จะย้ายไปอยู่ที่ ${ref}`)) onLink(ref);
                }}
              >
                <option value="">— เลือกเลข บค —</option>
                {linkable.map((x) => <option key={x.ref} value={x.ref}>{x.ref} · {formatThaiDate(x.date)} · {x.description} · {formatMoney(x.amount)} บาท</option>)}
              </select>
            </label>
          ) : null}
        </div>
      )}

      <LunchSyncBar syncKey={`lunch:${entry.ref}`} job={job} hasLocal={hasLocal} apply={applyRemote} />

      <div className="doc-skip grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">1) ผู้รับจ้างและสัญญาจ้าง</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-lg border border-dashed bg-muted/20 p-3 sm:col-span-2">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">ใช้ผู้รับจ้างและสัญญาจาก บค อื่นที่เคยกรอกแล้ว (ไม่ต้องพิมพ์ซ้ำ)</span>
                <select
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value=""
                  disabled={lunchSrc === null}
                  onChange={(e) => {
                    const g = lunchGroups[Number(e.target.value)];
                    if (!g) return;
                    if (job.contractor.name.trim() && !window.confirm(`แทนที่ผู้รับจ้างและสัญญาของ ${entry.ref} ด้วยข้อมูลของ "${g.src.job.contractor.name}" ?`)) return;
                    const s = g.src.job;
                    update({
                      contractor: { ...s.contractor }, contractNo: s.contractNo, contractDate: s.contractDate, contractTotal: s.contractTotal,
                      contractCtrlNo: s.contractCtrlNo, projectNo: s.projectNo, students: s.students, rate: s.rate, whtRate: s.whtRate,
                      committee: s.committee.map((c) => ({ ...c })), schoolTaxId: s.schoolTaxId,
                    });
                  }}
                >
                  <option value="">
                    {lunchSrc === null ? (lunchSrcErr ? "โหลดจากส่วนกลางไม่ได้" : "กำลังโหลด…") : lunchGroups.length ? "— เลือกจากที่เคยกรอก —" : "ยังไม่มี บค อื่นที่กรอกผู้รับจ้างไว้"}
                  </option>
                  {lunchGroups.map((g, i) => (
                    <option key={i} value={i}>
                      {g.src.job.contractor.name} · สัญญา {g.src.job.contractNo || "-"}{g.src.job.contractTotal ? ` · วงเงิน ${formatMoney(g.src.job.contractTotal)}` : ""} · ใช้ใน {g.refs.slice(0, 3).join(", ")}{g.refs.length > 3 ? ` +${g.refs.length - 3}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {lunchGroups.length > 0 || hiddenCount > 0 ? (
                <details className="rounded-md border bg-background px-3 py-2 text-sm">
                  <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground">จัดการตัวเลือกที่เลือกได้ ({lunchGroups.length} รายการ) — ลบรายการที่ไม่ใช้</summary>
                  <ul className="mt-2 space-y-1.5">
                    {lunchGroups.map((g) => (
                      <li key={g.key} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate">{g.src.job.contractor.name} · สัญญา {g.src.job.contractNo || "-"} · ใช้ใน {g.refs.join(", ")}</span>
                        <Button
                          type="button" size="sm" variant="ghost" className="shrink-0 text-red-600"
                          onClick={() => { if (window.confirm(`ลบ "${g.src.job.contractor.name}" ออกจากตัวเลือก?\nเอกสารของ ${g.refs.join(", ")} ไม่ได้รับผลกระทบ`)) void saveHidden([...hidden, g.key]); }}
                        >
                          ลบ
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {hiddenCount > 0 ? (
                    <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => { if (window.confirm(`นำรายการที่ลบไว้ ${hiddenCount} รายการกลับมา?`)) void saveHidden([]); }}>
                      กู้คืนรายการที่ลบไว้ ({hiddenCount})
                    </Button>
                  ) : null}
                  {hiddenNote ? <p className="mt-1 text-xs text-red-600">{hiddenNote}</p> : null}
                </details>
              ) : null}
              <p className="text-xs text-muted-foreground">จะคัดลอกผู้รับจ้าง สัญญา เลขคุมสัญญา เลข e-GP จำนวนนักเรียน อัตรา ภาษี คณะกรรมการ และเลขภาษีโรงเรียน — งวดที่ รายการอาหารรายวัน และเลขคุมตรวจรับของงวดนี้ยังกรอกเองตามปกติ</p>
              {lunchSrcErr ? <p className="text-xs text-red-600">โหลดข้อมูลจาก บค อื่นไม่ได้: {lunchSrcErr}</p> : null}
              <VendorPicker
                list={contractorDir.list}
                status={contractorDir.status}
                selectedName={job.contractor.name}
                onPick={(name) => {
                  const v = contractorDir.list.find((x) => normVendorName(x.name) === normVendorName(name));
                  if (v) setContractor({ name: v.name, address: [v.address1, v.address2].filter(Boolean).join(" "), taxId: v.taxId });
                }}
              />
              <VendorSyncBar vendor={{ name: job.contractor.name, address1: job.contractor.address, taxId: job.contractor.taxId }} dir={contractorDir} localOnly={[]} />
            </div>
            <Field label="ชื่อผู้รับจ้าง" className="sm:col-span-2"><Input value={job.contractor.name} onChange={(e) => setContractor({ name: e.target.value })} /></Field>
            <Field label="ที่อยู่ผู้รับจ้าง (เช่น 120 หมู่ 8 ตำบล… อำเภอ… จังหวัด…)" className="sm:col-span-2"><Input value={job.contractor.address} onChange={(e) => setContractor({ address: e.target.value })} /></Field>
            <Field label="เลขประจำตัวประชาชน/ผู้เสียภาษีผู้รับจ้าง" className="sm:col-span-2"><Input value={job.contractor.taxId} onChange={(e) => setContractor({ taxId: e.target.value })} /></Field>
            <Field label="สัญญาจ้างเลขที่ (เช่น 09/2569)"><Input value={job.contractNo} onChange={(e) => update({ contractNo: e.target.value })} /></Field>
            <Field label="ลงวันที่ (สัญญา)"><Input type="date" value={job.contractDate} onChange={(e) => update({ contractDate: e.target.value })} /></Field>
            <Field label="วงเงินตามสัญญาทั้งสัญญา (บาท)"><Input type="number" min={0} value={job.contractTotal || ""} onChange={(e) => update({ contractTotal: num(e.target.value) })} /></Field>
            <Field label="งวดที่"><Input value={job.periodNo} onChange={(e) => update({ periodNo: e.target.value })} /></Field>
            <Field label="จำนวนนักเรียน (คน)"><Input type="number" min={0} value={job.students || ""} onChange={(e) => update({ students: num(e.target.value) })} /></Field>
            <Field label="อัตราต่อคนต่อวัน (บาท)"><Input type="number" min={0} step="0.01" value={job.rate || ""} onChange={(e) => update({ rate: num(e.target.value) })} /></Field>
            <Field label="หักภาษี ณ ที่จ่าย (%)"><Input type="number" min={0} step="0.1" value={job.whtRate} onChange={(e) => update({ whtRate: num(e.target.value) })} /></Field>
            <Field label="วันที่ทำเอกสาร"><Input type="date" value={job.docDate} onChange={(e) => update({ docDate: e.target.value })} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">2) คณะกรรมการตรวจรับและเลขอ้างอิง e-GP</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {job.committee.map((m, i) => (
              <Field key={i} label={i === 0 ? "ประธานกรรมการตรวจรับ" : `กรรมการคนที่ ${i}`} className="sm:col-span-2">
                <select
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={m.name}
                  onChange={(e) => update({ committee: job.committee.map((c, k) => (k === i ? { ...c, name: e.target.value } : c)) })}
                >
                  <option value="">— เลือกรายชื่อ —</option>
                  {m.name && !STAFF_NAMES.includes(m.name) ? <option value={m.name}>{m.name}</option> : null}
                  {STAFF_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
            ))}
            <Field label="เลขที่โครงการ (e-GP)"><Input value={job.projectNo} onChange={(e) => update({ projectNo: e.target.value })} /></Field>
            <Field label="เลขคุมสัญญา"><Input value={job.contractCtrlNo} onChange={(e) => update({ contractCtrlNo: e.target.value })} /></Field>
            <Field label="เลขคุมตรวจรับ (ของงวดนี้)"><Input value={job.inspectCtrlNo} onChange={(e) => update({ inspectCtrlNo: e.target.value })} /></Field>
            <Field label="เลขประจำตัวผู้เสียภาษีของโรงเรียน"><Input value={job.schoolTaxId} onChange={(e) => update({ schoolTaxId: e.target.value })} /></Field>
            <p className="text-sm text-muted-foreground sm:col-span-2">
              ผู้ลงนาม: เจ้าหน้าที่พัสดุ {settings.officer.name} · หัวหน้า {settings.head.name} · ผู้อำนวยการ {settings.director.name} · ผู้จ่ายเงิน {settings.finance.name} — แก้ได้ที่การตั้งค่าเอกสาร
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="doc-skip">
        <CardHeader><CardTitle className="text-base">นำเข้ารายการอาหารจากไฟล์ (.xlsx / .csv)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <select aria-label="เลือกเดือนของไฟล์ต้นแบบ" className="h-9 rounded-md border bg-background px-2 text-sm" value={tplKey} onChange={(e) => setTplMonth(e.target.value)}>
              {tplMonths.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <Button type="button" variant="outline" size="sm" onClick={() => downloadLunchTemplate(tplKey)}>ดาวน์โหลดไฟล์ต้นแบบ (.xlsx)</Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted">
              <FileUp className="size-4" /> {impBusy ? "กำลังอ่านไฟล์…" : "เลือกไฟล์เมนูอาหาร"}
              <input type="file" accept=".xlsx,.csv,text/csv" hidden disabled={impBusy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void readMenuFile(f); e.target.value = ""; }} />
            </label>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={rice} onChange={(e) => setRice(e.target.checked)} /> เติม "ข้าวสวยขาว" ให้วันที่ไม่มีข้าว/เส้น</label>
          </div>
          {impErr ? <p className="text-sm font-medium text-red-600">{impErr}</p> : null}
          {imp ? (
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm">ไฟล์ <b>{imp.file}</b> · พบ {imp.rows.length} วัน{imp.holidays.length ? <> · ข้ามวันหยุด {imp.holidays.map((d) => formatThaiDate(d)).join(", ")}</> : null}</p>
              {imp.warnings.map((w, i) => <p key={i} className="text-sm text-amber-700">⚠ {w}</p>)}
              <div className="flex flex-wrap items-end gap-2">
                <Field label="นำเข้าตั้งแต่วันที่"><Input type="date" value={imp.from} onChange={(e) => setImp({ ...imp, from: e.target.value })} /></Field>
                <Field label="ถึงวันที่ (ช่วงของงวดนี้)"><Input type="date" value={imp.to} onChange={(e) => setImp({ ...imp, to: e.target.value })} /></Field>
                <Button onClick={doImport} disabled={!impPicked.length}>นำเข้า {impPicked.length} วัน</Button>
                <Button variant="ghost" onClick={() => setImp(null)}>ยกเลิก</Button>
              </div>
              <p className="text-xs text-muted-foreground">ตรวจและแก้เมนูได้ก่อนนำเข้า · เมนู 1 รายการต่อ 1 บรรทัด · เอาเครื่องหมายถูกออกเพื่อข้ามวันนั้น</p>
              <div className="space-y-2">
                {imp.rows.filter(impInRange).map((r) => (
                  <div key={r.date} className={`grid gap-2 rounded-md border p-2 sm:grid-cols-[auto_9rem_1fr] ${r.skip ? "opacity-50" : ""}`}>
                    <input type="checkbox" aria-label="นำเข้าวันนี้" checked={!r.skip} onChange={(e) => setImpRow(r.date, { skip: !e.target.checked })} />
                    <span className="text-sm font-medium">{formatThaiDate(r.date)}</span>
                    <Textarea rows={Math.max(2, impMenu(r).split("\n").length)} value={impMenu(r)} onChange={(e) => setImpRow(r.date, { edited: e.target.value })} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card id="lunch-rows" className="doc-skip">
        <CardHeader><CardTitle className="text-base">3) รายการอาหารรายวัน ({job.rows.length} วัน)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Field label="สร้างวันทำการ จากวันที่"><Input type="date" value={gen.from} onChange={(e) => setGen({ ...gen, from: e.target.value })} /></Field>
            <Field label="ถึงวันที่"><Input type="date" value={gen.to} onChange={(e) => setGen({ ...gen, to: e.target.value })} /></Field>
            <Button
              variant="outline" size="sm"
              disabled={!gen.from || !gen.to}
              onClick={() => {
                const keep = new Map(job.rows.map((r) => [r.date, r]));
                update({ rows: weekdaysBetween(gen.from, gen.to).map((d) => ({ date: d, menu: keep.get(d)?.menu ?? "", ...(keep.get(d)?.photo ? { photo: keep.get(d)?.photo as string } : {}) })) });
              }}
            ><Wand2 className="size-4" /> สร้างแถว (ข้ามเสาร์-อาทิตย์)</Button>
            <Button variant="outline" size="sm" onClick={() => update({ rows: [...job.rows, { date: job.rows.at(-1)?.date ?? job.docDate, menu: "" }] })}><Plus className="size-4" /> เพิ่มวัน</Button>
          </div>
          <p className="text-xs text-muted-foreground">สร้างแถวแล้วลบวันหยุดนักขัตฤกษ์ออกเอง · พิมพ์เมนู 1 รายการต่อ 1 บรรทัด ระบบจะใส่เลขข้อให้</p>
          {job.rows.map((r, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[11rem_1fr_9rem_auto]">
              <Input type="date" value={r.date} onChange={(e) => setRow(i, { date: e.target.value })} />
              <Textarea rows={3} placeholder={"ข้าวสวย\nแกงจืดหมูสับ\nผลไม้"} value={r.menu} onChange={(e) => setRow(i, { menu: e.target.value })} />
              <LunchPhotoCell row={r} onChange={(photo) => setRow(i, { photo })} />
              <Button variant="ghost" size="icon" aria-label="ลบวัน" onClick={() => { if (r.photo) void removeLunchPhoto(r.photo); update({ rows: job.rows.filter((_, k) => k !== i) }); }}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <div className={`rounded-lg border p-3 text-sm ${matches ? "" : "border-red-300 bg-red-50 text-red-700"}`}>
            {job.rows.length} วัน × {job.students} คน × {job.rate} บาท = <b>{formatMoney(total)}</b> บาท ({formatMoney(lunchDayAmount(data))} บาท/วัน)
            {" "}· หัก ณ ที่จ่าย {job.whtRate}% = {formatMoney(tax)} · จ่ายจริง <b>{formatMoney(net)}</b>
            {matches ? <span className="ml-2 text-emerald-600">✓ ตรงกับยอดทะเบียน</span> : <p className="mt-1 font-medium">ไม่ตรงกับยอดทะเบียน {formatMoney(entry.amount)} บาท — ตรวจจำนวนวัน/นักเรียน/อัตรา</p>}
          </div>
        </CardContent>
      </Card>

      <div className="doc-skip sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button size="lg" onClick={() => confirmPrint(() => printNow(null))}>
          <Printer className="size-5" /> พิมพ์ออกเครื่องพิมพ์ ({lunchTitles.length} ใบ)
        </Button>
        <select className="h-10 rounded-md border bg-background px-2 text-sm" value="" onChange={(e) => { if (e.target.value === "") return; const i = Number(e.target.value); confirmPrint(() => printNow(i)); e.target.value = ""; }}>
          <option value="">พิมพ์ทีละใบ...</option>
          {lunchTitles.map((t, i) => <option key={i} value={i}>{i + 1}. {t}</option>)}
        </select>
        <span className="text-sm text-muted-foreground">{blocked ? `⚠ ${blocked}` : "พร้อมพิมพ์ — เลือกเครื่องพิมพ์ในหน้าต่างที่ขึ้นมา (กระดาษ A4, ขอบกระดาษ: ค่าเริ่มต้น, ปิดส่วนหัว/ท้ายกระดาษ)"}</span>
      </div>

      <div ref={boxRef} className="doc-zoom overflow-x-hidden rounded-xl bg-muted/50 p-3">
        <div ref={fitRef} className="doc-print-area doc-sheet">
          {lunchTitles.map((_, i) => (
            <div key={i} data-doc={i} style={{ zoom: scale }}>
              <div className="doc-skip mb-1 flex items-center justify-between gap-2 px-1">
                <span className="text-xs text-muted-foreground">{i + 1}. {lunchTitles[i]}</span>
                <Button variant="outline" size="sm" onClick={() => confirmPrint(() => printNow(i))}><Printer className="size-4" /> พิมพ์ใบนี้</Button>
              </div>
              {renderLunchDocument(i, data)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function UtilityEditor({
  entry, job, history, update, hasLocal, applyRemote, settings, onBack,
}: {
  entry: LedgerEntry;
  job: UtilJob;
  history: LedgerEntry[];
  update: (patch: Partial<UtilJob>) => void;
  hasLocal: boolean;
  applyRemote: (data: UtilJob) => void;
  settings: Settings;
  onBack: () => void;
}) {
  const fitRef = useDocFit<HTMLDivElement>();
  const printNow = (idx: number | null) => { if (fitRef.current) printDocs(fitRef.current, idx); };
  const zoom: ZoomMode = "fit";
  const [boxRef, boxW] = useBoxWidth<HTMLDivElement>();
  const scale = (mm: number) => (zoom === "fit" ? (boxW ? Math.max(0.3, Math.min(1.5, (boxW - 32) / (mm * PX_PER_MM))) : 1) : zoom);
  const total = job.rows.reduce((s, r) => s + r.water + r.electric + r.internet + r.misc, 0);
  const diff = Math.round((total - entry.amount) * 100) / 100;
  const historyTotal = Math.round(history.reduce((t, x) => t + x.amount, 0) * 100) / 100;
  const blocked = !job.payerName.trim() ? "กรอกชื่อผู้สำรองจ่ายก่อนพิมพ์" : diff !== 0 ? "ยอดรวมต้องเท่ากับยอดในทะเบียนคู่จ่าย" : job.rows.some((r) => !r.month.trim()) ? "กรอกชื่อเดือนให้ครบทุกแถวก่อนพิมพ์" : "";
  const setRow = (i: number, patch: Partial<UtilRow>) =>
    update({ rows: job.rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) });
  const num = (v: string) => Number(v) || 0;
  const isKnownBank = SCHOOL_ACCOUNTS.some((a) => a.text === job.bank);
  const isStaffPayer = (FINANCE_STAFF as readonly string[]).includes(job.payerName);

  const [remoteBudget, setRemoteBudget] = useState<{ state: "loading" | "ok" | "error"; info?: UtilityBudget; error?: string }>({ state: "loading" });
  const budgetApplied = useRef(false);
  const fiscalYear = entry.date ? getThaiFiscalYear(new Date(entry.date)) : 0;
  useEffect(() => {
    if (!fiscalYear) return;
    let alive = true;
    budgetApplied.current = false;
    setRemoteBudget({ state: "loading" });
    getUtilityBudget({ data: { fiscalYear } })
      .then((info) => { if (alive) setRemoteBudget({ state: "ok", info }); })
      .catch((e) => { if (alive) setRemoteBudget({ state: "error", error: e instanceof Error ? e.message : String(e) }); });
    return () => { alive = false; };
  }, [fiscalYear, entry.ref]);
  useEffect(() => {
    const amt = remoteBudget.info?.amount;
    if (remoteBudget.state !== "ok" || amt == null || budgetApplied.current) return;
    budgetApplied.current = true;
    // อัปเดตครั้งเดียวพร้อมกัน เพื่อไม่ให้ค่าหนึ่งทับอีกค่า
    const patch: Partial<UtilJob> = {};
    if (amt !== job.budget) patch.budget = amt;
    // เติม "เบิกครั้งก่อน" เฉพาะเมื่อยังเป็น 0 ไม่ทับค่าที่กรอกไว้
    const before = sumActual(remoteBudget.info?.monthly ?? [], fiscalMonthOf(entry.date));
    if (!job.previous && before) patch.previous = before;
    if (Object.keys(patch).length) update(patch);
  }, [remoteBudget]); // eslint-disable-line react-hooks/exhaustive-deps

  // ชื่อโครงการ: ที่พิมพ์เอง → ชื่อโครงการในระบบงบประมาณ → ชื่อรายการในทะเบียนคู่จ่าย
  const autoProject = remoteBudget.info?.source || defaultProjectName(entry.description) || "ค่าสาธารณูปโภค";
  const projectName = job.projectName?.trim() || autoProject;
  // หลักฐานการขอเบิก: เดือนละ 2 ฉบับ (1 เดือน = 2, 2 เดือน = 4) หรือตามที่แก้เอง
  const autoEvidence = evidenceCountFor(job.rows.length);
  const evidenceCount = job.evidenceCount && job.evidenceCount > 0 ? job.evidenceCount : autoEvidence;

  const data: UtilData = {
    ref: entry.ref,
    docDate: job.docDate,
    docNo: job.docNo,
    projectName,
    evidenceCount,
    amount: entry.amount,
    rows: job.rows,
    payerName: job.payerName,
    bank: job.bank,
    budget: job.budget,
    previous: job.previous,
    finance: settings.finance,
    director: settings.director,
    school: settings.school,
  };

  return (
    <div id="editor-top" className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <div className="doc-skip flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับรายการ</Button>
        <Badge variant="outline">{entry.ref}</Badge>
        <Badge>ค่าสาธารณูปโภค</Badge>
        <span className="font-semibold">{entry.description}</span>
        <span className="ml-auto text-lg font-bold tabular-nums">{formatMoney(entry.amount)} บาท</span>
      </div>

      <LunchSyncBar syncKey={`util:${entry.ref}`} job={job} hasLocal={hasLocal} apply={applyRemote} />

      <Card className="doc-skip">
        <CardHeader><CardTitle className="text-base">1) ยอดค่าสาธารณูปโภคแยกตามเดือน</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {entry.date && (
            <BudgetFill
              key={entry.ref}
              fiscalYear={getThaiFiscalYear(new Date(entry.date))}
              amount={entry.amount}
              month={thaiShortMonth(entry.date)}
              empty={job.rows.every((r) => !(r.water || r.electric || r.internet || r.misc))}
              rows={job.rows}
              onFill={(rows) => update({ rows })}
            />
          )}
          <div className="hidden grid-cols-[6rem_1fr_1fr_1fr_1fr_2.5rem] gap-2 text-xs text-muted-foreground md:grid">
            <span>เดือน</span><span>ค่าน้ำประปา</span><span>ค่าไฟฟ้า</span><span>ค่าอินเทอร์เน็ต</span><span>เบ็ดเตล็ด</span><span />
          </div>
          {job.rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[6rem_1fr_1fr_1fr_1fr_2.5rem]">
              <Input placeholder="เดือน" value={r.month} onChange={(e) => setRow(i, { month: e.target.value })} />
              <Input type="number" min={0} placeholder="น้ำประปา" value={r.water || ""} onChange={(e) => setRow(i, { water: num(e.target.value) })} />
              <Input type="number" min={0} placeholder="ไฟฟ้า" value={r.electric || ""} onChange={(e) => setRow(i, { electric: num(e.target.value) })} />
              <Input type="number" min={0} placeholder="อินเทอร์เน็ต" value={r.internet || ""} onChange={(e) => setRow(i, { internet: num(e.target.value) })} />
              <Input type="number" min={0} placeholder="เบ็ดเตล็ด" value={r.misc || ""} onChange={(e) => setRow(i, { misc: num(e.target.value) })} />
              <Button variant="ghost" size="icon" aria-label="ลบแถว" onClick={() => update({ rows: job.rows.filter((_, idx) => idx !== i) })}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => update({ rows: [...job.rows, { month: "", water: 0, electric: 0, internet: 0, misc: 0 }] })}><Plus className="size-4" /> เพิ่มเดือน</Button>
            <p className={`text-sm font-medium ${diff === 0 ? "text-emerald-600" : "text-destructive"}`}>
              รวม {formatMoney(total)} บาท {diff === 0 ? "· ตรงกับทะเบียนคู่จ่าย" : `· ต่างจากทะเบียน ${formatMoney(diff)} บาท`}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="doc-skip">
        <CardHeader><CardTitle className="text-base">2) ผู้สำรองจ่ายและงบประมาณ</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="ผู้สำรองจ่าย (ชื่อ)">
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={isStaffPayer ? job.payerName : CUSTOM_PAYER}
              onChange={(e) => update({ payerName: e.target.value === CUSTOM_PAYER ? " " : e.target.value })}
            >
              {FINANCE_STAFF.map((n) => <option key={n} value={n}>{n}</option>)}
              <option value={CUSTOM_PAYER}>อื่น ๆ (พิมพ์ชื่อเอง)</option>
            </select>
            {!isStaffPayer && (
              <Input className="mt-2" autoFocus placeholder="พิมพ์ชื่อผู้สำรองจ่าย" value={job.payerName.trimStart()} onChange={(e) => update({ payerName: e.target.value || " " })} />
            )}
          </Field>
          <Field label="บัญชีธนาคาร / เลขที่บัญชี">
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={isKnownBank ? job.bank : CUSTOM_PAYER}
              onChange={(e) => update({ bank: e.target.value === CUSTOM_PAYER ? " " : e.target.value })}
            >
              {SCHOOL_ACCOUNTS.map((a) => <option key={a.no} value={a.text}>{a.name} — {a.no}</option>)}
              <option value={CUSTOM_PAYER}>อื่น ๆ (พิมพ์เอง)</option>
            </select>
            {!isKnownBank && (
              <Input className="mt-2" autoFocus placeholder="เช่น ธนาคารกรุงไทย สาขา... เลขที่บัญชี ..." value={job.bank.trimStart()} onChange={(e) => update({ bank: e.target.value || " " })} />
            )}
          </Field>
          <Field label="ได้รับงบประมาณ (บาท)">
            <Input type="number" min={0} value={job.budget} onChange={(e) => update({ budget: num(e.target.value) })} />
            <p className={`mt-1 text-xs ${remoteBudget.info?.amount != null ? "text-emerald-600" : "text-muted-foreground"}`}>
              {remoteBudget.state === "loading" && "กำลังดึงงบจากระบบงบประมาณ..."}
              {remoteBudget.state === "error" && `ดึงงบไม่ได้ (${remoteBudget.error}) ใช้ค่าที่กรอกเอง`}
              {remoteBudget.state === "ok" && remoteBudget.info?.amount != null && `ดึงจากระบบงบประมาณ: ${remoteBudget.info.source} · ${formatMoney(remoteBudget.info.amount)} บาท`}
              {remoteBudget.state === "ok" && remoteBudget.info?.amount == null && `ระบบงบประมาณยังไม่ส่งยอดงบโครงการมา (ข้อมูลที่ได้มีเฉพาะ: ${remoteBudget.info?.keys.join(", ") || "-"}) ใช้ค่าที่กรอกเอง`}
            </p>
          </Field>
          <div className="rounded-lg border bg-muted/30 p-3 sm:col-span-2">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">เบิกค่าสาธารณูปโภคไปแล้ว (จากทะเบียนคู่จ่าย แยกตามเดือน)</span>
              <Badge variant="outline">ครั้งนี้ {entry.ref} · {formatThaiDate(entry.date)}</Badge>
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">ไม่พบรายการค่าสาธารณูปโภคก่อนหน้านี้ในปีงบประมาณเดียวกัน (ถ้าบางรายการยังไม่ถูกจัดประเภท ให้ไปเลือกประเภท “ค่าสาธารณูปโภค” ที่หน้ารายการก่อน)</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr><th className="py-1 pr-2">เดือน</th><th className="py-1 pr-2">เลข บค</th><th className="py-1 pr-2">วันที่เบิก</th><th className="py-1 text-right">จำนวนเงิน</th></tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.ref} className="border-t">
                      <td className="py-1 pr-2">{formatThaiDate(`${h.date.slice(0, 7)}-01`).replace(/^1 /, "")}</td>
                      <td className="py-1 pr-2"><Badge variant="outline">{h.ref}</Badge></td>
                      <td className="whitespace-nowrap py-1 pr-2">{formatThaiDate(h.date)}</td>
                      <td className="py-1 text-right tabular-nums">{formatMoney(h.amount)}</td>
                    </tr>
                  ))}
                  <tr className="border-t font-semibold">
                    <td className="py-1" colSpan={3}>รวมเบิกไปแล้ว</td>
                    <td className="py-1 text-right tabular-nums">{formatMoney(historyTotal)}</td>
                  </tr>
                </tbody>
              </table>
            )}
            {history.length > 0 && job.previous !== historyTotal && (
              <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => update({ previous: historyTotal })}>ใช้ยอด {formatMoney(historyTotal)} เป็น “เบิกครั้งก่อน”</Button>
            )}
          </div>
          {remoteBudget.state === "ok" && remoteBudget.info?.amount != null && (() => {
            const { amount: allotted, monthly } = remoteBudget.info;
            const used = sumActual(monthly);
            const left = Math.round((allotted - used) * 100) / 100;
            const before = sumActual(monthly, fiscalMonthOf(entry.date));
            const leftHere = Math.round((job.budget - job.previous - entry.amount) * 100) / 100;
            return (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm sm:col-span-2">
                <p className="font-semibold">ยอดใช้จริงจากระบบงบประมาณ</p>
                <p className="tabular-nums">ตั้งไว้ {formatMoney(allotted)} · ใช้ไป {formatMoney(used)} · คงเหลือ {formatMoney(left)} บาท</p>
                {monthly.length === 0 ? (
                  <p className="text-muted-foreground">ยังไม่มีการบันทึกยอดใช้จริง</p>
                ) : (
                  <ul className="text-muted-foreground">
                    {monthly.map((m) => <li key={m.month}>{fiscalMonthName(m.month)} {formatMoney(m.amount)} บาท</li>)}
                  </ul>
                )}
                {job.previous !== before && (
                  <Button type="button" size="sm" variant="outline" onClick={() => update({ previous: before })}>ใช้ยอดเดือนก่อนหน้า {formatMoney(before)} เป็น “เบิกครั้งก่อน”</Button>
                )}
                {leftHere !== left && (
                  <p className="text-destructive">คงเหลือในเอกสาร ({formatMoney(leftHere)}) ไม่ตรงกับระบบงบประมาณ ({formatMoney(left)}) กรุณาตรวจ “เบิกครั้งก่อน” และยอดที่บันทึกในระบบงบประมาณ</p>
                )}
              </div>
            );
          })()}
          <Field label="เบิกครั้งก่อน (ยอดสะสมที่เบิกไปแล้ว บาท)"><Input type="number" min={0} value={job.previous} onChange={(e) => update({ previous: num(e.target.value) })} /></Field>
          <Field label="วันที่ทำเอกสาร (แก้ได้ · ปกติตามวันที่เบิกในทะเบียนคู่จ่าย)">
            <div className="space-y-1">
              <Input type="date" value={job.docDate} onChange={(e) => { if (e.target.value) update({ docDate: e.target.value, docDateManual: true }); }} />
              {entry.date && job.docDate !== entry.date ? (
                <p className="text-xs text-muted-foreground">
                  วันที่เบิกในทะเบียน: {formatThaiDate(entry.date)} ·{" "}
                  <button type="button" className="underline" onClick={() => update({ docDate: entry.date, docDateManual: false })}>ใช้ตามทะเบียน</button>
                </p>
              ) : null}
              {entry.date && job.docDate > entry.date ? <p className="text-xs text-amber-700">วันที่ทำเอกสารอยู่หลังวันที่เบิก — ปกติต้องทำก่อนหรือวันเดียวกับวันที่เบิก</p> : null}
            </div>
          </Field>
          <Field label="ที่ (เลขหนังสือ) — ดึงจากเลข บค ในทะเบียน"><Input value={job.docNo} placeholder={entry.ref} onChange={(e) => update({ docNo: e.target.value })} /></Field>
          <Field label="งาน/โครงการ (ชื่อโครงการในบันทึกข้อความ)">
            <Input value={job.projectName ?? ""} placeholder={autoProject} onChange={(e) => update({ projectName: e.target.value })} />
            <p className="mt-1 text-xs text-muted-foreground">เว้นว่าง = ใช้ “{autoProject}” (ชื่อโครงการจากระบบงบประมาณ)</p>
          </Field>
          <Field label="จำนวนหลักฐานการขอเบิกที่แนบ (ฉบับ)">
            <div className="flex items-center gap-2">
              <Input type="number" min={1} value={job.evidenceCount ?? ""} placeholder={String(autoEvidence)} onChange={(e) => update({ evidenceCount: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null })} />
              {job.evidenceCount ? <Button type="button" size="sm" variant="outline" onClick={() => update({ evidenceCount: null })}>ใช้อัตโนมัติ</Button> : null}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">อัตโนมัติ: {job.rows.length} เดือน × 2 = {autoEvidence} ฉบับ{job.evidenceCount ? ` · ตอนนี้ใช้ค่าที่แก้เอง ${job.evidenceCount} ฉบับ` : ""}</p>
          </Field>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            คงเหลือหลังเบิกครั้งนี้ = {formatMoney(job.budget - job.previous - entry.amount)} บาท (งบ − เบิกครั้งก่อน − เบิกครั้งนี้)
          </p>
        </CardContent>
      </Card>

      <div className="doc-skip sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button size="lg" onClick={() => { if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) printNow(null); }}>
          <Printer className="size-5" /> พิมพ์ออกเครื่องพิมพ์ ({utilityTitles.length} หน้า)
        </Button>
        <select className="h-10 rounded-md border bg-background px-2 text-sm" value="" onChange={(e) => { if (e.target.value === "") return; if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) printNow(Number(e.target.value)); e.target.value = ""; }}>
          <option value="">พิมพ์ทีละใบ...</option>
          {utilityTitles.map((t, i) => <option key={i} value={i}>{i + 1}. {t}</option>)}
        </select>
        <span className="text-sm text-muted-foreground">{blocked ? `⚠ ${blocked}` : "พร้อมพิมพ์ — เลือกเครื่องพิมพ์ในหน้าต่างที่ขึ้นมา (กระดาษ A4, ขอบกระดาษ: ค่าเริ่มต้น, ปิดส่วนหัว/ท้ายกระดาษ)"}</span>
      </div>


      <div ref={boxRef} className="doc-zoom overflow-x-hidden rounded-xl bg-muted/50 p-3">
        <div ref={fitRef} className="doc-print-area doc-sheet">
          {utilityTitles.map((_, i) => (
            <div key={i} data-doc={i} style={{ zoom: scale(i === 1 ? 297 : 210) }}>
              <div className="doc-skip mb-1 flex items-center justify-between gap-2 px-1">
                <span className="text-xs text-muted-foreground">{i + 1}. {utilityTitles[i]}</span>
                <Button variant="outline" size="sm" onClick={() => { if (!blocked || window.confirm(`${blocked}\n\nต้องการสั่งพิมพ์ต่อหรือไม่?`)) printNow(i); }}><Printer className="size-4" /> พิมพ์ใบนี้</Button>
              </div>
              {renderUtilityDocument(i, data)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
