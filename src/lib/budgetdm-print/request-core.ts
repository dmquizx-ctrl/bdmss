/** คัดลอกส่วนที่ไม่ผูกกับฐานข้อมูลจาก budgetdm (src/lib/budget-request.ts) เพื่อใช้สร้างเอกสารพิมพ์ */

export const REQUEST_TYPES = ["จัดซื้อ", "จัดจ้าง", "ไปราชการ"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

/** ตัวเลือก "ประเภทเงิน" ในคำขอใช้งบประมาณ */
export const FUND_TYPES = [
  "หลักประกันสัญญา",
  "ค่าหนังสือ",
  "ค่าอุปกรณ์การเรียน",
  "ค่าเครื่องแบบ",
  "กิจกรรมพัฒนาผู้เรียน",
  "เงินอุดหนุน",
  "อาหารกลางวัน",
  "เงินอุดหนุนเด็กยากจน",
  "เงินอุดหนุนเด็กยากจนพิเศษ",
  "เงินรายได้สถานศึกษา",
  "คุมใบเสร็จรับเงิน",
  "เงินระดมทรัพย์",
  "เงินรายได้แผ่นดิน",
] as const;

export const ITEM_TYPES = ["จัดซื้อ", "จัดจ้าง"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
/** ประเภทของคำขอที่มีทั้งจัดซื้อและจัดจ้างในฉบับเดียว */
export const MIXED_TYPE = "จัดซื้อ/จัดจ้าง";

/** type = ประเภทของรายการนั้น (จัดซื้อ/จัดจ้าง) — รายการเก่าที่ไม่มี type ใช้ค่า fallback */
/** รายการย่อยใต้รายการหลัก (แสดงนำหน้าด้วย "-") — ยอดรวมของรายการย่อยต้องเท่ากับยอดของรายการหลัก */
export type RequestSubItem = { name: string; qty: string; unit_price: string };
export type RequestItem = { name: string; code: string; qty: string; unit_price: string; type?: string; subs?: RequestSubItem[] };
export type RequestTraveler = {
  name: string;
  position: string;
  days: string;
  allowance: string; // เบี้ยเลี้ยง
  lodging: string;
  transport: string;
  other: string;
  note: string;
  /** ข้อมูลการเดินทางของทั้งคณะ — เก็บไว้ที่ผู้เดินทางคนแรกเท่านั้น (ไม่ต้องเพิ่มคอลัมน์ในฐานข้อมูล) ใช้อ่าน/เขียนผ่าน getTrip/setTrip */
  trip?: RequestTrip;
};

/** ข้อมูลประกอบฟอร์มเบิกค่าใช้จ่ายเดินทางไปราชการ (แบบ 8708 / บก 111) */
export type RequestTrip = {
  claim_date: string; // วันที่ทำใบเบิก (YYYY-MM-DD) ว่าง = ใช้วันที่บันทึกข้อความ
  order_no: string; // คำสั่ง/บันทึก ที่
  order_date: string; // ลงวันที่ (YYYY-MM-DD)
  purpose: string; // เดินทางไปปฏิบัติราชการเพื่อ (ว่าง = ใช้ชื่อกิจกรรม/วัตถุประสงค์)
  venue: string; // สถานที่ (ณ ...) — วันที่ "ในวัน... ที่ ..." ระบบเติมให้จากวันที่ออกเดินทาง
  inviter: string; // หน่วยงานที่เชิญ/แจ้ง (บันทึกข้อความไปราชการ)
  car_plate: string; // ป้ายทะเบียนรถส่วนตัว
  memo_reason: string; // เหตุผล/ข้อความย่อหน้าที่ 2 ของบันทึก (ว่าง = ใช้ข้อความมาตรฐานของโรงเรียน)
  depart_from: string; // บ้านพัก | สำนักงาน
  start_date: string;
  start_time: string; // HH:MM
  return_to: string; // บ้านพัก | สำนักงาน
  end_date: string;
  end_time: string;
  remark: string; // หมายเหตุ
  allowance_class: string; // ประเภทเบี้ยเลี้ยง (ก./ข.)
  lodging_class: string; // ประเภทที่พัก
  transport_desc: string; // รายละเอียดค่าพาหนะ
  other_desc: string; // รายละเอียดค่าใช้จ่ายอื่น
  receipt_count: string; // จำนวนหลักฐานการจ่าย (ฉบับ)
  loan_no: string; // สัญญาเงินยืมเลขที่
  loan_date: string; // วันที่ (YYYY-MM-DD)
  pay_date: string; // วันที่รับเงิน (YYYY-MM-DD)
  cert_date: string; // วัน เดือน ปี ในใบรับรองแทนใบเสร็จ (YYYY-MM-DD)
  cert_detail: string; // รายละเอียดรายจ่ายใน บก 111 (ว่าง = สร้างให้อัตโนมัติ)
  /** รอบการเดินทางเพิ่มเติม (รอบที่ 2 เป็นต้นไป) — รอบที่ 1 คือฟิลด์ depart_from..end_time ด้านบน (ข้อมูลเก่าที่ไม่มีฟิลด์นี้ใช้ได้ตามเดิม) */
  extra_legs?: TripLeg[];
};

/** หนึ่งรอบการเดินทาง: ออกจาก... แล้วกลับถึง... (เช่น วันที่ 1 ไป-กลับบ้าน, วันที่ 2 ไป-กลับบ้านอีกครั้ง) */
export type TripLeg = {
  depart_from: string; // บ้านพัก | สำนักงาน
  start_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  return_to: string; // บ้านพัก | สำนักงาน
  end_date: string;
  end_time: string;
};

export const emptyLeg = (): TripLeg => ({
  depart_from: "บ้านพัก", start_date: "", start_time: "",
  return_to: "บ้านพัก", end_date: "", end_time: "",
});

export const emptyTrip = (): RequestTrip => ({
  claim_date: "", order_no: "", order_date: "", purpose: "", venue: "",
  inviter: "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาลำพูน เขต 2", car_plate: "", memo_reason: "",
  depart_from: "บ้านพัก", start_date: "", start_time: "",
  return_to: "บ้านพัก", end_date: "", end_time: "",
  remark: "", allowance_class: "ก.", lodging_class: "ก.", transport_desc: "", other_desc: "",
  receipt_count: "1", loan_no: "", loan_date: "", pay_date: "", cert_date: "", cert_detail: "",
  extra_legs: [],
});

export const getTrip = (list: RequestTraveler[] | null | undefined): RequestTrip => ({
  ...emptyTrip(),
  ...(list?.[0]?.trip ?? {}),
});

/** เขียนข้อมูลการเดินทางลงผู้เดินทางคนแรก (ถ้าไม่มีผู้เดินทางจะไม่ทำอะไร) */
export const setTrip = (list: RequestTraveler[], trip: RequestTrip | undefined): RequestTraveler[] =>
  list.map((t, i) => {
    const { trip: _old, ...rest } = t;
    return i === 0 && trip ? { ...rest, trip } : rest;
  });

/** ทุกรอบการเดินทาง: รอบที่ 1 (ฟิลด์หลัก) + รอบเพิ่มเติม */
export const tripLegs = (trip: RequestTrip): TripLeg[] => [
  {
    depart_from: trip.depart_from, start_date: trip.start_date, start_time: trip.start_time,
    return_to: trip.return_to, end_date: trip.end_date, end_time: trip.end_time,
  },
  ...(trip.extra_legs ?? []),
];

/** รอบที่ผู้ใช้เริ่มกรอกวัน/เวลาแล้ว (รอบเพิ่มเติมที่ยังว่างทั้งหมดจะไม่นับ/ไม่พิมพ์) */
export const legTouched = (l: TripLeg) => !!(l.start_date || l.start_time || l.end_date || l.end_time);

/** รอบที่ใช้จริง: รอบที่ 1 เสมอ + รอบเพิ่มเติมที่กรอกแล้ว */
export const activeLegs = (trip: RequestTrip): TripLeg[] => tripLegs(trip).filter((l, i) => i === 0 || legTouched(l));

/** วันออกเดินทางครั้งแรก ถึง วันกลับถึงครั้งสุดท้าย (ใช้เขียน "ตั้งแต่วัน... ถึงวัน...") */
export function tripSpan(trip: RequestTrip): { start_date: string; end_date: string } {
  const legs = activeLegs(trip);
  const last = legs[legs.length - 1]!;
  return { start_date: legs[0]!.start_date, end_date: last.end_date || last.start_date };
}

/** นาทีของหนึ่งรอบ · null = ข้อมูลไม่ครบหรือกลับก่อนออก */
export function legMinutes(leg: TripLeg): number | null {
  const mk = (d: string, t: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d{1,2}:\d{2}$/.test(t) ? new Date(`${d}T${t.padStart(5, "0")}:00`) : null);
  const a = mk(leg.start_date, leg.start_time);
  const b = mk(leg.end_date, leg.end_time);
  if (!a || !b) return null;
  const mins = Math.round((b.getTime() - a.getTime()) / 60000);
  return mins >= 0 ? mins : null;
}

/** "8 ชม." / "8 ชม. 30 นาที" สำหรับแสดงเวลาของแต่ละรอบ */
export const fmtMinutes = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
};

/** รวมเวลาไปราชการ = ผลรวมเวลาของทุกรอบ (รอบที่ 1 + รอบเพิ่มเติม) · null = มีรอบที่ข้อมูลไม่ครบหรือกลับก่อนออก */
export function tripDuration(trip: RequestTrip): { days: number; hours: number } | null {
  let total = 0;
  for (const leg of activeLegs(trip)) {
    const m = legMinutes(leg);
    if (m === null) return null;
    total += m;
  }
  const h = Math.floor(total / 60);
  return { days: Math.floor(h / 24), hours: h % 24 };
}

export type BudgetRequest = {
  id: number;
  project_id: number;
  doc_no: string | null;
  doc_date: string; // YYYY-MM-DD (ค.ศ.)
  group_name: string | null;
  request_type: RequestType | string;
  purpose: string | null;
  amount: number;
  project_name: string | null;
  activity_name: string | null;
  allocated_amount: number;
  used_amount: number;
  fund_type: string | null;
  responsible_name: string | null;
  items: RequestItem[];
  travelers: RequestTraveler[];
  status: "draft" | "submitted" | "approved" | "rejected" | string;
  submitted_at: string | null;
  submitted_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: string;
};

export type RequestDraft = Omit<
  BudgetRequest,
  "id" | "project_id" | "status" | "submitted_at" | "submitted_by" | "created_at" | "cancelled_at" | "cancelled_by" | "cancel_reason"
>;

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  draft: "ฉบับร่าง",
  submitted: "ส่งขออนุมัติแล้ว",
  approved: "อนุมัติแล้ว",
  rejected: "ไม่อนุมัติ",
  cancelled: "ยกเลิกแล้ว",
};

