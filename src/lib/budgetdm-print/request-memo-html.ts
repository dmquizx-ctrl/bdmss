import { thaiDigitsInHtml } from "../procurement-utils";
import { GARUDA_DATA_URI } from "./garuda-data";
import { resolveStaffName } from "./staff";
import {
  fmt,
  itemTotal,
  filledSubs,
  subLabel,
  subTotal,
  num,
  thaiBahtText,
  thaiDateParts,
  travelerTotal,
  getTrip,
  tripDuration,
  tripSpan,
  activeLegs,
  type RequestDraft,
  type RequestTrip,
} from "./request-core";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** ช่องกรอกแบบจุดไข่ปลา: มีค่า = แสดงค่าพร้อมเส้นประ, ไม่มีค่า = เส้นประเปล่า */
const fill = (v: unknown, minMm = 20) =>
  `<span class="f" style="min-width:${minMm}mm">${esc(v) || "&nbsp;"}</span>`;
/** ช่องกรอกในย่อหน้าเนื้อความ: ค่าสั้น (อยู่ในกรอบขั้นต่ำได้) = กรอบจุดไข่ปลาเหมือน fill ·
 *  ค่ายาวกว่ากรอบ = ไหลต่อเนื่องเป็นข้อความขีดเส้นประใต้ตัวอักษร ตัดบรรทัดตามธรรมชาติ
 *  บรรทัดที่ 2 เป็นต้นไปจึงชิดขอบซ้ายแบบย่อหน้าราชการ (ไม่ถูกดันเป็นกล่องแล้วจัดกึ่งกลาง) */
const fillFlow = (v: unknown, minMm = 20) => {
  const t = String(v ?? "").trim();
  if (!t || t.length * 2 <= minMm) return fill(v, minMm);
  return `<span class="u">${esc(t)}</span>`;
};
/** คำว่า "โครงการ" นำหน้าชื่อ: ถ้าชื่อโครงการขึ้นต้นด้วย "โครงการ" อยู่แล้ว ไม่ต้องเติมซ้ำ (กัน "ในโครงการ โครงการ...") */
const projWord = (v: unknown) => (/^\s*โครงการ/.test(String(v ?? "")) ? "" : "โครงการ");
/** บล็อกลายเซ็น: "ลงชื่อ ........ [suffix]" แล้วชื่ออยู่กึ่งกลางเส้นประพอดี (ไม่เทียบกับทั้งบรรทัด) · ชื่อยาวกว่าเส้นประ → เส้นประขยายตามความกว้างชื่อ (ชื่อไม่ล้นไปใต้คำว่า "ลงชื่อ") */
const sigLine = (o: { label?: string; fillMm: number; suffix?: string; name: string; align?: "center" | "start"; mt?: string; gap?: string }) =>
  `<div style="display:grid;grid-template-columns:auto minmax(${o.fillMm}mm,max-content)${o.suffix ? " auto" : ""};column-gap:1.2mm;row-gap:${o.gap ?? "0"};justify-content:${o.align ?? "center"};margin-top:${o.mt ?? "0"};white-space:nowrap"><span>${o.label ?? "ลงชื่อ"}</span>${fill("", o.fillMm)}${o.suffix ? `<span>${o.suffix}</span>` : ""}<span></span><span style="display:flex;justify-content:center;white-space:nowrap;min-width:max-content">${o.name}</span>${o.suffix ? "<span></span>" : ""}</div>`;
/** บล็อกลายเซ็นแนวตั้ง: ทุกบรรทัด (ลงชื่อ / ชื่อ / ตำแหน่ง) จัดกึ่งกลางเทียบกับบรรทัดที่ยาวที่สุด (มักเป็นบรรทัดตำแหน่ง) · กล่องชิดขวาของหน้าตามแบบหนังสือราชการ */
const sigStack = (lines: string[], o: { widthPct?: number; mt?: string } = {}) =>
  `<div style="width:${o.widthPct ?? 60}%;margin:${o.mt ?? "0"} 0 0 auto;display:flex;justify-content:center"><div style="display:inline-block;width:max-content;max-width:100%;text-align:center;white-space:nowrap">${lines.map((l) => `<div>${l}</div>`).join("")}</div></div>`;
/** ช่องข้อความยาว: ตัวอักษรมีเส้นประใต้ทุกบรรทัด และเส้นประต่อไปจนสุดขอบช่องในบรรทัดสุดท้าย (nbsp ส่วนเกินถูกตัดที่ขอบ) */
const gw = (escaped: string) =>
  `<span class="gw"><span class="u">${escaped || "&nbsp;"}</span><span class="ld"><span class="u">${"&nbsp;".repeat(240)}</span></span></span>`;
/** ตัวเลขแบบกะทัดรัด (ไม่บังคับทศนิยม, 0 = ว่าง) สำหรับตารางแคบ */
const f0 = (n: number) => (n ? new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 }).format(n) : "");
const radio = (on = false) => `<i class="rb${on ? " on" : ""}"></i>`;

