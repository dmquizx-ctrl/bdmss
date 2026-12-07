export type JobKind = "buy" | "hire" | "utility" | "unknown";

const digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const places = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readGroup(s: string, hasHigher: boolean): string {
  let out = "";
  const len = s.length;
  for (let i = 0; i < len; i++) {
    const d = Number(s[i]);
    const p = len - i - 1;
    if (d === 0) continue;
    if (p === 1) out += (d === 1 ? "" : d === 2 ? "ยี่" : digits[d]) + "สิบ";
    else if (p === 0) out += d === 1 && (len > 1 || hasHigher) ? "เอ็ด" : digits[d];
    else out += digits[d] + places[p];
  }
  return out;
}

function readInt(raw: string): string {
  const s = raw.replace(/^0+/, "");
  if (!s) return "ศูนย์";
  if (s.length <= 6) return readGroup(s, false);
  const top = s.slice(0, -6);
  const low = s.slice(-6);
  const lowText = /^0+$/.test(low) ? "" : readGroup(low, true);
  return `${readInt(top)}ล้าน${lowText}`;
}

/** 2000 -> "สองพันบาทถ้วน" */
export function thaiBahtText(value: number): string {
  const satangTotal = Math.round(Math.abs(value) * 100);
  const baht = Math.floor(satangTotal / 100);
  const satang = satangTotal % 100;
  const bahtText = baht > 0 || satang === 0 ? `${readInt(String(baht))}บาท` : "";
  return satang > 0 ? `${bahtText}${readGroup(String(satang), false)}สตางค์` : `${bahtText}ถ้วน`;
}

const thaiMonths = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

/** Date or ISO "yyyy-mm-dd" -> "27 สิงหาคม 2569" */
export function formatThaiDate(input: Date | string | null | undefined): string {
  if (!input) return "";
  const d = typeof input === "string" ? parseIsoDate(input) : input;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${thaiMonths[d.getMonth()]} ${d.getFullYear() + 543}`;
}

export function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function toIsoDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function formatMoney(n: number): string {
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const hireWords = ["จ้าง", "ค่าแรง", "ซ่อม", "ติดตั้ง", "ก่อสร้าง", "ปรับปรุง", "ทาสี", "ต่อเติม", "รื้อ", "ขนส่ง", "เช่า"];
const buyWords = ["ซื้อ", "วัสดุ", "อุปกรณ์", "ครุภัณฑ์", "หนังสือ", "สื่อ", "เครื่อง", "กระดาษ", "ของที่ระลึก", "ของรางวัล"];

const utilityWords = ["สาธารณูปโภค", "ค่าน้ำ", "ค่าไฟ", "ประปา", "ไฟฟ้า", "อินเทอร์เน็ต", "อินเตอร์เน็ต", "โทรศัพท์"];

const thaiShortMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-01-31" -> "ม.ค." */
export function thaiShortMonth(iso: string): string {
  const d = parseIsoDate(iso);
  return d ? thaiShortMonths[d.getMonth()] : "";
}

/** เดาประเภทจากชื่อรายการ — เจ้าหน้าที่แก้เองได้ */
export function guessJobKind(description: string): JobKind {
  if (utilityWords.some((w) => description.includes(w))) return "utility";
  if (hireWords.some((w) => description.includes(w))) return "hire";
  if (buyWords.some((w) => description.includes(w))) return "buy";
  return "unknown";
}

export function defaultProjectName(description: string): string {
  const cleaned = description.replace(/^จ่ายเงิน/, "").trim();
  return cleaned || description;
}
