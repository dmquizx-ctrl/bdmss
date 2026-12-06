import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * เชื่อมต่อ "ทะเบียนใบสำคัญคู่จ่าย" (Supabase อีกโปรเจกต์) แบบอ่านอย่างเดียว
 * ค่า URL และ anon key เป็นกุญแจสาธารณะ (ไม่ใช่ความลับ) แก้ผ่าน env ได้:
 * VITE_LEDGER_SUPABASE_URL / VITE_LEDGER_SUPABASE_KEY
 *
 * ถ้าชื่อตารางจริงไม่ตรงกับรายการด้านล่าง ให้เพิ่มชื่อตารางที่หัวรายการ LEDGER_TABLES
 */
export const LEDGER_URL =
  (import.meta.env?.VITE_LEDGER_SUPABASE_URL as string | undefined) ??
  "https://pgfkauiwkrgtnzhadcfr.supabase.co";
export const LEDGER_KEY =
  (import.meta.env?.VITE_LEDGER_SUPABASE_KEY as string | undefined) ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBnZmthdWl3a3JndG56aGFkY2ZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUyMjU4NzUsImV4cCI6MjA3MDgwMTg3NX0.3_SSAW6TeMfHYWV7egNZljztkWLUB3-7N04Xhu3-Uh0";

export const LEDGER_TABLES = [
  "payment_vouchers",
  "vouchers",
  "ledger_entries",
  "ledger",
  "transactions",
  "entries",
  "records",
  "journal",
];

export type LedgerEntry = {
  ref: string; // เลข บค เช่น บค16/70
  date: string; // yyyy-mm-dd (ค.ศ.)
  description: string;
  amount: number;
  category: string;
  group: string;
};

export type LedgerResult = { source: string; entries: LedgerEntry[] };

let client: SupabaseClient | null = null;
function getClient(): SupabaseClient {
  client ??= createClient(LEDGER_URL, LEDGER_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

type Row = Record<string, unknown>;

const norm = (s: string) => s.toLowerCase().replace(/[\s_\-./]/g, "");

const candidates = {
  ref: ["refno", "ref", "voucherno", "docno", "bkno", "bk", "number", "no", "code", "เลขที่", "เลขบค", "บค"],
  date: ["date", "entrydate", "docdate", "transactiondate", "paydate", "วันที่"],
  description: ["description", "detail", "details", "title", "item", "name", "note", "รายการ", "รายละเอียด"],
  amount: ["amount", "total", "value", "price", "จำนวนเงิน", "ยอดเงิน"],
  type: ["type", "kind", "direction", "entrytype", "flow", "txtype", "ประเภท"],
  category: ["category", "fund", "budgettype", "หมวด", "หมวดเงิน"],
  group: ["group", "groupname", "department", "workgroup", "งาน", "กลุ่มงาน"],
} as const;

function findKey(keys: string[], names: readonly string[]): string | undefined {
  const normalized = keys.map((k) => [k, norm(k)] as const);
  for (const n of names) {
    const hit = normalized.find(([, nk]) => nk === n);
    if (hit) return hit[0];
  }
  for (const n of names) {
    if (n.length < 4) continue;
    const hit = normalized.find(([, nk]) => nk.includes(n));
    if (hit) return hit[0];
  }
  return undefined;
}

function toIso(value: unknown): string {
  const s = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    return `${y > 2400 ? y - 543 : y}-${iso[2]}-${iso[3]}`;
  }
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (dmy) {
    const y = Number(dmy[3]);
    return `${y > 2400 ? y - 543 : y}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return "";
}

function isExpense(value: unknown): boolean {
  const s = String(value ?? "").toLowerCase();
  if (!s) return true;
  if (/รับ|income|revenue|credit/.test(s)) return false;
  return /จ่าย|expense|out|debit|payment/.test(s);
}

/** แปลงแถวดิบ (จากฐานข้อมูลหรือ CSV) เป็นรายการจ่ายที่ระบบพัสดุใช้ — เอาเฉพาะรายจ่าย */
export function mapLedgerRows(rows: Row[]): LedgerEntry[] {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]);
  const k = {
    ref: findKey(keys, candidates.ref),
    date: findKey(keys, candidates.date),
    description: findKey(keys, candidates.description),
    amount: findKey(keys, candidates.amount),
    type: findKey(keys, candidates.type),
    category: findKey(keys, candidates.category),
    group: findKey(keys, candidates.group),
  };
  if (!k.ref || !k.amount) {
    throw new Error(`หาคอลัมน์เลข บค หรือจำนวนเงินไม่เจอ (คอลัมน์ที่มี: ${keys.join(", ")})`);
  }
  const out: LedgerEntry[] = [];
  for (const r of rows) {
    if (k.type && !isExpense(r[k.type])) continue;
    const ref = String(r[k.ref] ?? "").trim();
    const amount = Number(String(r[k.amount] ?? "0").replace(/,/g, ""));
    if (!ref || !Number.isFinite(amount) || amount <= 0) continue;
    out.push({
      ref,
      date: k.date ? toIso(r[k.date]) : "",
      description: k.description ? String(r[k.description] ?? "").trim() : "",
      amount,
      category: k.category ? String(r[k.category] ?? "").trim() : "",
      group: k.group ? String(r[k.group] ?? "").trim() : "",
    });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export async function fetchLedgerExpenses(): Promise<LedgerResult> {
  const errors: string[] = [];
  for (const table of LEDGER_TABLES) {
    const { data, error } = await getClient().from(table).select("*").limit(5000);
    if (error) {
      errors.push(`${table}: ${error.message}`);
      continue;
    }
    if (!data || data.length === 0) {
      errors.push(`${table}: ไม่มีข้อมูลที่อ่านได้ (อาจถูกจำกัดสิทธิ์ RLS)`);
      continue;
    }
    return { source: table, entries: mapLedgerRows(data as Row[]) };
  }
  throw new Error(errors.join("\n"));
}

/** อ่านไฟล์ CSV (UTF-8) ที่ export จากทะเบียนคู่จ่าย */
export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      cur.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      cur.push(field);
      field = "";
      if (cur.some((x) => x.trim())) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim())) rows.push(cur);
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ""])));
}
