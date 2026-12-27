/** รายการย่อยค่าสาธารณูปโภคจากระบบงบประมาณ (budgetdm) — ใช้เติมตารางในชุดเอกสารสาธารณูปโภคเท่านั้น */
export type BudgetItem = { name: string; amount: number };
/** ค่าที่ส่งข้ามเซิร์ฟเวอร์ได้ (JSON) — server function ตรวจว่าข้อมูลที่ส่งกลับต้อง serialize ได้ จึงใช้แทน unknown */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type BudgetRequest = {
  id: string; date: string; description: string; amount: number; items: BudgetItem[];
  /** ประเภทของคำขอในระบบงบประมาณ เช่น "จัดซื้อ" "จัดจ้าง" "ไปราชการ" (ไม่มี = ระบบไม่ส่งมา) */
  type?: string | undefined;
  /** เลขคำขอในระบบงบประมาณ เช่น ดม016/2570 */
  requestNo?: string | undefined;
  /** สถานะคำขอในระบบงบประมาณ: draft / submitted / approved / rejected / cancelled (ไม่มี = ระบบงบประมาณรุ่นเก่าไม่ส่งมา) */
  status?: string | undefined;
  /** ข้อมูลคำขอไปราชการ (มีเฉพาะประเภทไปราชการ) */
  travel?: TravelRequest | undefined;
  /** ยอด/วันที่เบิกจริงที่บันทึกไว้ในระบบงบประมาณ (ไม่มี = ยังไม่ได้บันทึกยอดเบิก) */
  disbursement?: { amount: number; date: string } | undefined;
};

export type Traveler = {
  name: string; position: string; days: number; allowance: number; lodging: number; transport: number; other: number; note: string; total: number;
};
export type TravelRequest = {
  department: string; project: string; activity: string; purpose: string; fundType: string; responsible: string;
  travelers: Traveler[];
  /** ข้อมูลการเดินทางของทั้งคณะ (วัน-เวลาออก/กลับ สถานที่ ฯลฯ) ตามที่บันทึกไว้ในระบบงบประมาณ */
  trip: Record<string, Json>;
  /** ข้อมูลดิบครบชุดของคำขอ ใช้สร้างบันทึกข้อความ/ใบเบิกไปราชการเพื่อพิมพ์ */
  draft: Record<string, Json>;
};

/** ประเภทในระบบงบประมาณ -> ประเภทในหน้าทำเอกสาร (ประเภทอื่น เช่น ไปราชการ ไม่ใช่งานจัดซื้อจัดจ้าง) */
export function kindFromBudgetType(type: string | undefined): "buy" | "hire" | "travel" | "other" | null {
  const t = (type ?? "").trim();
  if (!t) return null;
  const isBuy = t.includes("จัดซื้อ") || t.includes("จัดชื้อ");
  const isHire = t.includes("จัดจ้าง");
  if (isBuy && isHire) return "other"; // คำขอแบบผสม "จัดซื้อ/จัดจ้าง" — ไม่เดา ให้เจ้าหน้าที่เลือกเอง
  if (isBuy) return "buy";
  if (isHire) return "hire";
  if (t.includes("ไปราชการ")) return "travel";
  return "other";
}

const normText = (s: string) => s.replace(/^จ่ายเงิน/, "").replace(/\s+/g, "");

/**
 * หาประเภทจัดซื้อ/จัดจ้างของรายการในทะเบียนคู่จ่าย จากคำขอในระบบงบประมาณ
 * จับคู่ด้วยยอดเงินระดับสตางค์ ถ้ายอดซ้ำหลายคำขอให้ดูชื่อรายการที่ตรงกัน
 * ไม่แน่ใจ (ประเภทขัดกัน / ไม่พบ / ไม่ใช่จัดซื้อจัดจ้าง) คืน null ให้ใช้วิธีเดาเดิม
 */
