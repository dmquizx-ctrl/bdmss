/** ทะเบียนวัสดุ: ชนิดข้อมูลและการคำนวณ (ไม่ผูกกับฐานข้อมูลหรือหน้าจอ เพื่อทดสอบง่าย) */

export type MoveKind = "in" | "out";

export type Move = {
  id: string;
  /** วันที่รับ/จ่าย รูปแบบ YYYY-MM-DD */
  date: string;
  kind: MoveKind;
  qty: number;
  /** ราคาต่อหน่วยตอนรับเข้า (ตอนจ่ายระบบคำนวณเป็นราคาเฉลี่ยเอง) */
  unitPrice: number;
  /** เลขที่เอกสาร เช่น บค16/70 ใบเบิกเลขที่ ใบส่งของ */
  docNo: string;
  /** รับ: ผู้ขาย/แหล่งที่มา · จ่าย: ผู้เบิก/หน่วยงาน */
  party: string;
  note: string;
  /** ยกเลิกรายการ (ยังเก็บไว้ในทะเบียน แต่ไม่คิดยอด) */
  void?: boolean;
  voidReason?: string;
  createdAt: string;
};

export type Material = {
  id: string;
  code: string;
  name: string;
  unit: string;
  category: string;
  location: string;
  /** ต่ำกว่าหรือเท่ากับจำนวนนี้ถือว่าใกล้หมด (0 = ไม่ตรวจ) */
  minQty: number;
  note: string;
  /** ซ่อนออกจากทะเบียน (ประวัติยังอยู่) */
  deleted?: boolean;
  createdAt: string;
  moves: Move[];
};

export type LedgerRow = {
  move: Move;
  inQty: number;
  inValue: number;
  outQty: number;
  outValue: number;
  /** ยอดคงเหลือหลังรายการนี้ (รายการที่ยกเลิกแล้วแสดงยอดเดิมก่อนหน้า) */
  balQty: number;
  balValue: number;
  balUnitPrice: number;
  /** จ่ายเกินคงเหลือ ณ วันนั้น */
  negative: boolean;
};

export const MATERIAL_KEY_PREFIX = "material:";
export const materialKey = (id: string) => `${MATERIAL_KEY_PREFIX}${id}`;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;

/** เรียงตามวันที่ แล้วตามเวลาที่บันทึก (รายการวันเดียวกัน "รับ" มาก่อน "จ่าย") */
export function sortMoves(moves: Move[]): Move[] {
  return [...moves].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.kind === b.kind ? 0 : a.kind === "in" ? -1 : 1) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

/** บัญชีวัสดุ: คงเหลือคิดตามราคาเฉลี่ยถ่วงน้ำหนัก (รับเข้าแล้วถัวเฉลี่ย จ่ายออกตามราคาเฉลี่ย ณ วันนั้น) */
export function buildLedger(moves: Move[]): LedgerRow[] {
  let qty = 0;
  let value = 0;
  return sortMoves(moves).map((move) => {
    const row: LedgerRow = { move, inQty: 0, inValue: 0, outQty: 0, outValue: 0, balQty: 0, balValue: 0, balUnitPrice: 0, negative: false };
    if (!move.void) {
      if (move.kind === "in") {
        row.inQty = move.qty;
        row.inValue = round2(move.qty * move.unitPrice);
        qty = round4(qty + move.qty);
        value = round2(value + row.inValue);
      } else {
        const avg = qty > 0 ? value / qty : 0;
        row.outQty = move.qty;
        row.outValue = round2(move.qty * avg);
        row.negative = move.qty > qty + 1e-9;
        qty = round4(qty - move.qty);
        value = qty <= 0 ? 0 : round2(value - row.outValue);
      }
    }
    row.balQty = qty;
    row.balValue = value;
    row.balUnitPrice = qty > 0 ? round4(value / qty) : 0;
    return row;
  });
}

export type MaterialSummary = { qty: number; value: number; avgPrice: number; totalIn: number; totalOut: number; low: boolean; negative: boolean };

export function summarize(m: Material): MaterialSummary {
  const rows = buildLedger(m.moves);
  const last = rows.at(-1);
  const qty = last?.balQty ?? 0;
  const value = last?.balValue ?? 0;
  return {
    qty,
    value,
    avgPrice: qty > 0 ? round4(value / qty) : 0,
    totalIn: rows.reduce((t, r) => t + r.inQty, 0),
    totalOut: rows.reduce((t, r) => t + r.outQty, 0),
    low: m.minQty > 0 && qty <= m.minQty,
    negative: rows.some((r) => r.negative),
  };
}

export type MoveDraft = Pick<Move, "date" | "kind" | "qty" | "unitPrice" | "docNo" | "party" | "note">;

