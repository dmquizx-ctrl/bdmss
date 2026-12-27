/**
 * แปลงข้อมูลคำขอใช้งบประมาณ (จาก export-data ของทะเบียนคู่จ่าย หรือไฟล์ CSV)
 * ให้เป็นรายการที่ระบบพัสดุใช้ — ตรวจชื่อคอลัมน์อัตโนมัติทั้งภาษาไทยและอังกฤษ
 */
export type LedgerEntry = {
  ref: string; // เลข บค เช่น บค16/70
  date: string; // yyyy-mm-dd (ค.ศ.)
  description: string;
  amount: number;
  category: string;
  group: string;
  typeText: string; // ค่าในคอลัมน์ประเภท (ถ้ามี) ใช้ช่วยเดาจัดซื้อ/จัดจ้าง
  account?: string; // เลขที่บัญชีธนาคาร (ถ้าทะเบียนมีคอลัมน์นี้)
  bank?: string; // ชื่อธนาคาร (ถ้ามี)
  /** true = ยังไม่มีเลข บค (สร้างจากคำขอในระบบงบประมาณ) · ref ในกรณีนี้คือเลขคำขอ ดม…/ปี */
  pending?: boolean;
  requestNo?: string;
};

type Row = Record<string, unknown>;

const norm = (s: string) => s.toLowerCase().replace(/[\s_\-./]/g, "");

const candidates = {
  ref: ["vouchernumber", "voucherref", "paymentno", "payno", "paymentref", "payref", "refno", "ref", "bkno", "bkref", "bknumber", "bk", "voucherno", "docno", "requestno", "requestnumber", "number", "no", "code", "เลขที่จ่าย", "เลขที่", "เลขบค", "บค"],
  date: ["voucherdate", "paymentdate", "paiddate", "date", "requestdate", "entrydate", "docdate", "transactiondate", "paydate", "createdat", "วันที่"],
  description: ["description", "purpose", "projectname", "project", "activity", "detail", "details", "title", "item", "name", "note", "รายการ", "รายละเอียด"],
  amount: ["amount", "total", "value", "price", "จำนวนเงิน", "ยอดเงิน"],
  type: ["type", "kind", "direction", "entrytype", "flow", "txtype", "ประเภท"],
  category: ["category", "fund", "budgettype", "หมวด", "หมวดเงิน"],
  group: ["group", "groupname", "department", "workgroup", "งาน", "กลุ่มงาน"],
  account: ["bankaccountno", "bankaccountnumber", "bankaccount", "accountno", "accountnumber", "เลขที่บัญชี", "เลขบัญชี"],
  bank: ["bankname", "ธนาคาร"],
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
    return `${y > 2400 ? y - 543 : y}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  }
  return "";
}

/** ข้อมูลคำขอใช้งบเป็นรายจ่ายโดยธรรมชาติ — ตัดทิ้งเฉพาะแถวที่ระบุชัดว่าเป็นรายรับ */
function isExpense(value: unknown): boolean {
  return !/รับ|income|revenue/i.test(String(value ?? ""));
}

/** แปลงแถวดิบ (จากฐานข้อมูลหรือ CSV) เป็นรายการจ่ายที่ระบบพัสดุใช้ — เอาเฉพาะรายจ่าย */
/** แถวในทะเบียนที่ระบบไม่นำมาแสดง พร้อมเหตุผล (ใช้ไล่ดูว่าทำไมรายการหนึ่งไม่ขึ้น) */
export type LedgerSkip = { ref: string; date: string; description: string; amount: string; typeText: string; reason: string };

export type LedgerAnalysis = {
  entries: LedgerEntry[];
  skipped: LedgerSkip[];
  rawCount: number;
  columns: string[];
  sample: Row | null;
};

export function analyzeLedgerRows(rows: Row[]): LedgerAnalysis {
  const skipped: LedgerSkip[] = [];
  const entries = mapLedgerRows(rows, skipped);
  return { entries, skipped, rawCount: rows.length, columns: rows[0] ? Object.keys(rows[0]) : [], sample: rows[0] ?? null };
}

export function mapLedgerRows(rows: Row[], skippedOut?: LedgerSkip[]): LedgerEntry[] {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]!);
  const k = {
    ref: findKey(keys, candidates.ref),
    date: findKey(keys, candidates.date),
    description: findKey(keys, candidates.description),
    amount: findKey(keys, candidates.amount),
    type: findKey(keys, candidates.type),
    category: findKey(keys, candidates.category),
    group: findKey(keys, candidates.group),
    account: findKey(keys, candidates.account),
    bank: findKey(keys, candidates.bank),
  };
  if (!k.ref || !k.amount) {
    throw new Error(`หาคอลัมน์เลข บค หรือจำนวนเงินไม่เจอ (คอลัมน์ที่มี: ${keys.join(", ")})`);
  }
  const out: LedgerEntry[] = [];
  for (const r of rows) {
    const skip = (reason: string) => skippedOut?.push({
      ref: String(r[k.ref!] ?? "").trim(),
      date: k.date ? toIso(r[k.date]) : "",
      description: k.description ? String(r[k.description] ?? "").trim() : "",
      amount: String(r[k.amount!] ?? ""),
      typeText: k.type ? String(r[k.type] ?? "").trim() : "",
      reason,
    });
    if (k.type && !isExpense(r[k.type])) { skip(`ถูกนับเป็นรายรับ (คอลัมน์ประเภทมีคำว่า “${String(r[k.type] ?? "").trim()}”)`); continue; }
    const ref = String(r[k.ref] ?? "").trim();
    const amount = Number(String(r[k.amount] ?? "0").replace(/,/g, ""));
    if (!ref) { skip("ไม่มีเลข บค"); continue; }
    if (!Number.isFinite(amount) || amount <= 0) { skip("จำนวนเงินเป็น 0 หรือไม่ถูกต้อง"); continue; }
    out.push({
      ref,
      date: k.date ? toIso(r[k.date]) : "",
      description: k.description ? String(r[k.description] ?? "").trim() : "",
      amount,
      category: k.category ? String(r[k.category] ?? "").trim() : "",
      group: k.group ? String(r[k.group] ?? "").trim() : "",
      typeText: k.type ? String(r[k.type] ?? "").trim() : "",
      ...(k.account ? { account: String(r[k.account] ?? "").trim() } : {}),
      ...(k.bank ? { bank: String(r[k.bank] ?? "").trim() } : {}),
    });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

/** อ่านไฟล์ CSV (UTF-8) เป็นตารางแถว × คอลัมน์ (ไม่แปลงเป็นอ็อบเจ็กต์) — ใช้กับไฟล์ที่ไม่มีหัวตารางตายตัว เช่น เมนูอาหารกลางวัน */
export function parseCsvTable(text: string): string[][] {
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
  return rows;
}

/** อ่านไฟล์ CSV (UTF-8) ที่ export จากทะเบียนคู่จ่าย (แถวแรก = หัวตาราง) */
export function parseCsv(text: string): Row[] {
  const rows = parseCsvTable(text);
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ""])));
}