export const num = (v: string | number | null | undefined) => {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const itemTotal = (i: RequestItem) => num(i.qty) * num(i.unit_price);
export const subTotal = (s: RequestSubItem) => num(s.qty) * num(s.unit_price);
export const isBlankSub = (s: RequestSubItem) => !s.name.trim() && !num(s.unit_price);
/** ตัด "-" นำหน้าที่ผู้ใช้พิมพ์เอง เพื่อไม่ให้ซ้ำกับ "-" ที่ระบบเติมให้ตอนแสดง/พิมพ์ */
export const subLabel = (s: RequestSubItem) => s.name.replace(/^[\s\-–—]+/, "").trim();
/** รายการย่อยที่กรอกจริง (ไม่นับแถวว่าง) */
export const filledSubs = (i: RequestItem) => (i.subs ?? []).filter((x) => !isBlankSub(x));
export const subsSum = (i: RequestItem) => filledSubs(i).reduce((a, x) => a + subTotal(x), 0);
/** ผลต่าง (สตางค์ปัดเศษ) ระหว่างยอดรายการหลักกับผลรวมรายการย่อย — 0 = ตรงกัน, null = ไม่มีรายการย่อย */
export const subsDiff = (i: RequestItem): number | null => {
  if (!filledSubs(i).length) return null;
  const d = Math.round((itemTotal(i) - subsSum(i)) * 100) / 100;
  return d === 0 ? 0 : d;
};

export const itemTypeOf = (i: RequestItem, fallback: string): ItemType =>
  (ITEM_TYPES as readonly string[]).includes(i.type ?? "")
    ? (i.type as ItemType)
    : (ITEM_TYPES as readonly string[]).includes(fallback)
      ? (fallback as ItemType)
      : "จัดซื้อ";

/** ยอดรวมแยกตามประเภทของรายการ (เฉพาะประเภทที่มีรายการ) */
export const typeTotals = (items: RequestItem[], fallback: string) => {
  const out: { type: ItemType; total: number; count: number }[] = [];
  for (const t of ITEM_TYPES) {
    const list = items.filter((i) => itemTypeOf(i, fallback) === t);
    if (list.length) out.push({ type: t, total: list.reduce((s, i) => s + itemTotal(i), 0), count: list.length });
  }
  return out;
};
/** เบี้ยเลี้ยง/วัน × จำนวนวัน + ที่พัก + พาหนะ + อื่นๆ */
export const travelerTotal = (t: RequestTraveler) =>
  num(t.allowance) * Math.max(1, num(t.days)) + num(t.lodging) + num(t.transport) + num(t.other);

export const fmt = (n: number) =>
  new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

/** "2026-10-14" -> { day: "14", month: "ตุลาคม", year: "2569" } */
export function thaiDateParts(iso: string | null | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return { day: "", month: "", year: "" };
  return { day: String(Number(m[3])), month: THAI_MONTHS[Number(m[2]) - 1] ?? "", year: String(Number(m[1]) + 543) };
}

export const todayIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const POS = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readBelowMillion(n: number, hasHigher: boolean): string {
  const s = String(n);
  let out = "";
  const len = s.length;
  for (let i = 0; i < len; i++) {
    const d = Number(s[i]);
    const pos = len - i - 1;
    if (d === 0) continue;
    if (pos === 0 && d === 1 && (len > 1 || hasHigher)) out += "เอ็ด";
    else if (pos === 1 && d === 2) out += "ยี่สิบ";
    else if (pos === 1 && d === 1) out += "สิบ";
    else out += DIGITS[d]! + POS[pos]!;
  }
  return out;
}

function readInt(n: number): string {
  if (n === 0) return "ศูนย์";
  if (n >= 1_000_000) {
    const rest = n % 1_000_000;
    return readInt(Math.floor(n / 1_000_000)) + "ล้าน" + (rest ? readBelowMillion(rest, true) : "");
  }
  return readBelowMillion(n, false);
}

/** 1250.5 -> "หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์" ; 100 -> "หนึ่งร้อยบาทถ้วน" */
export function thaiBahtText(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  const satang = Math.round(value * 100);
  const baht = Math.floor(satang / 100);
  const st = satang % 100;
  const bahtText = baht > 0 ? readInt(baht) + "บาท" : "";
  if (st === 0) return bahtText + "ถ้วน";
  return bahtText + readInt(st) + "สตางค์";
}