/** ตรวจรายการรับ/จ่ายก่อนบันทึก — คืนข้อความผิดพลาด หรือ null ถ้าถูกต้อง */
export function validateMove(m: Material, draft: MoveDraft): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || Number.isNaN(new Date(`${draft.date}T00:00:00`).getTime())) return "เลือกวันที่ให้ถูกต้อง";
  if (!Number.isFinite(draft.qty) || draft.qty <= 0) return "จำนวนต้องมากกว่า 0";
  if (draft.kind === "in" && (!Number.isFinite(draft.unitPrice) || draft.unitPrice < 0)) return "ราคาต่อหน่วยต้องไม่ติดลบ";
  if (draft.kind === "out") {
    // จำลองว่าเพิ่มรายการนี้แล้ว ไม่มีวันไหนที่คงเหลือติดลบ
    const trial: Move = { ...draft, id: "__trial__", createdAt: "9999", unitPrice: 0 };
    const bad = buildLedger([...m.moves, trial]).find((r) => r.negative && !r.move.void);
    if (bad) return bad.move.id === "__trial__" ? "จ่ายเกินจำนวนคงเหลือ ณ วันที่เลือก" : "การจ่ายครั้งนี้ทำให้รายการจ่ายที่ตามมาเกินคงเหลือ";
  }
  return null;
}

/** ผู้ใช้สองคนแก้ชุดเดียวกันพร้อมกัน: รวมรายการรับ/จ่าย (ตาม id) ส่วนข้อมูลหลักใช้ของฝั่งที่กำลังบันทึก */
export function mergeMaterial(local: Material, remote: Material): Material {
  const byId = new Map<string, Move>();
  for (const mv of remote.moves) byId.set(mv.id, mv);
  for (const mv of local.moves) {
    const other = byId.get(mv.id);
    // รายการเดียวกัน: ถ้าฝั่งใดฝั่งหนึ่งยกเลิกแล้ว ถือว่ายกเลิก
    byId.set(mv.id, other?.void && !mv.void ? other : mv);
  }
  return { ...local, moves: Array.from(byId.values()) };
}

export function newMaterial(init: Partial<Material> & { name: string; unit: string }, id: string, now: string): Material {
  return {
    id,
    code: init.code?.trim() ?? "",
    name: init.name.trim(),
    unit: init.unit.trim(),
    category: init.category?.trim() ?? "",
    location: init.location?.trim() ?? "",
    minQty: Number.isFinite(init.minQty) ? Math.max(0, init.minQty as number) : 0,
    note: init.note?.trim() ?? "",
    createdAt: now,
    moves: init.moves ?? [],
  };
}

/** อ่าน JSON จากฐานข้อมูลอย่างระวัง (ข้อมูลเก่า/ผิดรูปไม่ทำให้หน้าล่ม) */
export function parseMaterial(json: string): Material | null {
  try {
    const o = JSON.parse(json) as Partial<Material> | null;
    if (!o || typeof o !== "object" || typeof o.id !== "string" || typeof o.name !== "string") return null;
    const moves = (Array.isArray(o.moves) ? o.moves : [])
      .filter((x): x is Move => !!x && typeof x.id === "string" && (x.kind === "in" || x.kind === "out") && typeof x.date === "string")
      .map((x) => ({
        id: x.id, date: x.date, kind: x.kind, qty: Number(x.qty) || 0, unitPrice: Number(x.unitPrice) || 0,
        docNo: String(x.docNo ?? ""), party: String(x.party ?? ""), note: String(x.note ?? ""),
        ...(x.void ? { void: true, voidReason: String(x.voidReason ?? "") } : {}),
        createdAt: String(x.createdAt ?? ""),
      }));
    return {
      id: o.id, code: String(o.code ?? ""), name: o.name, unit: String(o.unit ?? ""), category: String(o.category ?? ""),
      location: String(o.location ?? ""), minQty: Number(o.minQty) || 0, note: String(o.note ?? ""),
      ...(o.deleted ? { deleted: true } : {}), createdAt: String(o.createdAt ?? ""), moves,
    };
  } catch {
    return null;
  }
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** ไฟล์ CSV สรุปคงเหลือทุกวัสดุ (ขึ้นต้นด้วย BOM ให้ Excel อ่านภาษาไทยถูก) */
export function materialsToCsv(list: Material[]): string {
  const head = ["รหัส", "ชื่อวัสดุ", "หมวดหมู่", "หน่วยนับ", "คงเหลือ", "ขั้นต่ำ", "ราคาเฉลี่ยต่อหน่วย", "มูลค่าคงเหลือ", "ที่เก็บ", "หมายเหตุ"];
  const lines = list.map((m) => {
    const s = summarize(m);
    return [m.code, m.name, m.category, m.unit, s.qty, m.minQty, s.avgPrice.toFixed(2), s.value.toFixed(2), m.location, m.note].map(csvCell).join(",");
  });
  return `\uFEFF${[head.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