const CSS = `
@import url("https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap");
@font-face{font-family:"TH Sarabun New";src:local("TH Sarabun New"),local("THSarabunNew"),url("/__l5e/assets-v1/b23ac8e0-ae1b-4a3a-9d51-be379d210205/th-sarabun-psk.woff") format("woff");font-weight:400 500}
@font-face{font-family:"TH Sarabun New";src:local("TH Sarabun New Bold"),local("THSarabunNew-Bold"),url("/__l5e/assets-v1/8715e2a4-7c23-4a0b-adfc-d2713fcb6606/th-sarabun-psk-bold.woff") format("woff");font-weight:600 900}
@page{size:A4 portrait;margin:0}
@page land{size:A4 landscape;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:"TH Sarabun New","TH SarabunPSK","Sarabun",sans-serif;font-size:16pt;line-height:1.12;color:#000;background:#d9dde3}
.page{width:210mm;min-height:297mm;margin:8px auto;padding:12mm 17mm 14mm 20mm;background:#fff;position:relative;page-break-after:always;break-after:page;box-shadow:0 1px 6px rgba(0,0,0,.25);overflow:hidden}
.page:last-child{page-break-after:auto;break-after:auto}
.page.land{page:land;width:297mm;min-height:210mm;padding:9mm 14mm 11mm}
b,.b{font-weight:700}
.f{display:inline-block;border-bottom:1px dotted #000;padding:0 1.5mm;line-height:.95;text-align:center;vertical-align:baseline;min-height:.95em}
.row{display:flex;align-items:flex-end;gap:2mm;white-space:nowrap}
.row .grow{flex:1;border-bottom:1px dotted #000;min-height:.95em;line-height:.95;padding:0 1.5mm;overflow:hidden;white-space:nowrap}
.head{position:relative;height:15mm;margin-bottom:3mm}
.head img{position:absolute;left:0;top:0;height:15mm;width:auto}
.head h1{margin:0;text-align:center;font-size:29pt;font-weight:700;line-height:15mm}
.subj{border-bottom:1px solid #000;padding-bottom:1mm;margin-top:.5mm}
p{margin:0}
.ind{text-indent:16mm}
.body p{text-align:justify}
.sig{width:74%;margin:2mm 0 3mm auto;text-align:center;white-space:nowrap}
table.boxes{width:100%;border-collapse:collapse;font-size:16pt;line-height:1.05;table-layout:fixed}
table.boxes td{border:1px solid #000;vertical-align:top;padding:1.5mm 2.5mm}
table.boxes .h{font-weight:700;display:flex;justify-content:space-between;font-size:16pt}
.rb{display:inline-block;width:3.2mm;height:3.2mm;border:1px solid #000;border-radius:50%;margin-right:1.5mm;vertical-align:-.3mm}
.rb.on{background:radial-gradient(circle,#000 0 45%,transparent 50%)}
.c{text-align:center}
h2.t{margin:0 0 3mm;text-align:center;font-size:20pt;font-weight:700}
table.grid{width:100%;border-collapse:collapse;table-layout:fixed;font-size:16pt}
table.grid th,table.grid td{border:1px solid #000;padding:0 1.5mm;height:9.2mm;vertical-align:middle;overflow-wrap:anywhere}
table.grid th{text-align:center;font-weight:700;line-height:1.05}
table.grid thead{display:table-header-group}
table.grid tr{break-inside:avoid;page-break-inside:avoid}
.r{text-align:right}
.note{margin-top:2mm;font-size:15pt}
.u{text-decoration:underline dotted #000;text-decoration-thickness:1px;text-underline-offset:.16em;text-decoration-skip-ink:none}
.cl{display:flex;align-items:flex-end;gap:2mm;white-space:nowrap}
.cl .sp{flex:1}
.cl>span:first-child,.row>span:first-child{align-self:flex-start}
.cl .grow{flex:1;border-bottom:1px dotted #000;padding:0 1.5mm;min-width:0;overflow:hidden;white-space:nowrap}
/* ช่องข้อความยาว (ขึ้นบรรทัดใหม่ได้): จุดไข่ปลาชิดใต้ตัวอักษรทุกบรรทัด + ชิดขอบสองข้าง */
.gw{flex:1;min-width:0;overflow-x:clip;overflow-y:visible;white-space:normal;overflow-wrap:anywhere;text-align:justify;text-justify:inter-word;line-height:1.12;padding:0 1.5mm}
.gw .ld{display:inline-block;width:0;white-space:nowrap;overflow:visible}
:where(.page p){text-align:justify;text-justify:inter-word}
.cb{display:inline-flex;align-items:center;justify-content:center;width:3.4mm;height:3.4mm;border:1px solid #000;margin:0 1.2mm;vertical-align:-.3mm;font-size:11pt;line-height:1}
.cb.on{background:linear-gradient(to top right,transparent 44%,#000 44%,#000 56%,transparent 56%),linear-gradient(to top left,transparent 44%,#000 44%,#000 56%,transparent 56%)}
.tr{display:flex;justify-content:space-between;align-items:flex-end}
.tr .l{text-align:left}.tr .r2{text-align:right}
table.ap{width:100%;border-collapse:collapse;table-layout:fixed;font-size:16pt;line-height:1.1}
table.ap p.ck{display:flex;align-items:flex-start}
table.ap p.ck .cb{flex:none;margin-top:1.5mm}
table.ap td{border:1px solid #000;vertical-align:top;padding:1.5mm 2.5mm;height:36mm}
@media print{
  body{background:#fff}
  .page{margin:0;box-shadow:none;width:210mm;height:296mm;min-height:0;overflow:hidden}
  .page.flow{height:auto;min-height:297mm;overflow:visible}
  .page.blank{height:296mm;min-height:0;overflow:hidden}
  .page.land{width:297mm;height:209mm;min-height:0;overflow:hidden;padding:9mm 14mm 11mm}
}
`;

/** ใบเปล่าที่ต้องการให้มีบรรทัดหมายเหตุ: "all" = ทุกใบ, หรือระบุเลขใบ (นับจาก 1) เช่น [2,3,4], [] = ไม่มี */
export type NoteSheets = "all" | number[];

export type MemoData = {
  draft: RequestDraft;
  amount: number;
  remainingAfter: number;
  isTravel: boolean;
  showItems: boolean;
  /** จำนวนใบรายละเอียดต่อท้ายเปล่า (เขียนมือ) ที่พิมพ์ต่อท้ายชุดเอกสาร — ไม่เก็บลงฐานข้อมูล */
  blankSheets?: number;
  /** ใบเปล่าใบไหนให้มีบรรทัดหมายเหตุ (ค่าเริ่มต้น "all") */
  blankNoteSheets?: NoteSheets;
};

/* ───────────── ใบรายละเอียดต่อท้ายเปล่า (สำหรับเขียนรายการด้วยมือ) ───────────── */
const BLANK_ROWS = 17;

/** ใบเปล่า: เค้าโครงเดียวกับหน้า "รายละเอียดต่อท้าย" แต่เว้นช่องรายการไว้ (แถวสูงขึ้นพอเขียนมือ) เติมเฉพาะโครงการ/งาน (ไม่มีเลขที่คำขอ/แผ่นที่) — หมายเหตุเลือกใส่ได้ตามใบ */
function buildBlankDetailSheets(work: string, _docNo: string, sheets: number, noteSheets: NoteSheets = "all"): string {
  const n = Math.max(0, Math.min(10, Math.floor(Number(sheets) || 0)));
  const blankRow = `<tr style="height:10.5mm">${"<td>&nbsp;</td>".repeat(6)}</tr>`;
  const hasNote = (i: number) => noteSheets === "all" || noteSheets.includes(i + 1);
  return Array.from({ length: n }, (_, i) => `
<section class="page flow blank">
  <h2 class="t" style="font-size:16pt;white-space:nowrap">รายละเอียดต่อท้ายใบอนุมัติใช้เงินตามแผนปฏิบัติราชการ</h2>
  <div class="row" style="font-size:16pt"><span>ตามโครงการ/งาน</span><span class="grow">${esc(work)}</span></div>
  <table class="grid" style="margin-top:3mm">
    <colgroup><col style="width:11mm"/><col style="width:60mm"/><col style="width:26mm"/><col style="width:23mm"/><col style="width:26mm"/><col style="width:28mm"/></colgroup>
    <thead><tr><th style="height:14mm">ที่</th><th>รายการ</th><th>รหัสสินค้า</th><th>จำนวน<br/>(หน่วย)</th><th>ราคา/หน่วย</th><th>จำนวนเงิน</th></tr></thead>
    <tbody>${blankRow.repeat(BLANK_ROWS)}
      <tr><td colspan="5" class="c b">รวม</td><td>&nbsp;</td></tr>
    </tbody>
  </table>
  <div class="row" style="margin-top:3mm"><span>รวมเป็นเงินทั้งสิ้น</span><span class="grow"></span><span>บาท (ตัวอักษร)</span></div>
  ${hasNote(i) ? `<p class="note">หมายเหตุ ใช้ตารางนี้แนบกับแบบบันทึกข้อความขออนุมัติใช้เงินตามแผนปฏิบัติราชการ</p>` : ""}
</section>`).join("");
}

const docBase = () =>
  `<base href="${esc(typeof location !== "undefined" ? location.origin + "/" : "/")}"/>`;