export function budgetKindFor(entry: { description: string; amount: number }, requests: BudgetRequest[]): "buy" | "hire" | "travel" | null {
  const sameAmount = requests.filter((r) => satang(r.amount) === satang(entry.amount) && kindFromBudgetType(r.type));
  if (!sameAmount.length) return null;
  const d = normText(entry.description);
  const named = sameAmount.filter((r) => {
    const n = normText(r.description);
    return n && (d.includes(n) || n.includes(d));
  });
  const pool = named.length ? named : sameAmount;
  const kinds = new Set(pool.map((r) => kindFromBudgetType(r.type)));
  if (kinds.size !== 1) return null;
  const k = [...kinds][0];
  return k === "buy" || k === "hire" || k === "travel" ? k : null;
}
export type UtilAmounts = { water: number; electric: number; internet: number; misc: number };

const satang = (n: number) => Math.round(n * 100);

/** แยกรายการย่อยลงช่อง น้ำ / ไฟ / อินเทอร์เน็ต / เบ็ดเตล็ด ตามชื่อรายการ */
export function splitUtilityItems(items: BudgetItem[]): UtilAmounts {
  const sum = { water: 0, electric: 0, internet: 0, misc: 0 };
  for (const it of items) {
    const key = /อินเ[ทต]อร์เน็ต|ค่าเน็ต|internet/i.test(it.name)
      ? "internet"
      : /ประปา|ค่าน้ำ(?!มัน)/.test(it.name)
        ? "water"
        : /ไฟฟ้า|ค่าไฟ/.test(it.name)
          ? "electric"
          : "misc";
    sum[key] += satang(it.amount);
  }
  return { water: sum.water / 100, electric: sum.electric / 100, internet: sum.internet / 100, misc: sum.misc / 100 };
}

/** คำขอที่มีรายการย่อยเป็นค่าน้ำ/ไฟ/อินเทอร์เน็ต */
export function utilityRequests(requests: BudgetRequest[]): BudgetRequest[] {
  return requests.filter((r) => {
    const s = splitUtilityItems(r.items);
    return /สาธารณูปโภค/.test(r.description) ? r.items.length > 0 : s.water + s.electric + s.internet > 0;
  });
}

/** คำขอที่ยอดตรงกับใบเบิกถึงระดับสตางค์ */
export function matchByAmount(requests: BudgetRequest[], amount: number): BudgetRequest[] {
  return utilityRequests(requests).filter((r) => satang(r.amount) === satang(amount));
}

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const FULL_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** เดือนที่เขียนไว้ในชื่อรายการ เช่น "ค่าไฟฟ้า ต.ค." หรือ "ค่าไฟฟ้า ตุลาคม" (ไม่มีคืน "") */
function monthInName(name: string): string {
  const i = MONTHS.findIndex((m, n) => name.includes(m) || name.includes(FULL_MONTHS[n] ?? m));
  return MONTHS[i] ?? "";
}

/**
 * แยกเป็นแถวละเดือน
 * - ชื่อรายการระบุเดือนครบทุกรายการ: จัดกลุ่มตามเดือนนั้น
 * - ไม่ระบุ: ค่าประเภทเดียวกันครั้งที่ 1 ลงแถวแรก ครั้งที่ 2 ลงแถวที่สอง (ตามลำดับที่บันทึก)
 *   ถ้ามีแถวเดียวใช้ fallbackMonth ถ้าหลายแถวเว้นชื่อเดือนไว้ให้ผู้ใช้กรอก (ไม่เดาเอง)
 */
export function splitByMonth(items: BudgetItem[], fallbackMonth: string): (UtilAmounts & { month: string })[] {
  const named = items.length > 0 && items.every((it) => monthInName(it.name));
  const seen: Record<string, number> = {};
  const groups = new Map<string, BudgetItem[]>();
  for (const it of items) {
    let key = monthInName(it.name);
    if (!named) {
      const s = splitUtilityItems([it]);
      const kind = s.water ? "water" : s.electric ? "electric" : s.internet ? "internet" : "misc";
      // เบ็ดเตล็ดไม่ใช้ตัดสินจำนวนเดือน รวมไว้แถวแรก
      const n = kind === "misc" ? 0 : (seen[kind] ?? 0);
      seen[kind] = n + 1;
      key = String(n);
    }
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }
  const single = groups.size === 1;
  return [...groups].map(([key, group]) => ({
    month: named ? key : single ? fallbackMonth : "",
    ...splitUtilityItems(group),
  }));
}

