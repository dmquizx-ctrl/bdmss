/** สร้างไฟล์ต้นแบบเมนูอาหารกลางวันรายเดือน (.xlsx) ในเบราว์เซอร์ — ไม่ต้องใช้ library เพิ่ม */
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

/** วันหยุดราชการ ปีงบ 2570 — ปีงบถัดไปให้เพิ่มรายการที่นี่ (วันที่ไม่อยู่ในรายการ พิมพ์ "หยุด" เองในไฟล์ได้) */
export const HOLIDAYS: Record<string, string> = {
  "2026-10-13": "วันนวมินทรมหาราช", "2026-10-23": "วันปิยมหาราช",
  "2026-12-07": "ชดเชยวันพ่อ", "2026-12-10": "วันรัฐธรรมนูญ", "2026-12-16": "วันหยุดพิเศษ", "2026-12-31": "วันสิ้นปี",
  "2027-01-01": "วันขึ้นปีใหม่", "2027-02-22": "ชดเชยมาฆบูชา",
  "2027-05-20": "วิสาขบูชา", "2027-06-03": "วันเฉลิมฯ พระราชินี",
  "2027-07-19": "เข้าพรรษา", "2027-07-20": "ชดเชยอาสาฬหบูชา", "2027-07-28": "วันเฉลิมฯ ร.10",
  "2027-08-12": "วันแม่",
};

export type LunchMonth = { key: string; label: string };

/** เดือนในปีงบประมาณ (ต.ค.–ก.ย.) ของวันที่ที่ให้มา ไม่รวมเมษายน (ปิดเทอม) */
export function fiscalMonths(iso: string): LunchMonth[] {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7));
  const start = m >= 10 ? y : y - 1;
  return [10, 11, 12, 1, 2, 3, 5, 6, 7, 8, 9].map((mm) => {
    const yy = mm >= 10 ? start : start + 1;
    return { key: `${yy}-${String(mm).padStart(2, "0")}`, label: `${MONTHS[mm - 1]} ${yy + 543}` };
  });
}

/** วันจันทร์–ศุกร์ของเดือน (พฤษภาคมเริ่มวันที่ 16 ซึ่งเป็นวันเปิดเรียน) */
export function schoolDays(key: string) {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const out: { iso: string; day: number; weekday: number; holiday: string }[] = [];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = m === 5 ? 16 : 1; d <= last; d++) {
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const iso = `${key}-${String(d).padStart(2, "0")}`;
    out.push({ iso, day: d, weekday, holiday: HOLIDAYS[iso] ?? "" });
  }
  return out;
}

const thai = (s: string | number) => String(s).replace(/\d/g, (c) => String.fromCharCode(0x0e50 + Number(c)));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* style: 1 หัวเรื่อง · 2 หัวตาราง · 3 กลาง · 4 ซ้าย · 5 วันหยุด(แดง) */
const cell = (ref: string, v: string, s: number) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;

function sheetXml(key: string): string {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const rows = [
    `<row r="1" ht="27" customHeight="1">${cell("A1", `รายการอาหารกลางวันนักเรียน ประจำเดือน ${MONTHS[m - 1]} พ.ศ. ${thai(y + 543)}`, 1)}</row>`,
    `<row r="2">${["สัปดาห์ที่", "วัน", "วัน/เดือน/ปี", "เมนูอาหาร", "ของหวาน/ผลไม้"].map((t, i) => cell(`${"ABCDE"[i]}2`, t, 2)).join("")}</row>`,
  ];
  const merges = ["A1:E1"];
  let week = 0, weekStart = 3, prev = 7;
  const days = schoolDays(key);
  days.forEach((d, i) => {
    const r = i + 3;
    const isNew = d.weekday <= prev;
    if (isNew) { week++; weekStart = r; }
    prev = d.weekday;
    rows.push(`<row r="${r}" ht="42" customHeight="1">${cell(`A${r}`, isNew ? thai(week) : "", 3)}${cell(`B${r}`, DAYS[d.weekday]!, 3)}${cell(`C${r}`, thai(`${d.day} ${MONTHS[m - 1]} ${y + 543}`), 3)}${cell(`D${r}`, d.holiday ? `หยุด (${d.holiday})` : "", d.holiday ? 5 : 4)}${cell(`E${r}`, d.holiday ? "หยุด" : "", d.holiday ? 5 : 4)}</row>`);
    const next = days[i + 1];
    if ((!next || next.weekday <= d.weekday) && r > weekStart) merges.push(`A${weekStart}:A${r}`);
  });
  const cols = [11, 12, 22, 50, 22].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${cols}</cols><sheetData>${rows.join("")}</sheetData><mergeCells count="${merges.length}">${merges.map((x) => `<mergeCell ref="${x}"/>`).join("")}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0" footer="0"/><pageSetup paperSize="9" orientation="portrait" fitToHeight="1"/></worksheet>`;
}

const font = (size: number, bold: boolean, color = "FF000000") => `<font>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="${color}"/><name val="TH SarabunPSK"/></font>`;
const xf = (f: number, fill: number, border: number, h: string) => `<xf numFmtId="49" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="${h}" vertical="top" wrapText="1"/></xf>`;
const side = (n: string) => `<${n} style="thin"/>`;
const STYLES = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4">${font(16, false)}${font(18, true)}${font(16, true)}${font(16, false, "FFFF0000")}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill></fills><borders count="2"><border/><border>${["left", "right", "top", "bottom"].map(side).join("")}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/>${xf(1, 0, 0, "center")}${xf(2, 2, 1, "center")}${xf(0, 0, 1, "center")}${xf(0, 0, 1, "left")}${xf(3, 0, 1, "center")}</cellXfs></styleSheet>`;

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml";

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Uint8Array) => (b.reduce((c, x) => CRC[(c ^ x) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** zip แบบไม่บีบอัด (พอสำหรับ xlsx ขนาดเล็ก) */
function zip(files: [string, string][]): Uint8Array {
  const enc = new TextEncoder();
  const le = (n: number, size: number) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
  const body: number[] = [], dir: number[] = [];
  for (const [name, content] of files) {
    const n = enc.encode(name), data = enc.encode(content);
    const meta = [...le(20, 2), ...le(0x0800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc32(data), 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), ...le(0, 2)];
    dir.push(...le(0x02014b50, 4), ...le(20, 2), ...meta, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(body.length, 4), ...n);
    body.push(...le(0x04034b50, 4), ...meta, ...n);
    for (const x of data) body.push(x);
  }
  const end = [...le(0x06054b50, 4), ...le(0, 4), ...le(files.length, 2), ...le(files.length, 2), ...le(dir.length, 4), ...le(body.length, 4), ...le(0, 2)];
  return Uint8Array.from([...body, ...dir, ...end]);
}

export function buildLunchTemplate(key: string): Uint8Array {
  return zip([
    ["[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CT}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`],
    ["_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets><sheet name="เมนู" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheetXml(key)],
  ]);
}

export function downloadLunchTemplate(key: string) {
  const blob = new Blob([buildLunchTemplate(key) as BlobPart], { type: `${CT}.sheet` });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `lunch-menu-${key}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
