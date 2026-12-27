/**
 * นำเข้ารายการอาหารกลางวันรายวันจากตาราง (.xlsx / .csv)
 * ตารางต้นแบบ: วันที่ | วัน | เมนู 1 | เมนู 2 | เมนู 3 | เมนู 4 | หยุด
 * - หาแถวหัวตารางเอง (แถวที่มีคำว่า "วันที่" หรือ "วัน/เดือน/ปี") ถ้าไม่พบ ใช้คอลัมน์แรกเป็นวันที่ ที่เหลือเป็นเมนู
 * - คอลัมน์เมนู = หัวตารางขึ้นต้น "เมนู" หรือมีคำว่า ของหวาน/ผลไม้/อาหาร (คอลัมน์ "วัน" ที่เป็นชื่อวันถูกข้าม)
 * - วันหยุด = มีคำว่า "หยุด" ในแถว หรือช่องคอลัมน์ "หยุด" ไม่ว่าง
 */

export type LunchImportRow = { date: string; menu: string };
export type LunchImportResult = {
  rows: LunchImportRow[];
  /** วันที่ (ISO) ที่ถูกข้ามเพราะเป็นวันหยุด */
  holidays: string[];
  warnings: string[];
};

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

const pad = (n: number) => String(n).padStart(2, "0");
const arabic = (s: string) => s.replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));

/** ปีในไฟล์ -> ค.ศ.: 69 / 2569 = พ.ศ., 2026 = ค.ศ. */
function toCe(y: number): number {
  if (y < 100) return y + 2500 - 543;
  if (y > 2400) return y - 543;
  return y;
}

function validIso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** อ่านวันที่จากเซลล์ (Date จาก Excel / เลขลำดับ Excel / ข้อความไทย-สากล) -> "YYYY-MM-DD" (ค.ศ.) หรือ null */
export function parseDateCell(v: unknown): string | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    // read-excel-file ให้ Date ที่เที่ยงคืน UTC ของวันนั้น
    return validIso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === "number") {
    if (v < 20000 || v > 80000) return null;
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return validIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  if (typeof v !== "string") return null;
  const t = arabic(v).replace(/\s+/g, " ").trim().replace(/^(วัน)?(จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์|อาทิตย์)\s*(ที่)?\s*/, "");
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(t);
  if (m) return validIso(toCe(Number(m[3])), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})\s*(?:เดือน)?\s*([^\d\s]+)\s*(?:พ\.ศ\.|ค\.ศ\.)?\s*(\d{2,4})$/.exec(t);
  if (m) {
    const name = m[2]!.replace(/\s/g, "");
    let mi = MONTHS.findIndex((x) => x === name);
    if (mi < 0) mi = MONTHS_SHORT.findIndex((x) => x.replace(/\./g, "") === name.replace(/\./g, ""));
    if (mi >= 0) return validIso(toCe(Number(m[3])), mi + 1, Number(m[1]));
  }
  return null;
}

const text = (v: unknown): string => {
  if (v == null) return "";
  if (v instanceof Date) return "";
  return String(v).replace(/\s+/g, " ").trim();
};

export function parseLunchTable(table: unknown[][]): LunchImportResult {
  const warnings: string[] = [];
  const holidays: string[] = [];
  const isDateHeader = (c: unknown) => /วันที่|วัน\s*\/\s*เดือน|date/i.test(text(c));
  let headerIdx = table.findIndex((r, i) => i < 15 && r.some(isDateHeader));
  let dateCol = 0;
  let menuCols: number[] = [];
  let holidayCol = -1;
  const width = Math.max(0, ...table.map((r) => r.length));
  if (headerIdx >= 0) {
    const h = table[headerIdx] ?? [];
    dateCol = h.findIndex(isDateHeader);
    for (let c = 0; c < width; c++) {
      const name = text(h[c]);
      if (c === dateCol) continue;
      if (/หยุด/.test(name)) holidayCol = c;
      else if (/^เมนู|ของหวาน|ผลไม้|อาหาร/.test(name)) menuCols.push(c);
    }
  } else {
    headerIdx = -1;
    menuCols = Array.from({ length: Math.max(0, width - 1) }, (_, i) => i + 1);
    warnings.push("ไม่พบแถวหัวตาราง ใช้คอลัมน์แรกเป็นวันที่ และคอลัมน์ที่เหลือเป็นเมนู");
  }
  if (!menuCols.length) warnings.push('ไม่พบคอลัมน์เมนู (หัวตารางควรเป็น "เมนู 1", "เมนู 2" …)');

  const byDate = new Map<string, string>();
  let ignored = 0;
  let empty = 0;
  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    if (!r || r.every((c) => text(c) === "" && !(c instanceof Date))) continue;
    const date = parseDateCell(r[dateCol]);
    if (!date) { ignored++; continue; }
    const holiday = (holidayCol >= 0 && text(r[holidayCol]) !== "") || r.some((c) => /หยุด/.test(text(c)) && c !== r[holidayCol]);
    if (holiday) { holidays.push(date); continue; }
    const lines = menuCols.map((c) => text(r[c])).filter(Boolean);
    if (!lines.length) { empty++; continue; }
    if (byDate.has(date)) { warnings.push(`วันที่ ${date} ซ้ำ — ใช้แถวแรก`); continue; }
    byDate.set(date, lines.join("\n"));
  }
  if (empty) warnings.push(`ยังไม่ได้กรอกเมนู ${empty} วัน — ข้ามไป`);
  if (ignored) warnings.push(`ข้าม ${ignored} แถวที่อ่านวันที่ไม่ได้`);
  const rows = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, menu]) => ({ date, menu }));
  holidays.sort();
  return { rows, holidays, warnings };
}

const STARCH = /ข้าว|ขนมจีน|ก๋วยเตี๋ยว|ก๋วยจั๊บ|เส้น|ผัดไทย|สปาเกตตี|มักกะโรนี|บะหมี่|วุ้นเส้น/;
/** ถ้าเมนูวันนั้นไม่มีข้าว/เส้นเลย เติม "ข้าวสวยขาว" เป็นรายการแรก (แบบเดียวกับใบตรวจรับเดิม) */
export function addRice(menu: string): string {
  return STARCH.test(menu) ? menu : `ข้าวสวยขาว\n${menu}`;
}
