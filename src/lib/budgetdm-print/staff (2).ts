/** รายชื่อบุคลากร (คำนำหน้า + ชื่อ + สกุล) ใช้แสดงชื่อผู้รับผิดชอบ/ผู้เขียนโครงการให้ครบถ้วน */
const DEFAULT_STAFF_NAMES = [
  "นายธนภูมิ ต๊ะสินธุ",
  "นางณัฐวรรณ ชัยนำ",
  "นายเกรียงศักดิ์ สุทา",
  "นายฐปนนท์ สีวิจี๋",
  "นางสาวชลากร อุ่นปวง",
  "นายกิติศักดิ์ จาพรึก",
  "นางสาวพิมพ์ใจ เกื้อกูลวงศ์",
  "นางสาวปัทมาภรณ์ ธิปัญจะ",
  "ว่าที่ร้อยตรีหญิงอันธิกา ตาเจริญเมือง",
  "นางสาวนริสา ลาดใจ",
  "นายอัครพล พรหมมาลา",
  "นางสาวรุ่งนภา ค้างคีรี",
  "นายสิทธิชัย สีพรหม",
  "นางสาวจุฑาวรินทร์ แดงชัย",
  "ว่าที่ร้อยตรีหญิงสุทธาทิพย์ คำดัน",
] as const;

/** รายชื่อที่ใช้งานจริง: เริ่มจากค่าสำรองในโค้ด แล้วถูกแทนด้วยข้อมูลจากตาราง staff เมื่อโหลดสำเร็จ */
export const STAFF_NAMES: string[] = [...DEFAULT_STAFF_NAMES];

// เรียงยาว→สั้น เพื่อไม่ให้ "นาง" ตัด "นางสาว" ผิด
const TITLES = ["ว่าที่ร้อยตรีหญิง", "ว่าที่ร้อยตรี", "นางสาว", "น.ส.", "นาง", "นาย"];

const stripTitle = (s: string) => {
  const t = s.trim();
  for (const p of TITLES) if (t.startsWith(p)) return t.slice(p.length).trim();
  return t;
};
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const split = (full: string) => {
  const [first = "", ...rest] = stripTitle(full).split(" ");
  return { first, last: rest.join(" ") };
};

/**
 * แปลงชื่อที่อาจมีแค่ชื่อต้น/ไม่มีคำนำหน้า/ไม่มีนามสกุล ให้เป็นชื่อเต็มตามรายชื่อบุคลากร
 * จับคู่ด้วยชื่อต้น (และนามสกุลถ้ามีให้ต้องตรงกัน) · ถ้าไม่พบหรือกำกวม คืนค่าเดิม
 */
export function resolveStaffName(input: string | null | undefined): string {
  const raw = norm(input ?? "");
  if (!raw) return "";
  const exact = STAFF_NAMES.find((n) => n === raw);
  if (exact) return exact;
  const q = split(raw);
  if (!q.first) return raw;
  const hits = STAFF_NAMES.filter((n) => {
    const s = split(n);
    return s.first === q.first && (!q.last || s.last === q.last);
  });
  return hits.length === 1 ? (hits[0] as string) : raw;
}

/** ตัวเลือกตำแหน่ง/วิทยฐานะ สำหรับช่องผู้เดินทางไปราชการ (พิมพ์ตำแหน่งอื่นเองได้) */
export const POSITION_OPTIONS = [
  "ครูผู้ช่วย",
  "ครู",
  "ครู วิทยฐานะ ครูชำนาญการ",
  "ครู วิทยฐานะ ครูชำนาญการพิเศษ",
  "ครู วิทยฐานะ ครูเชี่ยวชาญ",
  "ครู วิทยฐานะ ครูเชี่ยวชาญพิเศษ",
] as const;

/**
 * ตำแหน่ง/วิทยฐานะของบุคลากร (ใช้เติมช่อง "ตำแหน่ง" อัตโนมัติเมื่อเลือกชื่อผู้เดินทาง)
 * ใส่เพิ่มได้ตามรูปแบบ "ชื่อเต็มตามรายการด้านบน": "ตำแหน่ง" · คนที่ยังไม่ระบุ ระบบจะจำตำแหน่งที่เคยกรอกไว้ในเครื่องให้
 */