/** หาคำขอไปราชการที่ตรงกับรายการในทะเบียนคู่จ่าย (ยอดตรง + ชื่อรายการตรง · ไม่ชัดเจนคืน null) */
export function travelRequestFor(entry: { description: string; amount: number }, requests: BudgetRequest[]): BudgetRequest | null {
  const d = normText(entry.description);
  const hits = (names: string[]) => names.map(normText).filter(Boolean).some((n) => d.includes(n) || n.includes(d));
  const nameHit = (r: BudgetRequest) => hits([r.description, r.travel?.activity ?? "", r.travel?.project ?? ""]);
  const same = requests.filter((r) => r.travel && satang(r.amount) === satang(entry.amount));
  if (!same.length) {
    // ยอดที่จ่ายจริงอาจน้อยกว่ายอดที่ขอ (เบิกบางส่วน) — ไม่พบยอดตรงให้ลองจับคู่ด้วยชื่อโครงการ/กิจกรรมอย่างเดียว ถ้าได้คำขอเดียวเท่านั้น
    // ชื่อกิจกรรม/รายการเฉพาะเจาะจงกว่าชื่อโครงการ (หลายคำขออยู่ในโครงการเดียวกัน) จึงลองกิจกรรมก่อน แล้วค่อยใช้ชื่อโครงการ
    const byActivity = requests.filter((r) => r.travel && hits([r.description, r.travel.activity]));
    if (byActivity.length === 1) return byActivity[0]!;
    const byName = requests.filter((r) => r.travel && nameHit(r));
    return byName.length === 1 ? byName[0]! : null;
  }
  if (same.length === 1) return same[0]!;
  const named = same.filter((r) => {
    const names = [r.description, r.travel?.activity ?? "", r.travel?.project ?? ""].map(normText).filter(Boolean);
    return names.some((n) => d.includes(n) || n.includes(d));
  });
  return named.length === 1 ? named[0]! : null;
}

/** เลขคำขอ "ดม017/2570" -> "17/2570" (ตัดศูนย์นำหน้า/ช่องว่าง) · ไม่ใช่รูปแบบเลขคำขอคืน "" */
export function requestNoKey(s: string | undefined): string {
  const m = /ดม\s*0*(\d+)\s*\/\s*(\d{4})/.exec(s ?? "");
  return m ? `${Number(m[1])}/${m[2]}` : "";
}

export type TravelMatch = { request: BudgetRequest | null; via: "linked" | "key" | "disbursed" | "auto" | null };

/**
 * จับคู่รายการทะเบียนคู่จ่ายกับคำขอไปราชการ เรียงจากแน่นอนที่สุด:
 * 1) linked  = เจ้าหน้าที่เคยยืนยันไว้แล้ว  2) key = มีเลขคำขอ (เช่น ดม017/2570) เขียนอยู่ในรายการ
 * 3) auto = ยอดเงิน/ชื่อตรงกับคำขอเดียวที่ยังไม่ถูกผูกกับรายการอื่น (ควรให้คนยืนยัน)
 * exclude = รหัสคำขอที่ผูกกับรายการอื่นไปแล้ว (กันใช้คำขอเดียวซ้ำสองรายการ)
 */