/** เอกสาร HTML ของใบรายละเอียดต่อท้ายเปล่าล้วนๆ (ใช้พิมพ์จากหน้าโครงการ ก่อนมีคำขอ) */
export function buildBlankDetailHtml({
  work,
  docNo = "",
  sheets = 1,
  noteSheets = "all",
}: {
  work: string;
  docNo?: string;
  sheets?: number;
  noteSheets?: NoteSheets;
}): string {
  return thaiDigitsInHtml(`<!doctype html><html lang="th"><head><meta charset="utf-8"/>${docBase()}<title>ใบรายละเอียดต่อท้าย (เปล่า)</title><style>${CSS}</style></head><body>${buildBlankDetailSheets(work, docNo, sheets, noteSheets)}</body></html>`);
}

/** สั่งพิมพ์ใบรายละเอียดต่อท้ายเปล่าทันที ผ่าน iframe ซ่อน (ไม่พึ่งป๊อปอัป) */
export function printBlankDetail(work: string, docNo = "", sheets = 1, noteSheets: NoteSheets = "all") {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = buildBlankDetailHtml({ work, docNo, sheets, noteSheets });
  frame.onload = async () => {
    const w = frame.contentWindow;
    if (!w) return;
    try { await w.document.fonts.ready; } catch { /* ignore */ }
    w.focus();
    w.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.appendChild(frame);
}


const thaiLong = (iso: string | null | undefined) => {
  const d = thaiDateParts(iso);
  return d.day ? `${d.day} ${d.month} ${d.year}` : "";
};

const WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const dayName = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? WEEKDAYS[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()] ?? "" : "";
};
/** วันที่ในใบรับรองแทนใบเสร็จ: วันที่กลับถึง + 1 วัน แล้วถ้าตรงวันเสาร์/อาทิตย์ให้เลื่อนไปเป็นวันจันทร์ (วันทำการ) — คืนค่า YYYY-MM-DD */
function certDateFrom(returnIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(returnIso ?? "");
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** "ในวันศุกร์ ที่ 20 มีนาคม 2569" (หลายวัน: "ตั้งแต่วัน... ที่ ... ถึงวัน... ที่ ...") */
function tripWhen(trip: RequestTrip): string {
  const span = tripSpan(trip);
  const a = thaiLong(span.start_date);
  if (!a) return "";
  const b = span.end_date && span.end_date !== span.start_date ? thaiLong(span.end_date) : "";
  return b
    ? `ตั้งแต่วัน${dayName(span.start_date)} ที่ ${a} ถึงวัน${dayName(span.end_date)} ที่ ${b}`
    : `ในวัน${dayName(span.start_date)} ที่ ${a}`;
}
/** ยังไม่ได้เพิ่มผู้เดินทาง: ใช้ผู้รับผิดชอบเป็นผู้ขอชั่วคราว เพื่อให้บันทึกข้อความและใบเบิกยังออกครบชุด */
const withRequester = (draft: RequestDraft) =>
  draft.travelers.length
    ? draft.travelers
    : [{ name: draft.responsible_name ?? "", position: "", days: "1", allowance: "", lodging: "", transport: "", other: "", note: "" }];

const cb = (on: boolean) => `<i class="cb${on ? " on" : ""}"></i>`;

/** ชุดฟอร์มเบิกค่าใช้จ่ายเดินทางไปราชการ: ใบเบิก (แบบ 8708 ส่วนที่ 1) · หลักฐานการจ่ายเงิน (ส่วนที่ 2) · ใบรับรองแทนใบเสร็จ (บก 111) */
function buildTravelForms(draft: RequestDraft, amountTxtFallback: number): string {
  const list = withRequester(draft);
  const trip = getTrip(list);
  const first = list[0]!;
  const others = list.slice(1).map((t) => t.name).filter(Boolean);
  const claimDate = thaiLong(trip.claim_date || draft.doc_date);
  const dur = tripDuration(trip);
  const days = (t: { days: string }) => Math.max(1, num(t.days));

  const allowSum = list.reduce((a, t) => a + num(t.allowance) * days(t), 0);
  const lodgeSum = list.reduce((a, t) => a + num(t.lodging), 0);
  const transSum = list.reduce((a, t) => a + num(t.transport), 0);
  const otherSum = list.reduce((a, t) => a + num(t.other), 0);
  const total = list.reduce((a, t) => a + travelerTotal(t), 0) || amountTxtFallback;
  const allowDays = allowSum > 0 ? list.reduce((a, t) => a + (num(t.allowance) > 0 ? days(t) : 0), 0) : 0;
  const lodgeDays = lodgeSum > 0 ? list.reduce((a, t) => a + (num(t.lodging) > 0 ? days(t) : 0), 0) : 0;
  const m = (n: number) => (n > 0 ? fmt(n) : "");
  const purpose = trip.purpose || draft.activity_name || draft.purpose || "";
  const venue = trip.venue;
  const single = list.length === 1;
  const sigName = esc(first.name);
  const sigPos = esc(first.position);
  const DIRECTOR = "นายธนภูมิ ต๊ะสินธุ";
  const PAYER = "ว่าที่ร้อยตรีหญิง อันธิกา ตาเจริญเมือง";

  const sel = (on: boolean) => (on ? cb(true) : `<i class="rb"></i>`);
  const money = (v: string) => fill(v, 24);
  const legs = activeLegs(trip);
  const multiLeg = legs.length > 1;
  /* แต่ละรอบ: ออกเดินทางจาก... / กลับถึง... (มากกว่า 1 รอบ = ใส่ "ครั้งที่ n" นำหน้า และคำว่า "รวม" ไว้ท้ายรอบสุดท้าย) */
  const legsHtml = legs
    .map((l, i) => {
      const tag = multiLeg ? `<p style="margin-top:.5mm"><b>ครั้งที่ ${i + 1}</b></p>` : "";
      const lead = i === 0 ? "โดยออกเดินทางจาก" : "ออกเดินทางจาก";
      const tail = i === legs.length - 1 ? " รวม" : "";
      return `${tag}<p>${lead} ${sel(l.depart_from === "บ้านพัก")} บ้านพัก ${sel(l.depart_from === "สำนักงาน")} สำนักงาน ${sel(false)} ประเทศไทย ตั้งแต่วันที่ ${fill(thaiLong(l.start_date), 30)} เวลา ${fill(l.start_time, 14)} น.</p>
    <p>และกลับถึง ${sel(l.return_to === "บ้านพัก")} บ้านพัก ${sel(l.return_to === "สำนักงาน")} สำนักงาน ${sel(false)} ประเทศไทย วันที่ ${fill(thaiLong(l.end_date), 30)} เวลา ${fill(l.end_time, 14)} น.${tail}</p>`;
    })
    .join("\n    ");

  /* หน้า 1: ใบเบิกค่าใช้จ่ายในการเดินทางไปราชการ (แบบ 8708 ส่วนที่ 1) */
  const pA = `
<section class="page tf"><div class="fit">
  <div class="tr"><div class="l">
      <div>สัญญาเงินยืมเลขที่ ${fill(trip.loan_no, 44)} วันที่ ${fill(thaiLong(trip.loan_date), 36)}</div>
      <div>ชื่อผู้ยืม ${fill("", 44)} จำนวนเงิน ${fill("", 34)} บาท</div>
    </div>
    <div class="r2"><div>ส่วนที่ 1</div><div>แบบ 8708</div></div></div>
  <h2 class="t" style="margin:2mm 0 4mm">ใบเบิกค่าใช้จ่ายในการเดินทางไปราชการ</h2>
  <div style="margin-left:56%">
    <div>ที่ทำการ ${fill("โรงเรียนบ้านดอนมูล", 54)}</div>
    <div>วันที่ ${fill(claimDate, 54)}</div>
  </div>
  <p style="margin-top:2mm"><b>เรื่อง</b>&nbsp;&nbsp; ขออนุมัติเบิกค่าใช้จ่ายในการเดินทางไปราชการ</p>
  <p><b>เรียน</b>&nbsp;&nbsp;&nbsp; ผู้อำนวยการโรงเรียนบ้านดอนมูล</p>
  <div style="margin-top:1mm">
    <p class="ind" style="text-indent:22mm">ตามคำสั่ง/บันทึก ที่ ${fill(trip.order_no, 40)} ลงวันที่ ${fill(thaiLong(trip.order_date), 38)} ได้เชิญ</p>
    <p>ข้าพเจ้า ( ${fill(first.name, 44)} ตำแหน่ง ${fill(first.position, 50)} )</p>
    <div class="row"><span>พร้อมด้วย</span>${gw(esc(others.length ? others.join(", ") : "-"))}</div>
    <p>เดินทางไปปฏิบัติราชการเพื่อ <span class="u">${esc([purpose, venue, tripWhen(trip)].filter(Boolean).join(" ")) || "&nbsp;"}</span> เป็นต้นไป</p>
    ${legsHtml}
    <p>เวลาไปราชการครั้งนี้ ${fill(dur && dur.days > 0 ? String(dur.days) : "", 14)} วัน ${fill(dur ? String(dur.hours) : "", 14)} ชั่วโมง</p>
    <div class="row"><span>หมายเหตุ</span>${gw(esc(trip.remark))}</div>
    <p style="margin-top:2mm;padding-left:30mm">ข้าพเจ้าขอเบิกค่าใช้จ่ายในการเดินทางไปราชการสำหรับ ${sel(single)} ข้าพเจ้า ${sel(!single)} คณะเดินทาง ดังนี้</p>
    <div class="cl"><span>ค่าเบี้ยเลี้ยงเดินทางประเภท</span>${fill(trip.allowance_class, 14)}<span class="sp"></span><span>จำนวน</span>${fill(allowDays ? String(allowDays) : "", 20)}<span>วัน รวม</span>${money(m(allowSum))}<span>บาท</span></div>
    <div class="cl"><span>ค่าเช่าที่พักประเภท</span>${fill(trip.lodging_class, 14)}<span class="sp"></span><span>จำนวน</span>${fill(lodgeDays ? String(lodgeDays) : "", 20)}<span>วัน รวม</span>${money(m(lodgeSum))}<span>บาท</span></div>
    <div class="cl"><span>ค่าพาหนะ</span>${gw(esc(trip.transport_desc))}<span>รวม</span>${money(m(transSum))}<span>บาท</span></div>
    <div class="cl"><span>ค่าใช้จ่ายอื่น</span>${gw(esc(trip.other_desc))}<span>รวม</span>${money(m(otherSum))}<span>บาท</span></div>
    <p style="padding-left:10mm;margin-top:1mm">รวมเงินทั้งสิ้น ${fill(m(total), 28)} บาท จำนวนเงิน (ตัวอักษร) ${fill(thaiBahtText(total), 44)}</p>
    <p class="ind" style="margin-top:6mm;text-indent:14mm">ข้าพเจ้าขอรับรองว่ารายการที่กล่าวมาข้างต้นเป็นความจริง และหลักฐานการจ่ายที่ส่งมาด้วย จำนวน ${fill(trip.receipt_count, 14)} ฉบับ รวมทั้งจำนวนเงินที่ขอเบิกถูกต้องตามกฎหมายทุกประการ</p>
  </div>
  <div class="sig" style="width:50%;margin:16mm 0 0 auto">
    ${sigLine({ fillMm: 50, suffix: "ผู้ขอรับเงิน", name: `( ${fill(first.name, 40)} )` })}
    <p>ตำแหน่ง ${fill(first.position, 44)}</p>
  </div>
</div></section>`;

  /* หน้า 2: ความเห็น/อนุมัติ · รับเงิน-จ่ายเงิน · หมายเหตุ · คำชี้แจง */
  const noteLines = Array.from({ length: 7 }, () => `<div class="row" style="margin-top:2.2mm"><span class="grow">&nbsp;</span></div>`).join("");
  const pA2 = `
<section class="page tf"><div class="fit">
  <p class="c">2</p>
  <table class="ap" style="margin-top:2mm">
    <colgroup><col style="width:50%"/><col style="width:50%"/></colgroup>
    <tr><td>
        <p class="ck">${cb(false)}<span>ได้ตรวจสอบหลักฐานการเบิกจ่ายเงินที่แนบถูกต้องแล้ว</span></p>
        <p class="ck">${cb(false)}<span>เห็นควรอนุมัติให้เบิกจ่ายได้</span></p>
        ${sigLine({ fillMm: 62, name: `( ${DIRECTOR} )`, align: "start", mt: "6mm" })}
        <p>ตำแหน่ง <span class="u">ผู้อำนวยการโรงเรียนบ้านดอนมูล</span></p>
        <p>วันที่ ${fill(claimDate, 52)}</p>
      </td><td>
        <p class="ck">${cb(false)}<span>อนุมัติให้จ่ายได้</span></p>
        ${sigLine({ fillMm: 62, name: `( ${DIRECTOR} )`, align: "start", mt: "12mm" })}
        <p>ตำแหน่ง <span class="u">ผู้อำนวยการโรงเรียนบ้านดอนมูล</span></p>
        <p>วันที่ ${fill(claimDate, 52)}</p>
    </td></tr>
  </table>
  <p style="margin-top:6mm;padding-left:4mm">ได้รับเงินค่าใช้จ่ายในการเดินทางไปราชการ จำนวน ${fill(m(total), 28)} บาท ( ${fill(thaiBahtText(total), 36)} ) ไว้เป็นการถูกต้องแล้ว</p>
  <div style="display:flex;margin-top:6mm">
    <div style="flex:1;text-align:center">
      ${sigLine({ fillMm: 50, suffix: "ผู้รับเงิน", name: `( ${esc(first.name)} )` })}
      <p>ตำแหน่ง <span class="u">${esc(first.position) || "&nbsp;"}</span></p>
      <p>วันที่ ${fill(thaiLong(trip.pay_date), 40)}</p>
    </div>
    <div style="flex:1;text-align:center">
      ${sigLine({ fillMm: 50, suffix: "ผู้จ่ายเงิน", name: `( ${PAYER} )` })}
      <p>ตำแหน่ง ครูการเงิน</p>
      <p>วันที่ ${fill(thaiLong(trip.pay_date), 40)}</p>
    </div>
  </div>
  <p style="margin-top:1mm">จากเงินยืมตามสัญญาเลขที่ ${fill(trip.loan_no, 70)} วันที่ ${fill(thaiLong(trip.loan_date), 50)}</p>
  <div style="border-top:1px solid #000;margin-top:1mm"></div>
  <div class="row" style="margin-top:1mm"><b>หมายเหตุ</b><span class="grow">&nbsp;</span></div>
  ${noteLines}
  <p class="note" style="margin-top:3mm;font-size:14pt;text-indent:6mm">คำชี้แจง &nbsp;1.กรณีเดินทางเป็นหมู่คณะและจัดทำใบเบิกค่าใช้จ่ายรวมฉบับเดียวกัน หากระยะเวลาในการเริ่มต้นและสิ้นสุดการเดินทางของแต่ละบุคคลแตกต่างกัน ให้แสดงรายละเอียดของวันเวลาที่แตกต่างกันของบุคคลนั้นในช่องหมายเหตุ</p>
  <p class="note" style="margin-top:0;font-size:14pt;text-indent:14mm">2.กรณียื่นขอเบิกค่าใช้จ่ายรายบุคคล ให้ผู้ขอรับเงินเป็นผู้ลงลายมือชื่อผู้รับเงินและวันเดือนปีที่รับเงิน กรณีที่มีการยืมเงินให้ระบุวันที่ที่ได้รับเงินยืม เลขที่สัญญายืมและวันที่อนุมัติเงินยืมด้วย</p>
  <p class="note" style="margin-top:0;font-size:14pt;text-indent:14mm">3.กรณีที่ยื่นขอเบิกค่าใช้จ่ายรวมเป็นหมู่คณะ ผู้ขอรับเงินมิต้องลงลายมือชื่อในช่องผู้รับเงิน ทั้งนี้ ให้ผู้มีสิทธิแต่ละคนลงลายมือชื่อผู้รับเงินในหลักฐานการจ่ายเงิน (<b>ส่วนที่ 2</b>)</p>
</div></section>`;

  /* หน้า 3 (แนวนอน): หลักฐานการจ่ายเงิน (แบบ 8708 ส่วนที่ 2) */
  const rows: string[] = list.map((t, i) => {
    const d = days(t);
    const remark = [t.note, num(t.allowance) > 0 ? `เบี้ยเลี้ยง ${f0(num(t.allowance))} บ./วัน × ${d} วัน` : ""].filter(Boolean).join(" ");
    return `<tr><td class="c">${i + 1}</td><td>${esc(t.name)}</td><td class="c">${esc(t.position)}</td>
      <td class="r">${f0(num(t.allowance) * d)}</td><td class="r">${f0(num(t.lodging))}</td><td class="r">${f0(num(t.transport))}</td>
      <td class="r">${f0(num(t.other))}</td><td class="r">${f0(travelerTotal(t))}</td><td>&nbsp;</td>
      <td class="c">${esc(thaiLong(trip.pay_date))}</td><td>${esc(remark)}</td></tr>`;
  });
  for (let k = list.length; k < 5; k++) rows.push(`<tr>${"<td>&nbsp;</td>".repeat(11)}</tr>`);

  const pB = `
<section class="page land tf"><div class="fit">
  <h2 class="t" style="margin:0 0 1mm;font-size:16pt">หลักฐานการจ่ายเงินค่าใช้จ่ายในการเดินทางไปราชการ</h2>
  <div class="tr"><div class="l">ส่วนที่ 2</div><div></div></div>
  <div class="tr"><div></div><div>ชื่อส่วนราชการ ${fill("โรงเรียนบ้านดอนมูล", 62)} จังหวัด ${fill("ลำพูน", 36)}</div><div style="width:30mm;text-align:right;white-space:nowrap">แบบ 8708</div></div>
  <p>ประกอบใบเบิกจ่ายค่าใช้จ่ายในการเดินทางของ ${fill(first.name, 50)} ลงวันที่ ${fill(claimDate, 40)}</p>
  <table class="grid" style="margin-top:1mm;font-size:14pt">
    <colgroup><col style="width:13mm"/><col style="width:38mm"/><col style="width:30mm"/><col style="width:22mm"/><col style="width:22mm"/><col style="width:24mm"/><col style="width:22mm"/><col style="width:24mm"/><col style="width:30mm"/><col style="width:25mm"/><col style="width:19mm"/></colgroup>
    <thead>
      <tr><th rowspan="2" style="height:20mm">ลำดับ<br/>ที่</th><th rowspan="2">ชื่อ</th><th rowspan="2">ตำแหน่ง</th><th colspan="4">ค่าใช้จ่าย</th><th rowspan="2">รวม</th><th rowspan="2">ลายมือชื่อ<br/>ผู้รับเงิน</th><th rowspan="2">วัน เดือน<br/>ปี ที่รับเงิน</th><th rowspan="2">หมายเหตุ</th></tr>
      <tr><th style="height:12mm">ค่าเบี้ย<br/>เลี้ยง</th><th>ค่าเช่าที่<br/>พัก</th><th>ค่า<br/>ยานพาหนะ</th><th>ค่าใช้จ่าย<br/>อื่น</th></tr>
    </thead>
    <tbody>${rows.join("")}
      <tr><td colspan="3" class="c" style="height:14mm">รวมเงิน</td><td class="r">${f0(allowSum)}</td><td class="r">${f0(lodgeSum)}</td><td class="r">${f0(transSum)}</td><td class="r">${f0(otherSum)}</td><td class="r">${f0(total)}</td><td colspan="3" style="vertical-align:top">ตามสัญญาเงินยืมเลขที่ ${esc(trip.loan_no)}<br/>วันที่ ${esc(thaiLong(trip.loan_date))}</td></tr>
    </tbody>
  </table>
  <div style="display:flex;justify-content:space-between;margin-top:4mm;gap:6mm">
    <div style="flex:1">
      <p>จำนวนเงินรวมทั้งสิ้น (ตัวอักษร) ${fill(thaiBahtText(total), 70)}</p>
      <p class="note" style="margin-top:3mm;font-size:14pt"><u>คำชี้แจง</u> 1. ค่าเบี้ยเลี้ยงและค่าเช่าที่พักให้ระบุอัตราวันละและจำนวนวันที่ขอเบิกของแต่ละบุคคลในช่องหมายเหตุ<br/>
      <span style="padding-left:14mm">2. ให้ผู้มีสิทธิแต่ละคนเป็นผู้ลงลายมือชื่อผู้รับเงินและวันเดือนปีที่ได้รับเงิน กรณีเป็นการรับจากเงินยืม</span><br/>
      <span style="padding-left:20mm">ให้ระบุวันที่ที่ได้รับจากเงินยืม</span><br/>
      <span style="padding-left:14mm">3. ผู้จ่ายเงินหมายถึงผู้ที่ขอยืมเงินจากทางราชการ และจ่ายเงินยืมนั้นให้แก่ผู้เดินทางแต่ละคน เป็นผู้ลงลายมือชื่อผู้จ่ายเงิน</span></p>
    </div>
    <div style="width:100mm;text-align:center">
      ${sigLine({ fillMm: 46, suffix: "ผู้จ่ายเงิน", name: `( ${PAYER} )` })}
      <p>ตำแหน่ง ครูการเงิน</p>
      <p>วันที่ ${fill(thaiLong(trip.pay_date), 40)}</p>
    </div>
  </div>
</div></section>`;

  const certAmount = transSum + otherSum;
  const certDetail =
    trip.cert_detail.trim() ||
    [purpose && `ร่วม${purpose}`, venue, trip.transport_desc, trip.other_desc].filter(Boolean).join("\n");
  const certRows = [
    `<tr><td class="c">${esc(thaiLong(trip.cert_date || certDateFrom(tripSpan(trip).end_date || tripSpan(trip).start_date)))}</td><td style="white-space:pre-line">${esc(certDetail)}</td><td class="r" style="vertical-align:top">${f0(certAmount)}</td><td>&nbsp;</td></tr>`,
  ];
  for (let k = 0; k < 6; k++) certRows.push(`<tr>${"<td>&nbsp;</td>".repeat(4)}</tr>`);

  const pC = `
<section class="page flow">
  <div class="tr"><div></div><div class="r2">แบบ บก 111</div></div>
  <h2 class="t" style="margin:0">ใบรับรองแทนใบเสร็จรับเงิน</h2>
  <p class="c">ส่วนราชการ สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน</p>
  <table class="grid" style="margin-top:3mm">
    <colgroup><col style="width:28mm"/><col style="width:90mm"/><col style="width:28mm"/><col style="width:27mm"/></colgroup>
    <thead><tr><th style="height:10mm">วัน เดือน ปี</th><th>รายละเอียดรายจ่าย</th><th>จำนวนเงิน</th><th>หมายเหตุ</th></tr></thead>
    <tbody>${certRows.join("")}
      <tr><td colspan="2" class="c b">รวมทั้งสิ้น ${certAmount > 0 ? `( ${esc(thaiBahtText(certAmount))} )` : ""}</td><td class="r b">${f0(certAmount)}</td><td>&nbsp;</td></tr>
    </tbody>
  </table>
  <p class="ind" style="margin-top:4mm">ข้าพเจ้า ${esc(first.name)} ตำแหน่ง ${esc(first.position)} ขอรับรองว่า รายจ่ายข้างต้นนี้ ไม่อาจเรียกใบเสร็จรับเงิน จากผู้รับได้ และข้าพเจ้าได้จ่ายไปในงานของราชการโดยแท้จริง</p>
  <div class="sig" style="margin-top:8mm;display:grid;grid-template-columns:auto 50mm;justify-content:center;column-gap:2mm">
    <span>(ลงชื่อ)</span>${fill("", 50)}
    <span></span><span style="display:flex;justify-content:center;white-space:nowrap">( ${sigName} )</span>
  </div>
</section>`;

  return pA + pA2 + pB + pC;
}

/** บันทึกข้อความขออนุมัติเบิกค่าใช้จ่ายในการเดินทาง (ใช้เมื่อประเภท = ไปราชการ แทนบันทึกขอใช้งบ) */
function buildTravelMemo(draft: RequestDraft): string {
  const d = thaiDateParts(draft.doc_date);
  const trip = getTrip(draft.travelers);
  const first = withRequester(draft)[0];
  const name = first?.name ?? "";
  const pos = first?.position ?? "";
  const purpose = trip.purpose || draft.activity_name || draft.purpose || "";
  const where = [trip.venue, tripWhen(trip)].filter(Boolean).join(" ");
  const plate = trip.car_plate.trim() || "..............................";
  const reason =
    trip.memo_reason.trim() ||
    `เนื่องจากการเดินทางโรงเรียนบ้านดอนมูลไปยังสถานที่จัดกิจกรรมไม่มีรถยนต์โดยสารที่เริ่มต้นถึงปลายทางโดยตรง ต้องไปต่อรถที่อำเภอลี้ ทำให้ล่าช้าและอาจจะไม่สามารถเข้าร่วมได้ทันตามเวลาที่กำหนด ข้าพเจ้าจึงขออนุญาตนำรถยนต์ส่วนตัว ป้ายทะเบียน ${plate} เป็นพาหนะเดินทางไปเข้าร่วมตามที่กล่าวข้างต้น และขออนุมัติเบิกค่าชดเชยน้ำมันตามระเบียบของทางราชการ`;
  return `
<section class="page"><div class="fit">
  <div class="head"><img src="${GARUDA_DATA_URI}" alt=""/><h1>บันทึกข้อความ</h1></div>
  <p><b>ส่วนราชการ</b> โรงเรียนบ้านดอนมูล</p>
  <div class="row"><b>ที่</b><span class="grow" style="max-width:78mm">${esc(draft.doc_no)}</span>
    <b>วันที่</b><span class="grow" style="max-width:14mm;text-align:center">${esc(d.day)}</span>
    <b>เดือน</b><span class="grow" style="max-width:34mm;text-align:center">${esc(d.month)}</span>
    <b>พ.ศ.</b><span class="grow" style="max-width:20mm;text-align:center">${esc(d.year)}</span></div>
  <p class="subj"><b>เรื่อง</b> ขออนุมัติเบิกค่าใช้จ่ายในการเดินทาง</p>
  <p style="margin-top:3mm"><b>เรียน</b> ผู้อำนวยการโรงเรียนบ้านดอนมูล</p>
  <div class="body" style="margin-top:2mm">
    <p class="ind">ตามที่${esc(trip.inviter)} ได้แจ้งให้ข้าพเจ้าเข้าร่วม${esc(purpose)} ${esc(where)} นั้น</p>
    <p class="ind" style="margin-top:1mm">${esc(reason)}</p>
    <p class="ind" style="margin-top:9mm">จึงเรียนมาเพื่อพิจารณาอนุมัติ</p>
  </div>
  ${sigStack([`<div style="text-align:left">ลงชื่อ</div>`, `<div style="margin-top:8mm">( ${esc(name) || "&nbsp;"} )</div>`, `ตำแหน่ง ${esc(pos)}`], { mt: "14mm" })}
  <p style="margin-top:12mm">ความเห็นของผู้บังคับบัญชา</p>
  <div class="row" style="margin-top:1mm"><span class="grow">&nbsp;</span></div>
  <div class="row" style="margin-top:2mm"><span class="grow">&nbsp;</span></div>
  ${sigStack(["( นายธนภูมิ ต๊ะสินธุ )", "ตำแหน่ง ผู้อำนวยการโรงเรียนบ้านดอนมูล"], { mt: "18mm" })}
</div></section>`;
}

export function buildMemoHtml({
  draft,
  amount,
  remainingAfter,
  isTravel,
  showItems,
  blankSheets = 0,
  blankNoteSheets = "all",
}: MemoData): string {
  const d = thaiDateParts(draft.doc_date);
  const allocated = num(draft.allocated_amount);
  const used = num(draft.used_amount);
  const amountTxt = amount > 0 ? fmt(amount) : "";
  const items = draft.items;
  const itemsSum = items.reduce((s, i) => s + itemTotal(i), 0);
  const travelers = draft.travelers;
  const travelSum = travelers.reduce((s, t) => s + travelerTotal(t), 0);
  const work = draft.activity_name || draft.project_name || "";

  const page1 = `
<section class="page"><div class="fit">
  <div class="head"><img src="${GARUDA_DATA_URI}" alt=""/><h1>บันทึกข้อความ</h1></div>
  <p><b>ส่วนราชการ</b> โรงเรียนบ้านดอนมูล อำเภอทุ่งหัวช้าง จังหวัดลำพูน สพป.ลำพูนเขต 2</p>
  <div class="row"><b>ที่</b><span class="grow" style="max-width:78mm">${esc(draft.doc_no)}</span>
    <b>วันที่</b><span class="grow" style="max-width:14mm;text-align:center">${esc(d.day)}</span>
    <b>เดือน</b><span class="grow" style="max-width:34mm;text-align:center">${esc(d.month)}</span>
    <b>พ.ศ.</b><span class="grow" style="max-width:20mm;text-align:center">${esc(d.year)}</span></div>
  <p class="subj"><b>เรื่อง</b> ขออนุมัติใช้เงินตามแผนปฏิบัติราชการ</p>
  <p style="margin-top:3mm"><b>เรียน</b> ผู้อำนวยการโรงเรียนบ้านดอนมูล</p>
  <div class="body" style="margin-top:2mm">
    <p class="ind">ด้วย ฝ่าย/กลุ่มสาระการเรียนรู้/กลุ่มงาน ${fillFlow(draft.group_name, 40)} มีความประสงค์ใช้เงินใน${projWord(draft.project_name)}
      ${fillFlow(draft.project_name, 40)} เพื่อ ${esc(draft.request_type)} ${fillFlow(draft.purpose, 40)}
      เป็นจำนวนเงิน ${fill(amountTxt, 26)} บาท ${fillFlow(thaiBahtText(amount), 50)} (ตัวอักษร)
      โดยใช้งบประมาณตาม${projWord(draft.project_name)} ${fillFlow(draft.project_name, 50)}</p>
    <p>ชื่อกิจกรรมการใช้จ่ายงบประมาณ ${fillFlow(draft.activity_name, 90)}</p>
    <p>ซึ่งโครงการดังกล่าวได้รับจัดสรรงบประมาณ จำนวน ${fill(allocated > 0 ? fmt(allocated) : "", 44)} บาท</p>
    <p class="ind" style="margin-top:3mm">จึงเรียนมาเพื่อโปรดพิจารณา</p>
  </div>
  <div class="sig">
    ${sigLine({ fillMm: 44, suffix: "ผู้รับผิดชอบโครงการ", name: `( ${fill(resolveStaffName(draft.responsible_name), 42)} )`, gap: "1.8mm", align: "start" })}
    <p>วันที่${fill(d.day, 10)} / ${fill(d.month, 22)} / ${fill(d.year, 14)}</p>
  </div>
  <table class="boxes">
    <colgroup><col style="width:50%"/><col style="width:50%"/></colgroup>
    <tr>
      <td style="height:56mm">
        <div class="h"><span>ความเห็นของหัวหน้างานพัสดุ</span><span>①</span></div>
        <p>${radio()} เห็นควรดำเนินการได้</p>
        <p>${radio()} อื่นๆ ${fill("", 40)}</p>
        ${sigLine({ fillMm: 36, name: "(นางณัฐวรรณ ชัยนำ)", mt: "9mm", gap: "1.8mm" })}
        <p class="c">หัวหน้าเจ้าหน้าที่พัสดุ</p>
        <p class="c">......../............/........</p>
      </td>
      <td>
        <div class="h"><span>ความเห็นของหัวหน้างานวางแผนและพัฒนา</span><span>②</span></div>
        <p>ตรวจสอบโครงการ / งานแล้ว ${radio(true)} มีโครงการ</p>
        <p>${radio()} ไม่มีโครงการ *ประเภทเงิน ${fill(draft.fund_type, 24)}</p>
        <p>ยอดเงินของฝ่าย/กลุ่มสาระฯ/งานที่ได้รับจัดสรร ${fill(fmt(allocated), 28)} บาท</p>
        <p>ใช้ไปแล้ว ${fill(fmt(used), 40)} บาท</p>
        <p>ใช้ในครั้งนี้ ${fill(amountTxt, 40)} บาท</p>
        <p>คงเหลือ ${fill(fmt(remainingAfter), 40)} บาท</p>
        ${sigLine({ fillMm: 36, name: "(นายฐปนนท์ สีวิจี๋)", mt: "2mm", gap: "1.8mm" })}
        <p class="c">......../............/........</p>
      </td>
    </tr>
    <tr>
      <td style="height:42mm">
        <div class="h"><span>ความเห็นของงานการเงิน</span><span>③</span></div>
        <p>${radio()} เห็นควรดำเนินการได้</p>
        <p>${radio()} อื่นๆ ${fill("", 40)}</p>
        ${sigLine({ fillMm: 36, name: "(ว่าที่ร้อยตรีหญิงอันธิกา ตาเจริญเมือง)", mt: "3mm", gap: "1.8mm" })}
        <p class="c">หัวหน้างานการเงิน</p>
        <p class="c">......../............/........</p>
      </td>
      <td>
        <div class="h"><span>ความเห็นของผู้อำนวยการโรงเรียน</span><span>④</span></div>
        <p>${fill("", 72)}</p>
        <p>${fill("", 72)}</p>
        ${sigLine({ fillMm: 36, name: "(นายธนภูมิ ต๊ะสินธุ)", mt: "6mm", gap: "1.8mm" })}
        <p class="c">ผู้อำนวยการโรงเรียนบ้านดอนมูล</p>
        <p class="c">......../............/........</p>
      </td>
    </tr>
  </table>
</div></section>`;

  const itemRows = (() => {
    const rows: string[] = [];
    items.forEach((it, i) => {
      rows.push(`<tr><td class="c">${i + 1}</td><td>${esc(it.name)}</td><td class="c">${esc(it.code)}</td>
        <td class="r">${esc(it.qty)}</td><td class="r">${fmt(num(it.unit_price))}</td><td class="r">${fmt(itemTotal(it))}</td></tr>`);
      // รายการย่อย: นำหน้าด้วย "-" (ยอดรวมของรายการย่อยตรงกับรายการหลัก จึงไม่ถูกนับซ้ำในยอดรวม)
      for (const sub of filledSubs(it)) {
        rows.push(`<tr><td>&nbsp;</td><td style="padding-left:5mm">- ${esc(subLabel(sub))}</td><td>&nbsp;</td>
          <td class="r">${esc(sub.qty)}</td><td class="r">${fmt(num(sub.unit_price))}</td><td class="r">${fmt(subTotal(sub))}</td></tr>`);
      }
    });
    for (let k = rows.length; k < 14; k++) rows.push(`<tr>${"<td>&nbsp;</td>".repeat(6)}</tr>`);
    return rows.join("");
  })();

  const page2 = showItems
    ? `
<section class="page flow fitp"><div class="fit">
  <h2 class="t" style="font-size:16pt;white-space:nowrap">รายละเอียดต่อท้ายใบอนุมัติใช้เงินตามแผนปฏิบัติราชการ</h2>
  <div class="row" style="font-size:16pt"><span>ตามโครงการ/งาน</span><span class="grow">${esc(work)}</span></div>
  <table class="grid" style="margin-top:3mm">
    <colgroup><col style="width:11mm"/><col style="width:60mm"/><col style="width:26mm"/><col style="width:23mm"/><col style="width:26mm"/><col style="width:28mm"/></colgroup>
    <thead><tr><th style="height:14mm">ที่</th><th>รายการ</th><th>รหัสสินค้า</th><th>จำนวน<br/>(หน่วย)</th><th>ราคา/หน่วย</th><th>จำนวนเงิน</th></tr></thead>
    <tbody>${itemRows}
      <tr><td colspan="5" class="c b">รวม</td><td class="r b">${itemsSum > 0 ? fmt(itemsSum) : "&nbsp;"}</td></tr>
    </tbody>
  </table>
  <div class="row" style="margin-top:3mm"><span>รวมเป็นเงินทั้งสิ้น</span><span class="grow">${itemsSum > 0 ? esc(thaiBahtText(itemsSum)) : ""}</span><span>บาท (ตัวอักษร)</span></div>
  <p class="note">หมายเหตุ ใช้ตารางนี้แนบกับแบบบันทึกข้อความขออนุมัติใช้เงินตามแผนปฏิบัติราชการ</p>
</div></section>`
    : "";

  const travelRows = (() => {
    const rows: string[] = travelers.map((t, i) => {
      const days = Math.max(1, num(t.days));
      return `<tr><td class="c">${i + 1}</td><td>${esc(t.name)}</td><td>${esc(t.position)}</td><td class="r">${days}</td>
        <td class="r">${f0(num(t.allowance) * days)}</td><td class="r">${f0(num(t.lodging))}</td><td class="r">${f0(num(t.transport))}</td>
        <td class="r">${f0(num(t.other))}</td><td class="r">${f0(travelerTotal(t))}</td><td>${esc(t.note)}</td></tr>`;
    });
    for (let k = travelers.length; k < 9; k++) rows.push(`<tr>${"<td>&nbsp;</td>".repeat(10)}</tr>`);
    return rows.join("");
  })();

  const page3 = isTravel
    ? `
<section class="page flow fitp"><div class="fit">
  <h2 class="t">ตารางรายการเบิกค่าใช้จ่ายในการไปราชการ</h2>
  <table class="grid" style="font-size:14pt">
    <colgroup><col style="width:8mm"/><col style="width:28mm"/><col style="width:22mm"/><col style="width:12mm"/><col style="width:19mm"/><col style="width:17mm"/><col style="width:17mm"/><col style="width:14mm"/><col style="width:20mm"/><col style="width:16mm"/></colgroup>
    <thead><tr><th style="height:16mm">ที่</th><th>ชื่อ – สกุล</th><th>ตำแหน่ง/<br/>วิทยฐานะ</th><th>จำนวนวัน</th><th>ค่าเบี้ยเลี้ยง</th><th>ค่าที่พัก</th><th>ค่าพาหนะ</th><th>อื่นๆ</th><th>รวมเป็นเงิน</th><th>หมายเหตุ</th></tr></thead>
    <tbody>${travelRows}
      <tr><td colspan="8" class="c b">รวม</td><td class="r b">${travelSum > 0 ? f0(travelSum) : "&nbsp;"}</td><td>&nbsp;</td></tr>
    </tbody>
  </table>
  <div class="row" style="margin-top:3mm"><span>รวมเป็นเงินทั้งสิ้น</span><span class="grow">${travelSum > 0 ? esc(thaiBahtText(travelSum)) : ""}</span><span>บาท (ตัวอักษร)</span></div>
  <p class="note">หมายเหตุ ใช้ตารางนี้แนบกับแบบบันทึกข้อความขออนุมัติใช้เงินตามแผนปฏิบัติราชการ</p>
</div></section>`
    : "";

  // ไปราชการ: บันทึกข้อความไปราชการ + ใบเบิก (แบบ 8708/บก 111) ทั้งชุด · จัดซื้อ/จัดจ้าง: บันทึกขอใช้งบเดิม
  const blankPages = buildBlankDetailSheets(work, draft.doc_no ?? "", blankSheets, blankNoteSheets);
  const pages = (isTravel ? buildTravelMemo(draft) + buildTravelForms(draft, amount) : page1 + page2 + page3) + blankPages;
  return thaiDigitsInHtml(`<!doctype html><html lang="th"><head><meta charset="utf-8"/><base href="${esc(
    typeof location !== "undefined" ? location.origin + "/" : "/",
  )}"/><title>คำขอใช้งบประมาณ</title><style>${CSS}</style></head><body>${pages}<script>
/* ถ้าฟอนต์ทำให้หน้า 1 ยาวเกินพื้นที่พิมพ์ A4 (วัดจากความสูงกระดาษจริง 296mm หักขอบ) ให้ย่อทั้งหน้าลงพอดี (กันตารางความเห็นถูกตัด) */
document.fonts.ready.then(function(){var p=document.querySelector('.page'),f=p&&p.querySelector('.fit');if(!f||p.classList.contains('tf'))return;
var pr=document.createElement('div');pr.style.cssText='position:absolute;visibility:hidden;width:100mm;height:0';document.body.appendChild(pr);var mm=pr.offsetWidth/100;document.body.removeChild(pr);
var cs=getComputedStyle(p),avail=296*mm-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
f.style.zoom='';var h=f.scrollHeight;if(h>avail)f.style.zoom=String(avail/h*0.995);});
/* หน้ารายละเอียดต่อท้าย/ตารางเบิกค่าเดินทาง (.fitp): ถ้ารายการเยอะจนล้นเกิน 1 แผ่น A4 ให้ย่อให้พอดี (ย่อได้ไม่เกิน 70% ถ้ายาวกว่านั้นปล่อยให้ต่อหน้าถัดไป) */
document.fonts.ready.then(function(){var pr=document.createElement('div');pr.style.cssText='position:absolute;visibility:hidden;width:100mm;height:0';document.body.appendChild(pr);var mm=pr.offsetWidth/100;document.body.removeChild(pr);
document.querySelectorAll('.page.fitp').forEach(function(p){var f=p.querySelector('.fit');if(!f)return;var cs=getComputedStyle(p),avail=296*mm-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
f.style.zoom='';var h=f.scrollHeight;if(h>avail)f.style.zoom=String(Math.max(0.7,avail/h*0.99));});});
/* หน้าฟอร์มเบิกค่าเดินทาง (.tf) ต้องจบใน 1 แผ่น A4 (แนวตั้ง 296mm / แนวนอน 209mm): วัดความสูงแล้วย่อให้พอดี */
document.fonts.ready.then(function(){var pr=document.createElement('div');pr.style.cssText='position:absolute;visibility:hidden;width:100mm;height:0';document.body.appendChild(pr);var mm=pr.offsetWidth/100;document.body.removeChild(pr);
document.querySelectorAll('.page.tf').forEach(function(p){var f=p.querySelector('.fit');if(!f)return;var cs=getComputedStyle(p),avail=(p.classList.contains('land')?209:296)*mm-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
f.style.zoom='';var h=f.scrollHeight;if(h>avail)f.style.zoom=String(avail/h*0.99);});});
</script></body></html>`);
}
