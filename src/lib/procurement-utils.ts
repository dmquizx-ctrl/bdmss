export type JobKind = "buy" | "hire" | "travel" | "utility" | "memo" | "lunch" | "unknown";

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
    else out += (digits[d] ?? "") + (places[p] ?? "");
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

/** รายการที่ทำเป็น "บันทึกข้อความ" ล้วน ๆ เช่น ส่งคืนดอกเบี้ย/เงินคืนคลัง/เงินคืน อบต. */
const memoWords = ["ดอกเบี้ย", "คืนคลัง", "คืน อบต", "คืนอบต", "คืนเงิน อบต", "คืนองค์การบริหาร"];

/** ไปราชการ/เดินทาง — เจ้าหน้าที่แก้เองได้ */
const travelWords = ["ไปราชการ", "เดินทางไปราชการ", "ค่าพาหนะ", "ค่าเบี้ยเลี้ยง", "เบี้ยเลี้ยง", "ที่พัก"];

/** จ้างเหมาทำอาหารกลางวัน (ชุดเอกสารเบิกจ่ายเงินอุดหนุนอาหารกลางวัน) — รายการ "ดอกเบี้ย..อาหารกลางวัน" ยังเป็นบันทึกข้อความเพราะตรวจ memoWords ก่อน */
const lunchWords = ["อาหารกลางวัน"];

const utilityWords = ["สาธารณูปโภค", "ค่าน้ำ", "ค่าไฟ", "ประปา", "ไฟฟ้า", "อินเทอร์เน็ต", "อินเตอร์เน็ต", "โทรศัพท์"];

const thaiShortMonths = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-01-31" -> "ม.ค." */
export function thaiShortMonth(iso: string): string {
  const d = parseIsoDate(iso);
  return d ? (thaiShortMonths[d.getMonth()] ?? "") : "";
}

/** เดาประเภทจากชื่อรายการ — เจ้าหน้าที่แก้เองได้ */
export function guessJobKind(description: string): JobKind {
  if (memoWords.some((w) => description.includes(w))) return "memo";
  if (lunchWords.some((w) => description.includes(w))) return "lunch";
  if (utilityWords.some((w) => description.includes(w))) return "utility";
  if (travelWords.some((w) => description.includes(w))) return "travel";
  if (hireWords.some((w) => description.includes(w))) return "hire";
  if (buyWords.some((w) => description.includes(w))) return "buy";
  return "unknown";
}

export function defaultProjectName(description: string): string {
  const cleaned = description.replace(/^จ่ายเงิน/, "").trim();
  return cleaned || description;
}

/** ตัดคำนำหน้าที่ซ้ำกับถ้อยคำในแบบฟอร์ม เพื่อไม่ให้เกิด "เพื่อเพื่อ..." / "โครงการโครงการ..." */
export function stripLead(s: string, lead: string): string {
  return s.trim().replace(new RegExp(`^${lead}\\s*`), "");
}

/** "ทัศนศึกษา" -> "โครงการทัศนศึกษา" · ถ้าขึ้นต้นด้วย "โครงการ" หรือ "กิจกรรม" อยู่แล้วคงไว้ตามเดิม */
export function projectLabel(project: string): string {
  const p = project.trim();
  if (!p) return "โครงการ";
  return /^(โครงการ|กิจกรรม)/.test(p) ? p : `โครงการ${p}`;
}

/** "ต.ค." -> "ตุลาคม" (ชื่อเต็มหรือข้อความอื่นคืนค่าเดิม) */
export function expandThaiMonth(name: string): string {
  const t = name.trim();
  const i = thaiShortMonths.findIndex((m) => m === t || m.replace(/\./g, "") === t);
  return (i >= 0 ? thaiMonths[i] : undefined) ?? t;
}

/**
 * รวมชื่อเดือนเป็นประโยคอ่านง่าย เช่น ["ต.ค.","พ.ย."] -> "ตุลาคมและพฤศจิกายน พ.ศ. 2569"
 * ปีคิดจากวันที่ทำเอกสาร (เดือนที่อยู่หลังเดือนของเอกสารถือเป็นปีก่อนหน้า) · ถ้าข้ามปีหรืออ่านเดือนไม่ออกจะไม่ใส่ปี
 */
export function thaiMonthsText(months: string[], docIso = ""): string {
  const full = months.map(expandThaiMonth).filter(Boolean);
  if (full.length === 0) return "";
  const last = full[full.length - 1] ?? "";
  const list = full.length === 1 ? last : `${full.slice(0, -1).join(" ")}${full.length === 2 ? "" : " "}และ${last}`;
  const doc = parseIsoDate(docIso);
  const idx = full.map((m) => thaiMonths.indexOf(m));
  if (!doc || idx.some((i) => i < 0)) return list;
  const years = new Set(idx.map((i) => doc.getFullYear() + (i > doc.getMonth() ? -1 : 0)));
  const [year] = [...years];
  return years.size === 1 && year !== undefined ? `${list} พ.ศ. ${year + 543}` : list;
}

/** จำนวนฉบับหลักฐานการขอเบิกค่าสาธารณูปโภค: เดือนละ 2 ฉบับ (1 เดือน = 2, 2 เดือน = 4) */
export const EVIDENCE_PER_MONTH = 2;
export function evidenceCountFor(monthRows: number): number {
  return Math.max(1, monthRows) * EVIDENCE_PER_MONTH;
}

/** เลขอารบิก -> เลขไทย "2569" -> "๒๕๖๙" */
export function toThaiDigits(s: string): string {
  return s.replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x0e50 - 0x30));
}

/** แปลงเลขอารบิกเป็นเลขไทยเฉพาะ "ข้อความ" ในสตริง HTML — ไม่แตะแท็ก/แอตทริบิวต์ (เช่น style="width:20mm") , <style>, <script> และเอนทิตี (&#160;) */
export function thaiDigitsInHtml(html: string): string {
  return html
    .split(/(<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>|&#?\w+;)/i)
    .map((part, i) => (i % 2 === 1 ? part : toThaiDigits(part)))
    .join("");
}

/** ข้อความตั้งต้นของบันทึกข้อความขอส่งคืนเงินดอกเบี้ยเงินอุดหนุนอาหารกลางวันให้ อบต. (แก้ไขได้ในหน้าจอ) */
export function interestReturnMemoDefaults(amount: number, schoolName: string) {
  const money = `${formatMoney(amount)} บาท (${thaiBahtText(amount)})`;
  return {
    subject: "ขอส่งคืนเงินดอกเบี้ยเงินอุดหนุนค่าอาหารกลางวัน",
    to: "นายกองค์การบริหารส่วนตำบลบ้านปวง",
    enclosure: `เงินดอกเบี้ยเงินอุดหนุนค่าอาหารกลางวัน จำนวน ${money}`,
    paragraphs: [
      `ตามที่${schoolName}ได้รับเงินอุดหนุนสำหรับสนับสนุนโครงการอาหารกลางวันจากองค์การบริหารส่วนตำบลบ้านปวงนั้น ${schoolName}มีเงินดอกเบี้ยเกิดขึ้นจากเงินอุดหนุนดังกล่าว จำนวน ${money}`,
      `ในการนี้ ${schoolName}ขอส่งคืนเงินดอกเบี้ยดังกล่าวให้แก่องค์การบริหารส่วนตำบลบ้านปวง เป็นจำนวนเงิน ${money} เพื่อดำเนินการในส่วนที่เกี่ยวข้องต่อไป`,
      "จึงเรียนมาเพื่อโปรดทราบและดำเนินการต่อไป",
    ],
  };
}