export function matchTravelRequest(
  entry: { description: string; amount: number; date?: string },
  requests: BudgetRequest[],
  opts: { linkedId?: string | undefined; extraText?: string | undefined; exclude?: Set<string> | undefined } = {},
): TravelMatch {
  const travel = requests.filter((r) => r.travel);
  if (opts.linkedId) {
    const l = travel.find((r) => r.id === opts.linkedId);
    if (l) return { request: l, via: "linked" };
  }
  const key = requestNoKey(`${entry.description} ${opts.extraText ?? ""}`);
  if (key) {
    const hit = travel.filter((r) => requestNoKey(r.requestNo) === key);
    if (hit.length === 1) return { request: hit[0]!, via: "key" };
  }
  const pool = travel.filter((r) => !opts.exclude?.has(r.id));
  // ยอดรวมค่าใช้จ่ายของผู้เดินทางตามคำขอ — ถ้าเท่ากับยอดที่จ่ายจริง นับเป็นหลักฐานสนับสนุน
  const travelSum = (r: BudgetRequest) => satang((r.travel?.travelers ?? []).reduce((t, p) => t + p.total, 0));
  const sumOk = (r: BudgetRequest) => travelSum(r) === satang(entry.amount);
  // คำขอที่บันทึกยอดเบิกจริงไว้แล้ว: ยอดเบิก + วันที่เบิกตรงกัน และยอดผู้เดินทางต้องสอดคล้อง จึงจะถือว่าแน่ชัด
  const paid = pool.filter((r) => r.disbursement && satang(r.disbursement.amount) === satang(entry.amount));
  const day = (entry as { date?: string }).date?.slice(0, 10) ?? "";
  const sameDay = day ? paid.filter((r) => r.disbursement?.date === day) : [];
  if (sameDay.length === 1) return { request: sameDay[0]!, via: sumOk(sameDay[0]!) ? "disbursed" : "auto" };
  if (paid.length === 1) return { request: paid[0]!, via: "auto" };
  // ยอดซ้ำหลายคำขอ: เหลือเฉพาะที่ยอดผู้เดินทางรวมตรงกับยอดจ่าย (ถ้ามี)
  const narrowed = pool.filter(sumOk);
  const auto = travelRequestFor(entry, narrowed.length ? narrowed : pool);
  return auto ? { request: auto, via: "auto" } : { request: null, via: null };
}

export type MonthActual = { month: number; amount: number };
export type UtilityProject = { amount: number; source: string; monthly: MonthActual[] };

/** เดือนตามปีงบประมาณของระบบงบประมาณ: 1 = ต.ค. … 12 = ก.ย. (รับวันที่ yyyy-mm-dd) */
export function fiscalMonthOf(isoDate: string): number {
  const m = Number(isoDate.slice(5, 7));
  return m >= 1 && m <= 12 ? ((m + 2) % 12) + 1 : 0;
}

/** ชื่อเดือนย่อของเลขเดือนตามปีงบประมาณ */
export const fiscalMonthName = (month: number) => MONTHS[(month + 8) % 12] ?? "";

/** หาโครงการค่าสาธารณูปโภค พร้อมงบที่ตั้งไว้และยอดใช้จริงรายเดือน */
export function findUtilityProject(data: unknown): UtilityProject | null {
  const d = (data ?? {}) as { projects?: unknown; monthly_plans?: unknown };
  if (!Array.isArray(d.projects) || !Array.isArray(d.monthly_plans)) return null;
  const project = (d.projects as Record<string, unknown>[]).find((p) => /สาธารณูปโภค/.test(String(p["name"] ?? "")));
  if (!project) return null;
  const monthly = (d.monthly_plans as Record<string, unknown>[])
    .filter((m) => Number(m["project_id"]) === Number(project["id"]))
    .map((m) => ({ month: Number(m["month"]), amount: Number(m["actual_amount"]) || 0 }))
    .filter((m) => m.amount !== 0)
    .sort((a, b) => a.month - b.month);
  return { amount: Number(project["budget_amount"]) || 0, source: String(project["name"]), monthly };
}

/** รวมยอดใช้จริง — ระบุ beforeMonth เพื่อรวมเฉพาะเดือนก่อนหน้านั้น */
export function sumActual(monthly: MonthActual[], beforeMonth = 13): number {
  return monthly.filter((m) => m.month < beforeMonth).reduce((t, m) => t + satang(m.amount), 0) / 100;
}