const DEFAULT_STAFF_POSITIONS: Record<string, string> = {
  "นายธนภูมิ ต๊ะสินธุ": "ผู้อำนวยการโรงเรียนบ้านดอนมูล",
  "นางณัฐวรรณ ชัยนำ": "ครู วิทยฐานะ ครูชำนาญการพิเศษ",
  "นายเกรียงศักดิ์ สุทา": "ครู วิทยฐานะ ครูชำนาญการพิเศษ",
  "นายกิติศักดิ์ จาพรึก": "ครู วิทยฐานะ ครูชำนาญการพิเศษ",
  "นายฐปนนท์ สีวิจี๋": "ครู วิทยฐานะ ครูชำนาญการพิเศษ",
  "นางสาวชลากร อุ่นปวง": "ครู วิทยฐานะ ครูชำนาญการ",
  "นางสาวพิมพ์ใจ เกื้อกูลวงศ์": "ครู วิทยฐานะ ครูชำนาญการ",
  "นางสาวปัทมาภรณ์ ธิปัญจะ": "ครู วิทยฐานะ ครูชำนาญการ",
  "ว่าที่ร้อยตรีหญิงอันธิกา ตาเจริญเมือง": "ครู ยังไม่มีวิทยฐานะ",
  "นางสาวรุ่งนภา ค้างคีรี": "ครูอัตราจ้าง",
  "นางสาวนริสา ลาดใจ": "ครูอัตราจ้าง",
  "นายอัครพล พรหมมาลา": "ครูอัตราจ้าง",
  "นายสิทธิชัย สีพรหม": "นักการภารโรง",
  "ว่าที่ร้อยตรีหญิงสุทธาทิพย์ คำดัน": "เจ้าหน้าที่ธุรการ",
};

/** ตำแหน่งที่ใช้งานจริง (ค่าสำรองในโค้ด → ถูกแทนด้วยตาราง staff เมื่อโหลดสำเร็จ) */
export const STAFF_POSITIONS: Record<string, string> = { ...DEFAULT_STAFF_POSITIONS };

export type StaffRow = { full_name: string; position: string; sort_order?: number };

/** ใช้ข้อมูลจากตาราง staff แทนค่าสำรอง · ถ้าตารางว่าง คงค่าสำรองไว้ */
export function applyStaffRows(rows: StaffRow[] | null | undefined) {
  if (!rows?.length) return;
  const sorted = [...rows].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  STAFF_NAMES.splice(0, STAFF_NAMES.length, ...sorted.map((r) => norm(r.full_name)));
  for (const k of Object.keys(STAFF_POSITIONS)) delete STAFF_POSITIONS[k];
  for (const r of sorted) if (r.position?.trim()) STAFF_POSITIONS[norm(r.full_name)] = r.position.trim();
}

const MEM_KEY = "budgetdm.staffPositions";
const readMem = (): Record<string, string> => {
  try {
    if (typeof window === "undefined") return {};
    return JSON.parse(window.localStorage.getItem(MEM_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};

/** ชื่อนี้อยู่ในรายชื่อบุคลากรของระบบหรือไม่ (ตรงทั้งชื่อเต็ม) */
export const isStaffName = (name: string) => STAFF_NAMES.includes(norm(name));

/** ตำแหน่งของบุคลากร: ใช้ตามตาราง STAFF_POSITIONS ก่อน (ถูกต้องตามทะเบียน) · ถ้าไม่มีในตารางค่อยใช้ที่เคยกรอกไว้ในเครื่อง · ไม่รู้ = "" */
export function getStaffPosition(name: string | null | undefined): string {
  const n = norm(name ?? "");
  if (!n || !isStaffName(n)) return "";
  return STAFF_POSITIONS[n] || readMem()[n] || "";
}

/** จำตำแหน่งที่กรอกให้บุคลากรคนนั้น เพื่อเติมให้อัตโนมัติครั้งต่อไป */
export function rememberStaffPosition(name: string, position: string) {
  const n = norm(name);
  if (!isStaffName(n)) return;
  try {
    if (typeof window === "undefined") return;
    const mem = readMem();
    const v = position.trim();
    if (v) mem[n] = v;
    else delete mem[n];
    window.localStorage.setItem(MEM_KEY, JSON.stringify(mem));
  } catch {
    /* โหมดส่วนตัว/พื้นที่เก็บเต็ม: ข้ามได้ ไม่กระทบการใช้งาน */
  }
}
