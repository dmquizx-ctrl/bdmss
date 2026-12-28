import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

import { PENDING_REF_TEXT } from "@/lib/lunch-pending";
import { formatMoney, formatThaiDate, parseIsoDate, projectLabel, stripLead, thaiBahtText, thaiMonthsText, toThaiDigits } from "@/lib/procurement-utils";

export type DocItem = { name: string; qty: number; unit: string; price: number };
export type Person = { name: string; pos: string };

export type DocData = {
  /** เลขที่ใบสำคัญคู่จ่าย (เลข บค) เช่น คม008/2570 — ใช้เป็น "ที่" ของหนังสือทุกฉบับโดยอัตโนมัติ */
  ref: string;
  project: string;
  purpose: string;
  amount: number;
  items: DocItem[];
  days: number;
  docDate: string;
  inspectDate: string;
  dueDate: string;
  vendor: {
    name: string; address1: string; address2: string; phone: string; taxId: string;
    quoteNo: string; quoteDate: string; repName: string; repPos: string; deliveryNoteNo: string;
  };
  vatIncluded: boolean;
  officer: Person;
  head: Person;
  director: Person;
  inspector: Person;
  requester: Person;
  /** ผู้จ่ายเงิน (ครูการเงิน) — ใช้ในใบสำคัญรับเงินของชุดจัดจ้าง */
  payer?: Person;
  school: { name: string; area: string; address1: string; address2: string; phone: string };
};

/* ---------- ตัวช่วยจัดข้อความ ---------- */
const dots = (s: string | number | undefined, fallback = "..........") =>
  s === undefined || s === "" ? fallback : String(s);

const plan = (project: string) => stripLead(project, "โครงการ");
const purposeText = (p: string) => stripLead(p, "เพื่อ") || "ดำเนินกิจกรรมของโรงเรียน";
const person = (p: Person) => dots(p.name, "...................................");

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
/** แยกวันที่ ISO (ค.ศ.) เป็น วัน / เดือนไทย / พ.ศ. สำหรับช่อง "วันที่ เดือน พ.ศ." ของบันทึกข้อความ */
function dateParts(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return { day: "", month: "", year: "" };
  return { day: String(Number(m[3])), month: THAI_MONTHS[Number(m[2]) - 1] ?? "", year: String(Number(m[1]) + 543) };
}

/* ---------- องค์ประกอบพื้นฐานของแบบฟอร์ม ---------- */
function Page({ children, tight, land, memo, extra, innerRef }: { children: ReactNode; tight?: boolean; land?: boolean; memo?: boolean; extra?: string; innerRef?: Ref<HTMLElement> }) {
  const own = useRef<HTMLElement | null>(null);
  // เอกสารราชการทุกใบใช้เลขไทย — แปลงหลังวาดทุกครั้ง (ทั้งหน้าจอและฉบับที่ส่งพิมพ์)
  useIsoLayoutEffect(() => { if (own.current) applyThaiDigits(own.current); });
  const setRef = (el: HTMLElement | null) => {
    own.current = el;
    if (typeof innerRef === "function") innerRef(el);
    else if (innerRef) (innerRef as { current: HTMLElement | null }).current = el;
  };
  return (
    <section ref={setRef} className={["doc-page", tight ? "tight" : "", land ? "land" : "", memo ? "memo" : "", extra ?? ""].filter(Boolean).join(" ")}>
      <div className="doc-fit">{children}</div>
    </section>
  );
}

/** ย่อหน้าให้พอดี 1 แผ่น A4: วัดความสูงจริงหลังโหลดฟอนต์ แล้วใช้ zoom ย่อเฉพาะที่ล้นเล็กน้อย (ไม่ต่ำกว่า 85% — ถ้าล้นกว่านั้นปล่อยให้ต่อหน้าถัดไป) · ใช้ได้ทั้งในหน้าจอและใน iframe พิมพ์ */
export function fitDocPages(root: HTMLElement) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  if (!win) return;
  // พรีวิวซูมที่กล่องห่อแต่ละใบ (data-doc) — ปิดซูมชั่วคราวระหว่างวัด เพื่อให้หน่วย mm ตรงกับกระดาษจริง
  const wraps = Array.from(root.querySelectorAll<HTMLElement>(":scope > [data-doc]"));
  const prevZooms = wraps.map((w) => w.style.zoom);
  wraps.forEach((w) => { w.style.zoom = "1"; });
  try {
  const probe = doc.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:100mm;height:0";
  root.appendChild(probe);
  const mm = probe.offsetWidth / 100;
  root.removeChild(probe);
  if (!mm) return;
  root.querySelectorAll<HTMLElement>(".doc-page").forEach((page) => {
    const fit = page.querySelector<HTMLElement>(":scope > .doc-fit");
    if (!fit) return;
    const cs = win.getComputedStyle(page);
    const avail = (page.classList.contains("land") ? 209 : 296) * mm - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    fit.style.zoom = "";
    const h = fit.scrollHeight;
    if (h > avail) {
      const z = (avail / h) * 0.99;
      if (z >= 0.85) fit.style.zoom = String(z);
    }
  });
  } finally {
    wraps.forEach((w, i) => { w.style.zoom = prevZooms[i] ?? ""; });
  }
}

export function useDocFit<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    let off = false;
    const run = () => { if (!off && ref.current) fitDocPages(ref.current); };
    run();
    void document.fonts?.ready.then(run);
    return () => { off = true; };
  });
  return ref;
}

/**
 * สั่งพิมพ์ออกเครื่องพิมพ์ผ่าน iframe ซ่อน (ไม่พึ่งป๊อปอัป และไม่พิมพ์ส่วนอื่นของหน้าเว็บติดไปด้วย)
 * root = กล่อง .doc-print-area ที่มีลูกเป็นเอกสารแต่ละใบ (แต่ละใบมี data-doc=ลำดับ) · idx = null พิมพ์ทั้งชุด
 */
export function printDocs(root: HTMLElement, idx: number | null = null) {
  const parts = Array.from(root.children)
    .filter((el) => idx === null || el.getAttribute("data-doc") === String(idx))
    .map((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.style.zoom = "";
      c.querySelectorAll(".doc-skip").forEach((n) => n.remove());
      applyThaiDigits(c);
      return c.outerHTML;
    })
    .join("");
  const extra =
    "html,body{margin:0;padding:0;background:#fff}.doc-page{margin:0!important;box-shadow:none!important}" +
    "@media print{.doc-print-area{position:static!important;width:auto!important}" +
    ".doc-print-area>div{break-after:page;page-break-after:always}.doc-print-area>div:last-child{break-after:auto;page-break-after:auto}" +
    ".doc-page{break-after:auto!important;page-break-after:auto!important}}";
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:210mm;height:297mm;border:0;visibility:hidden";
  frame.srcdoc =
    `<!doctype html><html lang="th"><head><meta charset="utf-8"/><base href="${location.origin}/"/>` +
    `<title>เอกสารจัดซื้อจัดจ้าง</title><style>${documentCss}</style><style>${extra}</style></head>` +
    `<body><div class="doc-print-area doc-sheet">${parts}</div></body></html>`;
  frame.onload = async () => {
    const w = frame.contentWindow;
    if (!w) return;
    try { await w.document.fonts.ready; } catch { /* ignore */ }
    // รอรูป (เช่น ภาพอาหาร) โหลดครบก่อนพิมพ์ — รอสูงสุด 15 วินาที
    const imgs = Array.from(w.document.images).filter((im) => !im.complete);
    if (imgs.length) await Promise.race([Promise.all(imgs.map((im) => new Promise((ok) => { im.onload = im.onerror = ok; }))), new Promise((ok) => setTimeout(ok, 15000))]);
    const area = w.document.querySelector<HTMLElement>(".doc-print-area");
    if (area) fitDocPages(area);
    w.focus();
    w.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.appendChild(frame);
}

/** ช่องเครื่องหมายถูก ☑ / ☐ (วาดด้วย SVG ไม่ขึ้นกับฟอนต์) */
function Check({ on }: { on?: boolean | undefined }) {
  return (
    <span className="doc-check" aria-label={on ? "เลือก" : "ไม่เลือก"}>
      {on ? (
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M1.6 6.6 4.6 10 11.2 1.4" fill="none" stroke="#000" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  );
}

function Opt({ on, children }: { on?: boolean | undefined; children: ReactNode }) {
  return <p className="doc-opt"><Check on={on} />{children}</p>;
}

/** ตัวเลือก "ไม่อนุมัติ/ไม่เห็นควร เนื่องจาก" + เส้นจุดไข่ปลาเล็กเหมือนช่องลงชื่อ (บรรทัดแรกต่อท้ายข้อความ + บรรทัดเพิ่มให้เขียนเหตุผล) */
function Reason({ label, extra = 2 }: { label: string; extra?: number }) {
  return (
    <div className="doc-opt doc-reason">
      <Check />
      <span className="doc-rl"><span>{label}</span><i /></span>
      {Array.from({ length: extra }, (_, k) => <span key={k} className="doc-rl ex"><i /></span>)}
    </div>
  );
}

/** กรอบความเห็น/คำสั่งอนุมัติ */
function Approve({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="doc-approve">
      {title ? <p><b>{title}</b></p> : null}
      {children}
    </div>
  );
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** แปลงเลขอารบิกในข้อความทั้งหมดของกล่องนี้เป็นเลขไทย (หนังสือราชการใช้เลขไทย) */
function applyThaiDigits(root: HTMLElement) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.nodeValue ?? "";
    const th = toThaiDigits(t);
    if (th !== t) n.nodeValue = th;
  }
}

/**
 * บันทึกข้อความตามหนังสือสำนักนายกรัฐมนตรี ที่ นร 0106/ว 2019
 *  - ครุฑสูง 1.5 ซม. · "บันทึกข้อความ" 29pt หนา · ส่วนราชการ/ที่/วันที่/เรื่อง หนา 20pt · เนื้อความ 16pt · เลขไทย
 */
/** เลข บค ที่ยังว่าง (รอการเงินลงสมุดคู่จ่าย) ไฮไลต์เหลืองบนหน้าจอให้เห็นชัด — ไม่ติดไปตอนพิมพ์/ส่งออก */
const pendingRef = (v: string): ReactNode =>
  v === PENDING_REF_TEXT ? <span className="doc-pending" title="ยังไม่มีเลข บค — เขียนเลขด้วยมือหลังพิมพ์">{v}</span> : v;

function Memo({
  school, no, date, subject, to, children,
}: { school: string; no: ReactNode; date: string; subject: string; to: string; children: ReactNode }) {
  const d = dateParts(date);
  const ref = useRef<HTMLElement>(null);
  return (
    <Page memo innerRef={ref}>
      <div className="doc-memo-head">
        <img src="/doc-logo.jpg" alt="ตราครุฑ" className="doc-logo" />
        <h1>บันทึกข้อความ</h1>
      </div>
      <div className="doc-row">
        <b className="doc-lbl">ส่วนราชการ</b><span className="grow">{school}</span>
      </div>
      <div className="doc-row">
        <b className="doc-lbl">ที่</b><span className="grow" style={{ flex: "0 0 62mm" }}>{no}</span>
        <b className="doc-lbl">วันที่</b><span className="grow">{[d.day, d.month, d.year].filter(Boolean).join(" ")}</span>
      </div>
      <p className="doc-subj"><b className="doc-lbl">เรื่อง</b> {subject}</p>
      <p className="doc-to">เรียน {to}</p>
      <div className="doc-body">{children}</div>
    </Page>
  );
}

/** บล็อกลายเซ็น: "ลงชื่อ ........ [label]" แล้วชื่ออยู่กึ่งกลางเส้นประพอดี · ตำแหน่ง/วันที่จัดกึ่งกลางเทียบกับบรรทัดที่ยาวที่สุด · ชิดขวาของหน้า */
function Sign({ label, p, date, aligned, labelWidth, tight }: { label: string; p: Person; date?: string; aligned?: boolean; labelWidth?: string; tight?: boolean }) {
  // aligned: คอลัมน์คงที่ (เส้นประ 50 มม. + ป้ายตำแหน่ง 28 มม.) ชิดขวา ให้เจ้าหน้าที่ · หัวหน้า · ผู้อำนวยการ ตรงกัน โดยชื่อยังเยื้องไปทางขวาตามแบบหนังสือราชการ (ป้ายยาวล้ำเข้าขอบขวาได้เล็กน้อย)
  const labelCol = aligned || !!label;
  const cols: CSSProperties = aligned
    ? { gridTemplateColumns: `auto minmax(50mm,max-content) ${labelWidth ?? "28mm"}` }
    : { gridTemplateColumns: `auto minmax(var(--sig-fill,40mm),max-content)${label ? " auto" : ""}` };
  return (
    <div className={tight ? "doc-sign tight" : "doc-sign"} style={aligned ? { marginRight: "-4mm" } : undefined}>
      <div className="doc-sig-grid" style={cols}>
        <span>ลงชื่อ</span>
        <span className="doc-sig-fill" />
        {labelCol ? <span style={aligned ? { textAlign: "left", paddingLeft: "1mm" } : undefined}>{label}</span> : null}
        <span />
        <span className="doc-sig-name">({p.name || "..................................."})</span>
        {labelCol ? <span /> : null}
        {p.pos ? <><span /><span className="doc-sig-name">ตำแหน่ง {p.pos}</span>{labelCol ? <span /> : null}</> : null}
        {date ? <><span /><span className="doc-sig-name">วันที่ {formatThaiDate(date)}</span>{labelCol ? <span /> : null}</> : null}
      </div>
    </div>
  );
}

const schoolLine = (s: DocData["school"]) => `${s.name} ${s.area.replace(/^ตำบล\S+\s*/, "")}`.trim();

function MemoOf({ d, subject, to, children }: { d: DocData; subject: string; to: string; children: ReactNode }) {
  return (
    <Memo school={schoolLine(d.school)} no={d.ref} date={d.docDate} subject={subject} to={to}>
      {children}
    </Memo>
  );
}

/* 1. รายงานขอซื้อ */
function PurchaseRequest({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  const why = purposeText(d.purpose);
  return (
    <MemoOf d={d} subject={`รายงานขอซื้อพัสดุ ${d.project}`} to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ด้วย{d.school.name}มีความประสงค์จะจัดซื้อพัสดุ จำนวน {d.items.length} รายการ เพื่อ{why}
        {" "}ซึ่งได้รับอนุมัติเงินจากแผนงาน การจัดการศึกษาขั้นพื้นฐาน งาน/โครงการ {plan(d.project)} เป็นเงิน {amt} บาท ({text})
        รายละเอียดปรากฏตามเอกสารแนบท้ายบันทึกข้อความนี้
      </p>
      <p className="indent">
        งานพัสดุได้ตรวจสอบแล้วเห็นว่าสามารถดำเนินการจัดซื้อได้ตามที่เสนอ ทั้งนี้ เป็นไปตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ
        พ.ศ. 2560 มาตรา 56 วรรคหนึ่ง (2) (ข) และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560
        ข้อ 22 ข้อ 25 (5) และข้อ 79 ประกอบกับกฎกระทรวงกำหนดวงเงินการจัดซื้อจัดจ้างพัสดุโดยวิธีเฉพาะเจาะจง
        วงเงินการจัดซื้อจัดจ้างที่ไม่ทำข้อตกลงเป็นหนังสือ และวงเงินการจัดซื้อจัดจ้างในการแต่งตั้งผู้ตรวจรับพัสดุ พ.ศ. 2560
        ข้อ 1 และข้อ 5 จึงขอรายงานขอซื้อ ดังนี้
      </p>
      <p className="item">1. เหตุผลและความจำเป็นที่ต้องซื้อ คือ {why}</p>
      <p className="item">2. รายละเอียดของพัสดุที่จะซื้อ ปรากฏตามเอกสารแนบท้ายบันทึกข้อความนี้</p>
      <p className="item">3. ราคากลางของพัสดุที่จะซื้อ เป็นเงิน {amt} บาท</p>
      <p className="item">4. วงเงินที่จะขอซื้อครั้งนี้ เป็นเงิน {amt} บาท ({text})</p>
      <p className="item">5. กำหนดเวลาที่ต้องการใช้พัสดุ ภายใน {d.days} วัน นับถัดจากวันที่ลงนามในใบสั่งซื้อ</p>
      <p className="item">
        6. วิธีที่จะซื้อ ซื้อโดยวิธีเฉพาะเจาะจง เนื่องจากเป็นการจัดซื้อพัสดุที่มีการผลิต จำหน่าย หรือให้บริการทั่วไป
        และมีวงเงินในการจัดซื้อครั้งหนึ่งไม่เกิน 500,000 บาท ตามที่กำหนดในกฎกระทรวง
      </p>
      <p className="item">7. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ โดยใช้เกณฑ์ราคา</p>
      <p className="item">
        8. ข้อเสนออื่น ๆ เห็นควรแต่งตั้ง {person(d.inspector)} ตำแหน่ง {dots(d.inspector.pos, "...............")} เป็นผู้ตรวจรับพัสดุ
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดพิจารณา หากเห็นชอบโปรดดำเนินการ ดังนี้</p>
      <Opt on>เห็นชอบในรายงานขอซื้อดังกล่าวข้างต้น</Opt>
      <Opt on>อนุมัติแต่งตั้งผู้ตรวจรับพัสดุตามที่เสนอในข้อ 8</Opt>
      <Sign aligned label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรดำเนินการตามเสนอ</Opt>
        <Sign aligned label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>เห็นชอบและอนุมัติ</Opt>
        <Reason label="ไม่อนุมัติ เนื่องจาก" />
        <Sign aligned label="" p={d.director} date={d.docDate} />
      </Approve>
    </MemoOf>
  );
}

/* 2 และ 5. รายละเอียดแนบท้าย (ใช้ซ้ำ 2 ครั้งเหมือนฟอร์มตัวอย่าง) */
function Attachment({ d, withSign }: { d: DocData; withSign: boolean }) {
  const blanks = Math.max(0, 10 - d.items.length);
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0);
  return (
    <Page>
      <p className="center"><b>รายละเอียดแนบท้ายบันทึกข้อความ ที่ {d.ref} ลงวันที่ {formatThaiDate(d.docDate)}</b></p>
      <p className="center"><b>งานจัดซื้อพัสดุ จำนวน {d.items.length} รายการ</b></p>
      <p className="center"><b>{d.school.name} {d.school.area}</b></p>
      <table className="doc-table">
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: "9%" }}>ลำดับที่</th>
            <th rowSpan={2}>รายละเอียดของพัสดุที่จะซื้อ</th>
            <th rowSpan={2} style={{ width: "13%" }}>จำนวนหน่วย</th>
            <th rowSpan={2} style={{ width: "24%" }}>
              <span className="doc-th-opt"><Check />ราคามาตรฐาน</span>
              <span className="doc-th-opt"><Check on />ราคาที่ได้มาจากการสืบจากท้องตลาด (หน่วยละ)</span>
            </th>
            <th colSpan={2}>จำนวนและวงเงินที่ขอซื้อครั้งนี้</th>
          </tr>
          <tr>
            <th style={{ width: "11%" }}>หน่วยละ</th>
            <th style={{ width: "13%" }}>จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((it, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td>
              <td>{it.name}</td>
              <td className="center">{it.qty} {it.unit}</td>
              <td className="right">{formatMoney(it.price)}</td>
              <td className="right">{formatMoney(it.price)}</td>
              <td className="right">{formatMoney(it.qty * it.price)}</td>
            </tr>
          ))}
          {Array.from({ length: blanks }).map((_, i) => (
            <tr key={`b${i}`}><td>&nbsp;</td><td /><td /><td /><td /><td /></tr>
          ))}
          <tr>
            <td colSpan={5}><b>รวมเป็นเงินทั้งสิ้น</b> ({thaiBahtText(total)})</td>
            <td className="right"><b>{formatMoney(total)}</b></td>
          </tr>
        </tbody>
      </table>
      {withSign ? (
        <div className="doc-sign-row">
          <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
          <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
        </div>
      ) : null}
    </Page>
  );
}

/* 3. รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ */
function Result({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  return (
    <MemoOf d={d} subject="รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ" to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ตามที่ผู้อำนวยการ{d.school.name}ได้เห็นชอบรายงานขอซื้อวัสดุอุปกรณ์สำหรับ{projectLabel(d.project)} เป็นเงิน {amt} บาท ({text})
        ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 24 รายละเอียดปรากฏตามเอกสารแนบ นั้น
      </p>
      <p className="indent">
        เจ้าหน้าที่ได้เจรจาต่อรองราคากับ {dots(d.vendor.name)} ซึ่งประกอบอาชีพจำหน่ายพัสดุดังกล่าวโดยตรง ปรากฏว่าผู้ขายเสนอราคาเป็นเงิน {amt} บาท ({text})
        จึงเห็นควรสั่งซื้อจากผู้ขายรายดังกล่าว ทั้งนี้ เป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 79
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดทราบและพิจารณา หากเห็นชอบโปรดดำเนินการ ดังนี้</p>
      <Opt on>
        อนุมัติให้สั่งซื้อจาก {dots(d.vendor.name)} ในวงเงิน {amt} บาท ({text}) กำหนดส่งมอบภายใน {d.days} วัน
      </Opt>
      <Opt on>ลงนามในใบสั่งซื้อ ดังเอกสารแนบ</Opt>
      <Sign aligned label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรอนุมัติตามเสนอ</Opt>
        <Sign aligned label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>อนุมัติ</Opt>
        <Opt>ลงนามแล้ว</Opt>
        <Reason label="ไม่อนุมัติ เนื่องจาก" />
        <Sign aligned label="" p={d.director} date={d.docDate} />
      </Approve>
    </MemoOf>
  );
}

/* 4. ใบสั่งซื้อ */
function PurchaseOrder({ d }: { d: DocData }) {
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0);
  const net = d.vatIncluded ? Math.round((total / 1.07) * 100) / 100 : total;
  const vat = d.vatIncluded ? Math.round((total - net) * 100) / 100 : 0;
  return (
    <Page tight>
      <div className="doc-memo-head">
        <img src="/doc-logo.jpg" alt="ตราครุฑ" className="doc-logo" />
        <h1>ใบสั่งซื้อ</h1>
      </div>
      <div className="doc-two">
        <div>
          <p>ผู้ขาย {d.vendor.name}</p>
          <p>ที่อยู่ {d.vendor.address1}</p>
          <p>{d.vendor.address2}</p>
          <p>โทรศัพท์ {d.vendor.phone}</p>
          <p>เลขประจำตัวผู้เสียภาษี {d.vendor.taxId}</p>
          <p>เลขที่บัญชีเงินฝากธนาคาร .....................</p>
          <p>ชื่อบัญชี .....................</p>
          <p>ธนาคาร .....................</p>
        </div>
        <div>
          <p>ใบสั่งซื้อ เลขที่ {d.ref}</p>
          <p>วันที่ {formatThaiDate(d.docDate)}</p>
          <p>{d.school.name}</p>
          <p>ที่อยู่ {d.school.address1}</p>
          <p>{d.school.address2}</p>
          <p>โทรศัพท์ {d.school.phone}</p>
        </div>
      </div>
      <p className="indent">
        ตามที่ {d.vendor.name} ได้เสนอราคาตามใบเสนอราคาเลขที่ {dots(d.vendor.quoteNo)} ลงวันที่ {formatThaiDate(d.vendor.quoteDate) || ".........."}
        {" "}ไว้ต่อ{d.school.name} และ{d.school.name}ได้ตกลงซื้อตามรายการดังต่อไปนี้ โดยการสั่งซื้อนี้อยู่ภายใต้เงื่อนไขดังต่อไปนี้
      </p>
      <table className="doc-table">
        <thead>
          <tr><th style={{ width: "8%" }}>ลำดับ</th><th>รายการ</th><th style={{ width: "10%" }}>จำนวน</th><th style={{ width: "10%" }}>หน่วย</th><th style={{ width: "15%" }}>ราคาต่อหน่วย (บาท)</th><th style={{ width: "15%" }}>จำนวนเงิน (บาท)</th></tr>
        </thead>
        <tbody>
          {d.items.map((it, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td><td>{it.name}</td><td className="center">{it.qty}</td><td className="center">{it.unit}</td>
              <td className="right">{formatMoney(it.price)}</td><td className="right">{formatMoney(it.qty * it.price)}</td>
            </tr>
          ))}
          <tr><td colSpan={5} className="right">รวมเป็นเงิน</td><td className="right">{formatMoney(net)}</td></tr>
          <tr><td colSpan={5} className="right">ภาษีมูลค่าเพิ่ม</td><td className="right">{formatMoney(vat)}</td></tr>
          <tr><td colSpan={4}>({thaiBahtText(total)})</td><td className="right"><b>รวมเป็นเงินทั้งสิ้น</b></td><td className="right"><b>{formatMoney(total)}</b></td></tr>
        </tbody>
      </table>
      <p>1. กำหนดส่งมอบภายใน {d.days} วัน นับถัดจากวันที่ผู้ขายได้รับใบสั่งซื้อ</p>
      <p>2. ครบกำหนดส่งมอบวันที่ {formatThaiDate(d.dueDate)}</p>
      <p>3. สถานที่ส่งมอบ ณ {d.school.name}</p>
      <p>4. ระยะเวลารับประกัน .....................</p>
      <p>5. สงวนสิทธิ์ค่าปรับกรณีส่งมอบเกินกำหนด โดยคิดค่าปรับเป็นรายวันในอัตราร้อยละ 0.20 ของราคาสิ่งของที่ยังไม่ได้รับมอบ</p>
      <p>6. {d.school.name}สงวนสิทธิ์ที่จะไม่รับมอบ หากปรากฏว่าสินค้ามีลักษณะไม่ตรงตามรายการที่ระบุไว้ในใบสั่งซื้อ</p>
      <div className="doc-sign-row">
        <Sign label="ผู้สั่งซื้อ" p={d.director} date={d.docDate} />
        <Sign label="ผู้รับใบสั่งซื้อ" p={{ name: d.vendor.repName || "...................", pos: d.vendor.repPos }} date={d.docDate} />
      </div>
    </Page>
  );
}

/* 6. ใบตรวจรับพัสดุ */
function Inspection({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  const what = `วัสดุอุปกรณ์สำหรับ${projectLabel(d.project)}`;
  return (
    <Page>
      <h1 className="center">ใบตรวจรับพัสดุ</h1>
      <p className="center">ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 175</p>
      <p className="right">เลขที่ {d.ref}</p>
      <p className="right">เขียนที่ {d.school.name}</p>
      <p className="right">วันที่ {formatThaiDate(d.inspectDate)}</p>
      <p className="indent">
        ตามที่{d.school.name}ได้จัดซื้อ{what} จาก {d.vendor.name} ตามใบสั่งซื้อเลขที่ {d.ref}
        {" "}ลงวันที่ {formatThaiDate(d.docDate)} ครบกำหนดส่งมอบวันที่ {formatThaiDate(d.dueDate)}
      </p>
      <p className="indent">
        บัดนี้ ผู้ขายได้ส่งมอบ{what} ตามหนังสือส่งมอบของผู้ขายเลขที่ {dots(d.vendor.deliveryNoteNo)} ลงวันที่ {formatThaiDate(d.inspectDate)}
      </p>
      <p className="indent">การซื้อรายนี้ไม่มีการสั่งแก้ไขเปลี่ยนแปลง</p>
      <p className="indent">
        ผู้ตรวจรับพัสดุได้ตรวจรับพัสดุเมื่อวันที่ {formatThaiDate(d.inspectDate)} แล้ว ปรากฏว่าถูกต้องครบถ้วนตามใบสั่งซื้อทุกประการ
        {" "}โดยไม่มีการส่งมอบเกินกำหนด จึงไม่มีค่าปรับ (ค่าปรับ - บาท) ผู้ขายจึงควรได้รับเงินเป็นจำนวน {amt} บาท ({text}) ตามใบสั่งซื้อเลขที่ {d.ref}
        {" "}จึงออกหนังสือสำคัญฉบับนี้ไว้ ณ วันที่ {formatThaiDate(d.inspectDate)}
      </p>
      <p className="indent">
        จึงขอเสนอรายงานต่อผู้อำนวยการ{d.school.name} เพื่อโปรดทราบ ตามข้อ 175 (4) แห่งระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560
      </p>
      <Sign label="ผู้ตรวจรับพัสดุ" p={d.inspector} date={d.inspectDate} />
      <p className="doc-to"><b>เรียน</b> ผู้อำนวยการ{d.school.name}</p>
      <p className="indent">
        เจ้าหน้าที่พัสดุได้ตรวจสอบแล้วเห็นว่า ผู้ตรวจรับพัสดุได้ตรวจรับพัสดุถูกต้องและรับมอบงานดังกล่าวแล้ว จึงเห็นควรจ่ายเงินให้แก่ผู้ขาย
        เป็นจำนวนเงิน {amt} บาท ({text}) ทั้งนี้ ภาษีมูลค่าเพิ่ม - บาท มูลค่าสินค้า - บาท หักภาษี ณ ที่จ่าย - บาท คงเหลือจ่ายจริง - บาท
      </p>
      <div className="doc-sign-row">
        <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.inspectDate} />
        <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.inspectDate} />
      </div>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>ทราบการตรวจรับพัสดุ</Opt>
        <Opt>อนุมัติให้จ่ายเงินได้</Opt>
        <Sign label="" p={d.director} date={d.inspectDate} />
      </Approve>
    </Page>
  );
}

/* 7. ใบเบิกพัสดุ */
function Requisition({ d }: { d: DocData }) {
  const blanks = Math.max(0, 8 - d.items.length);
  return (
    <Page>
      <h1 className="center">ใบเบิกพัสดุ</h1>
      <p className="right">เลขที่ {d.ref}</p>
      <p className="right">{d.school.name}</p>
      <p className="right">วันที่ {formatThaiDate(d.inspectDate)}</p>
      <p className="indent">ข้าพเจ้าขอเบิกพัสดุตามรายการต่อไปนี้ เพื่อ{purposeText(d.purpose)}</p>
      <table className="doc-table">
        <thead><tr><th style={{ width: "10%" }}>ลำดับที่</th><th>รายการ</th><th style={{ width: "20%" }}>จำนวน</th><th style={{ width: "20%" }}>หมายเหตุ</th></tr></thead>
        <tbody>
          {d.items.map((it, i) => (
            <tr key={i}><td className="center">{i + 1}</td><td>{it.name}</td><td className="center">{it.qty} {it.unit}</td><td /></tr>
          ))}
          {Array.from({ length: blanks }).map((_, i) => (
            <tr key={`b${i}`}><td>&nbsp;</td><td /><td /><td /></tr>
          ))}
        </tbody>
      </table>
      <div className="doc-sign-row">
        <Sign label="ผู้จ่าย" p={{ name: d.officer.name, pos: "เจ้าหน้าที่" }} date={d.inspectDate} />
        <Sign label="ผู้เบิก" p={d.requester} date={d.inspectDate} />
      </div>
      <div className="doc-sign-row">
        <div>
          <Opt on>ได้รับพัสดุครบถ้วนถูกต้องแล้ว</Opt>
          <Sign label="ผู้รับพัสดุ" p={d.inspector} date={d.inspectDate} />
        </div>
        <div>
          <Opt on>อนุญาตให้เบิกได้</Opt>
          <Opt>ไม่อนุญาต</Opt>
          <Sign label="ผู้อนุญาต" p={d.head} date={d.inspectDate} />
        </div>
      </div>
    </Page>
  );
}

/* ================= ชุดเอกสารค่าสาธารณูปโภค (3 หน้า) ================= */
export type UtilRow = { month: string; water: number; electric: number; internet: number; misc: number };

export type UtilData = {
  /** เลข บค ของรายการ — ใช้เป็น "ที่" อัตโนมัติ */
  ref: string;
  docDate: string;
  /** เลขหนังสือที่พิมพ์เอง (ถ้าเว้นว่างจะใช้เลข บค) */
  docNo: string;
  /** ชื่อโครงการที่ใส่ในบรรทัด "แผนงาน การจัดการศึกษาขั้นพื้นฐาน งาน/โครงการ ..." */
  projectName: string;
  /** จำนวนฉบับหลักฐานการขอเบิกที่แนบ (ค่าอัตโนมัติ = 2 ฉบับต่อเดือน หรือที่ผู้ใช้แก้เอง) */
  evidenceCount: number;
  amount: number;
  rows: UtilRow[];
  payerName: string;
  bank: string;
  budget: number;
  previous: number;
  finance: Person;
  director: Person;
  school: DocData["school"];
};

const district = "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาลำพูนเขต 2";
const money = (n: number) => (n ? formatMoney(n) : "");
const rowTotal = (r: UtilRow) => r.water + r.electric + r.internet + r.misc;
const utilNo = (u: UtilData) => u.docNo.trim() || u.ref;
/** "ประจำเดือนตุลาคมและพฤศจิกายน พ.ศ. 2569" (ว่างถ้ายังไม่ได้กรอกเดือน) */
const monthsText = (u: UtilData) => {
  const t = thaiMonthsText(u.rows.map((r) => r.month), u.docDate);
  return t ? `ประจำเดือน${t}` : "";
};
const payerOf = (u: UtilData) => dots(u.payerName.trim(), "...................................");

function UtilRequestMemo({ u }: { u: UtilData }) {
  const amt = formatMoney(u.amount);
  const remaining = u.budget - u.previous - u.amount;
  const months = monthsText(u);
  return (
    <Memo
      school={schoolLine({ ...u.school })}
      no={utilNo(u)}
      date={u.docDate}
      subject="ขออนุมัติเบิกจ่ายเงินค่าสาธารณูปโภค"
      to={`ผู้อำนวยการ${u.school.name}`}
    >
      <p className="doc-enc"><b>สิ่งที่ส่งมาด้วย</b> หลักฐานการขอเบิก จำนวน {u.evidenceCount} ฉบับ</p>
      <p className="indent">
        ด้วย{payerOf(u)}ได้สำรองจ่ายค่าสาธารณูปโภคของ{u.school.name}{months ? ` ${months}` : ""} ไปก่อนแล้ว เป็นเงิน {amt} บาท ({thaiBahtText(u.amount)})
        จึงขออนุมัติเบิกจ่ายเงินคืน ตามหลักฐานการขอเบิกที่แนบมาพร้อมนี้ จำนวน {u.evidenceCount} ฉบับ โดยมีรายละเอียดทางการเงิน ดังนี้
      </p>
      <p className="item nj">แผนงาน การจัดการศึกษาขั้นพื้นฐาน งาน/โครงการ {plan(u.projectName) || ".................."}</p>
      <p className="item nj">หมวด เงินอุดหนุน รายการ ค่าสาธารณูปโภค (งบค่าใช้จ่ายรายหัวนักเรียน)</p>
      <p className="item nj">ได้รับจัดสรรงบประมาณ {formatMoney(u.budget)} บาท</p>
      <p className="item nj">เบิกครั้งก่อน {formatMoney(u.previous)} บาท เบิกครั้งนี้ {amt} บาท ({thaiBahtText(u.amount)}) คงเหลือ {formatMoney(remaining)} บาท</p>
      <p className="indent">
        เจ้าหน้าที่การเงินได้ตรวจสอบหลักฐานแล้ว เห็นว่าถูกต้องครบถ้วน และเป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ
        พ.ศ. 2560 และที่แก้ไขเพิ่มเติม
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</p>
      <Sign label="เจ้าหน้าที่การเงิน" p={u.finance} date={u.docDate} />
      <Approve title="ความเห็นของผู้อำนวยการ">
        <Opt>อนุมัติให้เบิกจ่ายตามเสนอ</Opt>
        <Reason label="ไม่อนุมัติ เนื่องจาก" />
        <Sign label="" p={u.director} />
      </Approve>
    </Memo>
  );
}

function UtilEvidence({ u }: { u: UtilData }) {
  const sum = (f: (r: UtilRow) => number) => u.rows.reduce((s, r) => s + f(r), 0);
  const schoolShort = u.school.name.replace(/^โรงเรียน/, "");
  return (
    <Page land extra="util-ev">
      <p className="center"><b>ค่าสาธารณูปโภค แผนงบประมาณเงินอุดหนุนค่าใช้จ่ายรายหัวนักเรียนระดับประถมศึกษา</b></p>
      <p className="center"><b>{u.school.name} {district}</b></p>
      <table className="doc-table small">
        <thead>
          <tr>
            <th style={{ width: "4%" }}>ที่</th><th style={{ width: "11%" }}>โรงเรียน</th><th style={{ width: "7%" }}>เดือน</th>
            <th style={{ width: "9%" }}>ค่าน้ำประปา</th><th style={{ width: "9%" }}>ค่าไฟฟ้า</th><th style={{ width: "9%" }}>ค่าอินเทอร์เน็ต</th><th style={{ width: "9%" }}>ค่าใช้จ่ายเบ็ดเตล็ด</th>
            <th style={{ width: "10%" }}>รวม</th><th style={{ width: "14%" }}>ผู้สำรองจ่าย</th><th style={{ width: "18%" }}>เลขที่บัญชี</th>
          </tr>
        </thead>
        <tbody>
          {u.rows.map((r, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td><td>{schoolShort}</td><td className="center">{r.month}</td>
              <td className="right">{money(r.water)}</td><td className="right">{money(r.electric)}</td>
              <td className="right">{money(r.internet)}</td><td className="right">{money(r.misc)}</td>
              <td className="right">{formatMoney(rowTotal(r))}</td>
              {i === 0 ? <td rowSpan={u.rows.length}>{u.payerName}</td> : null}
              {i === 0 ? <td rowSpan={u.rows.length}>{u.bank}</td> : null}
            </tr>
          ))}
          <tr className="doc-total">
            <td colSpan={3} className="center"><b>รวม</b></td>
            <td className="right">{money(sum((r) => r.water))}</td><td className="right">{money(sum((r) => r.electric))}</td>
            <td className="right">{money(sum((r) => r.internet))}</td><td className="right">{money(sum((r) => r.misc))}</td>
            <td className="right"><b>{formatMoney(sum(rowTotal))}</b></td><td /><td />
          </tr>
        </tbody>
      </table>
      <div className="doc-sign-row"><div /><Sign label="ผู้ขอเบิก" p={{ name: u.payerName, pos: "" }} /></div>
    </Page>
  );
}

function UtilApproval({ u }: { u: UtilData }) {
  const amt = formatMoney(u.amount);
  return (
    <Page extra="util-ap-page">
      <p className="center"><b>ใบขออนุมัติเบิกเงินค่าสาธารณูปโภค</b></p>
      <p className="right">เลขที่ {utilNo(u)}</p>
      <p className="right">วันที่ {formatThaiDate(u.docDate)}</p>
      <p className="indent">
        ข้าพเจ้า {payerOf(u)} ได้สำรองจ่ายเงินส่วนตัวเป็นค่าสาธารณูปโภคของ{u.school.name}{monthsText(u) ? ` ${monthsText(u)}` : ""} ไปก่อนแล้ว เป็นเงิน {amt} บาท ({thaiBahtText(u.amount)})
        จึงขออนุมัติเบิกเงินคืนจากรายการค่าสาธารณูปโภค ตามหลักฐานการขอเบิกที่แนบ จำนวน {u.evidenceCount} ฉบับ
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</p>
      <Sign label="ผู้ขอเบิก" p={{ name: u.payerName, pos: "" }} date={u.docDate} />
      <table className="doc-table doc-ap">
        <tbody>
          <tr>
            <td style={{ width: "50%" }}>
              <div className="doc-ap-cell">
                <p><b>ความเห็นเจ้าหน้าที่การเงิน</b></p>
                <Opt on>เห็นควรอนุมัติให้จ่ายเงินจากรายการค่าสาธารณูปโภค เป็นเงิน {amt} บาท</Opt>
                <Reason label="ไม่เห็นควร เนื่องจาก" extra={3} />
                <Sign label="เจ้าหน้าที่การเงิน" p={u.finance} />
              </div>
            </td>
            <td style={{ width: "50%" }}>
              <div className="doc-ap-cell">
                <p><b>ความเห็นผู้บริหารสถานศึกษา</b></p>
                <Opt>อนุมัติให้จ่ายเงินได้</Opt>
                <Reason label="ไม่อนุมัติ เนื่องจาก" extra={3} />
                <Sign label="" p={u.director} />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </Page>
  );
}

export type MemoData = {
  docNo: string;
  docDate: string;
  subject: string;
  to: string;
  /** สิ่งที่ส่งมาด้วย (ว่าง = ไม่แสดงบรรทัดนี้) */
  enclosure: string;
  /** ย่อหน้าเนื้อความ เรียงตามลำดับ (ย่อหน้าว่างจะไม่พิมพ์) */
  paragraphs: string[];
  signer: Person;
  school: DocData["school"];
};

function GeneralMemo({ m }: { m: MemoData }) {
  return (
    <Memo school={schoolLine(m.school)} no={m.docNo} date={m.docDate} subject={m.subject} to={m.to}>
      {m.enclosure.trim() ? <p className="doc-enc"><b>สิ่งที่ส่งมาด้วย</b> {m.enclosure}</p> : null}
      {m.paragraphs.filter((t) => t.trim()).map((t, i) => <p key={i} className="indent">{t}</p>)}
      <Sign label="" p={m.signer} />
    </Memo>
  );
}

export const memoTitles = ["บันทึกข้อความ"] as const;
export function renderMemoDocument(m: MemoData) {
  return <GeneralMemo m={m} />;
}

export const utilityTitles = ["บันทึกข้อความขออนุมัติเบิก", "หลักฐานขอเบิก (ตาราง)", "ใบขออนุมัติเบิกและความเห็น"] as const;

export function renderUtilityDocument(index: number, u: UtilData) {
  if (index === 0) return <UtilRequestMemo u={u} />;
  if (index === 1) return <UtilEvidence u={u} />;
  return <UtilApproval u={u} />;
}

/* ---------- ชุดเอกสารเบิกจ่ายเงินอุดหนุนอาหารกลางวัน (จ้างเหมาทำอาหารกลางวัน) ---------- */
export type LunchRow = { date: string; menu: string; /** ที่อยู่รูปอาหารของวันนั้น (ถ้ามี) */ photo?: string | undefined };
export type LunchData = {
  ref: string;
  docDate: string;
  contractNo: string;
  contractDate: string;
  /** วงเงินตามสัญญาจ้างทั้งสัญญา (ใช้ในใบตรวจรับการจัดจ้าง) */
  contractTotal: number;
  periodNo: string;
  contractor: { name: string; address: string; taxId: string };
  students: number;
  rate: number;
  /** อัตราหักภาษี ณ ที่จ่าย (%) */
  whtRate: number;
  rows: LunchRow[];
  /** คณะกรรมการตรวจรับ: [0] = ประธาน */
  committee: Person[];
  projectNo: string;
  contractCtrlNo: string;
  inspectCtrlNo: string;
  schoolTaxId: string;
  officer: Person;
  head: Person;
  director: Person;
  payer: Person;
  school: DocData["school"];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
export const lunchDayAmount = (l: Pick<LunchData, "students" | "rate">) => r2(l.students * l.rate);
export const lunchTotal = (l: LunchData) => r2(l.rows.length * lunchDayAmount(l));
/** ภาษีหัก ณ ที่จ่าย = ยอดรวม × อัตรา% ปัดเป็นสตางค์ (ไม่ตัดทิ้ง) */
export const lunchTax = (l: LunchData) => Math.round(lunchTotal(l) * l.whtRate) / 100;
export const lunchNet = (l: LunchData) => r2(lunchTotal(l) - lunchTax(l));

const lunchSorted = (l: LunchData) => l.rows.filter((r) => r.date).slice().sort((a, b) => a.date.localeCompare(b.date));
/** "1 เดือน ตุลาคม พ.ศ. 2569" */
const longDate = (iso: string) => { const d = dateParts(iso); return d.day ? `${d.day} เดือน ${d.month} พ.ศ. ${d.year}` : ".........................."; };
const shortDate = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ""); return m ? `${Number(m[3])}/${Number(m[2])}/${String((Number(m[1]) + 543) % 100).padStart(2, "0")}` : ""; };
const lunchMonth = (l: LunchData) => { const last = lunchSorted(l).at(-1)?.date || l.docDate; const d = dateParts(last); return `${d.month} ${d.year}`.trim(); };
const lunchPeriod = (l: LunchData) => { const r = lunchSorted(l); return `ระหว่างวันที่ ${longDate(r[0]?.date ?? "")} ถึงวันที่ ${longDate(r.at(-1)?.date ?? "")}`; };
/** แยกเมนูทีละบรรทัด + ตัดเลขนำหน้าเดิมทิ้ง แล้วเรียงเลขใหม่ให้เอง (กัน "3 .เงาะ") */
const menuLines = (m: string) => m.split("\n").map((t) => t.replace(/^\s*\d+\s*[.)]?\s*/, "").trim()).filter(Boolean);
const intOrMoney = (n: number) => (Number.isInteger(n) ? n.toLocaleString("th-TH") : formatMoney(n));

function LunchMemo({ l }: { l: LunchData }) {
  const total = lunchTotal(l), tax = lunchTax(l), net = lunchNet(l);
  return (
    <Memo school={schoolLine(l.school)} no={pendingRef(l.ref)} date={l.docDate} subject="ขออนุมัติเบิกจ่าย (เงินอุดหนุนอาหารกลางวัน)" to={`ผู้อำนวยการ${l.school.name}`}>
      <p className="indent">
        ตามที่{l.school.name} ได้จ้างเหมาจัดทำอาหารกลางวัน จำนวน {l.rows.length} วัน ประจำเดือน {lunchMonth(l)} จากผู้รับจ้าง {dots(l.contractor.name, "...................")}
        {" "}เป็นจำนวนเงิน {formatMoney(total)} บาท ({thaiBahtText(total)}) ตามสัญญาจ้าง เลขที่ {dots(l.contractNo)} ลงวันที่ {longDate(l.contractDate)}
        {" "}จากเงินงบประมาณประเภท (เงินอุดหนุนอาหารกลางวัน) นั้น
      </p>
      <p className="indent">
        บัดนี้ ผู้รับจ้างได้ส่งมอบงานพัสดุถูกต้องครบถ้วนแล้ว ตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 มาตรา 56 วรรคหนึ่ง (2) (ข)
        {" "}และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 22 ข้อ 79 ข้อ 25 (5) และกฎกระทรวงกำหนดวงเงินการจัดซื้อจัดจ้างพัสดุ
        {" "}เห็นควรเบิกจ่ายให้แก่ผู้รับจ้าง ตามสัญญาจ้าง โดยมีรายละเอียดดังนี้
      </p>
      <div className="lunch-amt">
        <span>จำนวนเงินขอเบิก</span><span>{formatMoney(total)}</span><span>บาท</span>
        <span>ภาษีมูลค่าเพิ่ม</span><span>-</span><span>บาท</span>
        <span>มูลค่าสินค้า</span><span>-</span><span>บาท</span>
        <span>หัก ภาษี ณ ที่จ่าย</span><span>{formatMoney(tax)}</span><span>บาท</span>
        <span>ค่าปรับ (ถ้ามี)</span><span>-</span><span>บาท</span>
        <b>คงเหลือจ่ายจริง</b><b>{formatMoney(net)}</b><b>บาท</b>
      </div>
      <p className="indent">
        จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติจ่ายเงิน (เงินอุดหนุนอาหารกลางวัน) แก่ผู้รับจ้างจำนวน {formatMoney(net)} บาท ({thaiBahtText(net)})
      </p>
      <Sign tight aligned labelWidth="34mm" label="เจ้าหน้าที่พัสดุ" p={{ name: l.officer.name, pos: "" }} date={l.docDate} />
      <Sign tight aligned labelWidth="34mm" label="หัวหน้าเจ้าหน้าที่พัสดุ" p={{ name: l.head.name, pos: "" }} date={l.docDate} />
      <Approve title="ความเห็นของผู้บริหาร">
        <div className="lunch-dots" /><div className="lunch-dots" />
        <Sign tight aligned labelWidth="34mm" label="" p={l.director} date={l.docDate} />
      </Approve>
    </Memo>
  );
}

function LunchDelivery({ l }: { l: LunchData }) {
  const total = lunchTotal(l);
  return (
    <Page>
      <h1 className="center">ใบส่งมอบงาน</h1>
      <p className="center">(กรณีงานจ้างเหมาทั่วไป)</p>
      <p className="right">เขียนที่ {l.school.name}</p>
      <p className="right">วันที่ {longDate(l.docDate)}</p>
      <p><b>เรื่อง</b> ส่งมอบงานจ้าง</p>
      <p><b>เรียน</b> ผู้อำนวยการ{l.school.name}</p>
      <p className="indent">
        ตามที่ {l.school.name} ได้จัดจ้างให้ข้าพเจ้า {dots(l.contractor.name, "...................")} อยู่ที่ {dots(l.contractor.address, "...................")}
        {" "}จ้างเหมาทำอาหารกลางวัน ตามสัญญาจ้าง เลขที่ {dots(l.contractNo)} ลงวันที่ {longDate(l.contractDate)} ให้นักเรียนจำนวน {l.students} คน รับประทาน
        {" "}{lunchPeriod(l)} รวม {l.rows.length} วัน เป็นเงิน {formatMoney(total)} บาท ({thaiBahtText(total)})
      </p>
      <p className="indent">
        บัดนี้ ข้าพเจ้าได้ปฏิบัติงานจ้างดังกล่าวเสร็จเรียบร้อยแล้ว จึงขอส่งมอบงานจ้าง เพื่อตรวจรับ และขอเบิกเงิน เป็นเงิน {formatMoney(total)} บาท ({thaiBahtText(total)}) ต่อไป
      </p>
      <p className="center" style={{ marginTop: "8mm" }}>ขอแสดงความนับถือ</p>
      <Sign label="" p={{ name: l.contractor.name, pos: "" }} />
    </Page>
  );
}

function LunchInspection({ l }: { l: LunchData }) {
  const total = lunchTotal(l);
  const day = lunchDayAmount(l);
  const rows = lunchSorted(l);
  return (
    <Page tight>
      <h1 className="center">ใบตรวจรับพัสดุ</h1>
      <p className="right">เขียนที่ {l.school.name}</p>
      <p className="right">วันที่ {longDate(l.docDate)}</p>
      <p className="indent">
        ตามที่ {l.school.name} สังกัดสำนักงานเขตพื้นที่การศึกษาประถมศึกษาลำพูน เขต 2 ได้ตกลงจ้าง {dots(l.contractor.name, "...................")} จัดทำอาหารกลางวันให้นักเรียนรับประทาน
        {" "}ตามสัญญาจ้าง เลขที่ {dots(l.contractNo)} ลงวันที่ {longDate(l.contractDate)} ประจำเดือน {lunchMonth(l)}
      </p>
      <p className="indent">บัดนี้ ผู้รับจ้างได้ส่งมอบวัสดุทุกวันตามข้อตกลง และคณะกรรมการตรวจรับพัสดุได้ตรวจรับไว้ถูกต้องตามสัญญาจ้างแล้ว ดังนี้</p>
      <table className={`doc-table lunch-tbl${rows.length > 10 ? " small" : ""}`}>
        <colgroup>
          <col style={{ width: "8mm" }} /><col style={{ width: "17mm" }} /><col /><col style={{ width: "22mm" }} /><col style={{ width: "14mm" }} /><col style={{ width: "20mm" }} /><col style={{ width: "22mm" }} />
        </colgroup>
        <thead>
          <tr>
            <th>ที่</th><th>วัน/เดือน/ปี</th><th>รายการอาหาร</th><th>จำนวนเงิน (บาท)</th><th>จำนวน นร. (คน)</th><th>ผู้ส่งมอบ</th><th>ผู้ตรวจรับ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td>
              <td className="center">{shortDate(r.date)}</td>
              <td>{menuLines(r.menu).map((m, k) => <div key={k}>{k + 1}. {m}</div>)}</td>
              <td className="right">{intOrMoney(day)}</td>
              <td className="center">{l.students}</td>
              <td><div className="lunch-sg"><i /></div></td>
              <td>{[1, 2, 3].map((k) => <div key={k} className="lunch-sg">{k}<i /></div>)}</td>
            </tr>
          ))}
          <tr className="doc-total">
            <td colSpan={3} className="right"><b>รวม {rows.length} วัน</b></td>
            <td className="right"><b>{intOrMoney(total)}</b></td>
            <td colSpan={3} />
          </tr>
        </tbody>
      </table>
      <p className="doc-note"><b>หมายเหตุ</b> ทั้งนี้รายการอาหารแต่ละวันอาจมีการยืดหยุ่นได้ ในกรณีวัตถุดิบในการปรุงอาหารผู้รับจ้างเหมาไม่สามารถจัดหาซื้อในตลาดท้องถิ่นได้</p>
    </Page>
  );
}

const PHOTOS_PER_PAGE = 6;
/** ภาพประกอบการตรวจรับ: ตารางเดิม ตัดคอลัมน์จำนวนเงิน/นร./ลายเซ็น แล้วใส่ภาพอาหารรายวัน (หน้าละ 6 วัน) */
function LunchPhotos({ l }: { l: LunchData }) {
  const rows = lunchSorted(l);
  const pages: (typeof rows)[] = [];
  for (let i = 0; i < rows.length; i += PHOTOS_PER_PAGE) pages.push(rows.slice(i, i + PHOTOS_PER_PAGE));
  if (!pages.length) pages.push([]);
  return (
    <>
      {pages.map((chunk, p) => (
        <Page tight key={p}>
          <h1 className="center">ภาพประกอบการตรวจรับพัสดุ (อาหารกลางวัน)</h1>
          <p className="center">ประจำเดือน {lunchMonth(l)} · {l.school.name}{pages.length > 1 ? ` · แผ่นที่ ${p + 1}/${pages.length}` : ""}</p>
          <table className="doc-table lunch-tbl" style={{ marginTop: "3mm" }}>
            <colgroup><col style={{ width: "9mm" }} /><col style={{ width: "17mm" }} /><col /><col style={{ width: "58mm" }} /></colgroup>
            <thead><tr><th>ที่</th><th>วัน/เดือน/ปี</th><th>รายการอาหาร</th><th>ภาพอาหารกลางวัน</th></tr></thead>
            <tbody>
              {chunk.map((r, i) => (
                <tr key={i}>
                  <td className="center">{p * PHOTOS_PER_PAGE + i + 1}</td>
                  <td className="center">{shortDate(r.date)}</td>
                  <td>{menuLines(r.menu).map((m, k) => <div key={k}>{k + 1}. {m}</div>)}</td>
                  <td><div className="lunch-ph">{r.photo ? <img src={r.photo} alt="" /> : null}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Page>
      ))}
    </>
  );
}

function LunchPropose({ l }: { l: LunchData }) {
  const total = lunchTotal(l);
  return (
    <Page>
      <p><b>เรียน</b> ผู้อำนวยการ{l.school.name}</p>
      <p className="indent">
        เพื่อโปรดทราบผลการตรวจรับพัสดุ และขออนุมัติจ่ายเงินให้ผู้รับจ้าง งวดที่ {dots(l.periodNo, "....")} ประจำเดือน {lunchMonth(l)} {lunchPeriod(l)}
        {" "}รวมเป็นเงิน {formatMoney(total)} บาท ({thaiBahtText(total)})
      </p>
      <Sign aligned labelWidth="34mm" label="เจ้าหน้าที่พัสดุ" p={{ name: l.officer.name, pos: "" }} date={l.docDate} />
      <Sign aligned labelWidth="34mm" label="หัวหน้าเจ้าหน้าที่พัสดุ" p={{ name: l.head.name, pos: "" }} date={l.docDate} />
      <Approve title="ความเห็นของผู้บริหารสถานศึกษา">
        <Opt>ทราบผลการตรวจรับพัสดุ</Opt>
        <Opt>อนุมัติ</Opt>
        <Sign aligned labelWidth="34mm" label="" p={l.director} date={l.docDate} />
      </Approve>
    </Page>
  );
}

function LunchReceipt({ l }: { l: LunchData }) {
  const total = lunchTotal(l), tax = lunchTax(l);
  const baht = Math.floor(total + 1e-9), satang = Math.round((total - baht) * 100);
  const r = lunchSorted(l);
  const d1 = dateParts(r[0]?.date ?? ""), d2 = dateParts(r.at(-1)?.date ?? "");
  return (
    <Page>
      <p className="right">{pendingRef(l.ref)}</p>
      <h1 className="center">ใบสำคัญรับเงิน</h1>
      <p className="right">{l.school.name}</p>
      <p className="right">วันที่ {longDate(l.docDate)}</p>
      <p className="indent">
        ข้าพเจ้า {dots(l.contractor.name, "...................")} บ้านเลขที่ {dots(l.contractor.address, "...................")} ได้รับเงินจาก {l.school.name} ดังมีรายการต่อไปนี้
      </p>
      <table className="doc-table lunch-rc">
        <colgroup><col style={{ width: "12mm" }} /><col /><col style={{ width: "26mm" }} /><col style={{ width: "19mm" }} /><col style={{ width: "22mm" }} /></colgroup>
        <thead>
          <tr><th rowSpan={2}>ที่</th><th rowSpan={2}>รายการ</th><th colSpan={2}>จำนวนเงิน</th><th rowSpan={2}>หมายเหตุ</th></tr>
          <tr><th>บาท</th><th>สตางค์</th></tr>
        </thead>
        <tbody>
          <tr className="lunch-rc-body">
            <td className="center" style={{ verticalAlign: "top" }}>1</td>
            <td style={{ verticalAlign: "top" }}>
              <div>ข้าพเจ้าได้รับเงินค่าอาหารกลางวันจาก{l.school.name} ประจำเดือน {lunchMonth(l)}</div>
              <div>โดยนักเรียน จำนวน {l.students} คน คนละ {l.rate} บาท</div>
              <div>รวม {l.rows.length} วัน ระหว่างวันที่ {d1.day} – {d2.day} {d2.month} {d2.year}</div>
              <div>(หัก ภาษี ณ ที่จ่าย {formatMoney(tax)} บาท)</div>
            </td>
            <td className="right" style={{ verticalAlign: "top" }}>{baht.toLocaleString("th-TH")}</td>
            <td className="center" style={{ verticalAlign: "top" }}>{String(satang).padStart(2, "0")}</td>
            <td />
          </tr>
          <tr className="doc-total">
            <td colSpan={2} className="center"><b>รวม</b></td>
            <td className="right"><b>{baht.toLocaleString("th-TH")}</b></td>
            <td className="center"><b>{String(satang).padStart(2, "0")}</b></td>
            <td />
          </tr>
        </tbody>
      </table>
      <p className="center" style={{ marginTop: "2mm" }}>({thaiBahtText(total)})</p>
      <Sign aligned label="ผู้รับเงิน" p={{ name: l.contractor.name, pos: "" }} />
      <Sign aligned label="ผู้จ่ายเงิน" p={l.payer} />
    </Page>
  );
}

function LunchTaxCert({ l }: { l: LunchData }) {
  const total = lunchTotal(l), tax = lunchTax(l);
  const last = lunchSorted(l).at(-1)?.date || l.docDate;
  return (
    <Page>
      <h1 className="center">หนังสือรับรองการหักภาษี ณ ที่จ่าย</h1>
      <p className="right">แบบ 4235</p>
      <div className="lunch-box">
        <p><b>ผู้มีหน้าที่หักภาษี ณ ที่จ่าย :</b></p>
        <p>ส่วนราชการ{l.school.name} {l.school.area}</p>
        <p>เลขประจำตัวผู้เสียภาษี {dots(l.schoolTaxId, ".....................")}</p>
        <p>ที่อยู่ {l.school.address1} {l.school.address2}</p>
        <p style={{ marginTop: "2mm" }}>ขอรับรองว่าได้หักเงิน ณ ที่จ่าย ตามสัญญาจ้างเลขที่ {dots(l.contractNo)} ลงวันที่ {formatThaiDate(l.contractDate)}</p>
        <p style={{ marginTop: "4mm" }}><b>ผู้ถูกหักภาษี ณ ที่จ่าย :</b></p>
        <p>ชื่อ {dots(l.contractor.name, "...................")}</p>
        <p>เลขประจำตัวประชาชน / เลขประจำตัวผู้เสียภาษี {dots(l.contractor.taxId, "...................")}</p>
        <p>ที่อยู่ {dots(l.contractor.address, "...................")}</p>
      </div>
      <table className="doc-table lunch-tax">
        <colgroup><col style={{ width: "50mm" }} /><col /><col style={{ width: "28mm" }} /><col style={{ width: "28mm" }} /><col style={{ width: "22mm" }} /></colgroup>
        <thead><tr><th>ประเภทภาษี</th><th>ประเภทเงินที่ได้จ่าย</th><th>วันเดือนปีที่จ่าย</th><th>จำนวนเงินได้</th><th>ภาษี</th></tr></thead>
        <tbody>
          <tr>
            <td style={{ verticalAlign: "top" }}>
              <p><Check />ภาษีเงินได้นิติบุคคล</p>
              <p><Check on />ภาษีเงินได้บุคคลธรรมดา</p>
              <p><Check />ค่าปรับ</p>
            </td>
            <td style={{ verticalAlign: "top" }}>ค่าจ้างเหมาทำอาหารกลางวัน</td>
            <td className="center" style={{ verticalAlign: "top" }}>{formatThaiDate(last)}</td>
            <td className="right" style={{ verticalAlign: "top" }}>{formatMoney(total)}</td>
            <td className="right" style={{ verticalAlign: "top" }}>{formatMoney(tax)}</td>
          </tr>
          <tr className="doc-total"><td colSpan={4} className="center"><b>รวม</b></td><td className="right"><b>{formatMoney(tax)}</b></td></tr>
        </tbody>
      </table>
      <p style={{ marginTop: "3mm" }}>รวมเงินภาษี (ตัวอักษร) {thaiBahtText(tax)}</p>
      <Sign aligned label="" p={l.director} date={l.docDate} />
    </Page>
  );
}

function LunchEgp({ l }: { l: LunchData }) {
  const ref = useRef<HTMLElement>(null);
  const total = lunchTotal(l);
  const chair = l.committee[0], members = l.committee.slice(1);
  return (
    <Page innerRef={ref}>
      <h1 className="center">ใบตรวจรับการจัดจ้าง</h1>
      <p className="right">วันที่ {formatThaiDate(l.docDate)}</p>
      <p className="indent">
        ตามสัญญาจ้าง เลขที่ {dots(l.contractNo)} ลงวันที่ {formatThaiDate(l.contractDate)} {l.school.name} ได้ตกลงจ้างเหมาบริการ กับ {dots(l.contractor.name, "...................")}
        {" "}สำหรับโครงการจ้างเหมาทำอาหารกลางวันนักเรียน {l.school.name} โดยวิธีเฉพาะเจาะจง เป็นจำนวนเงินทั้งสิ้น {formatMoney(l.contractTotal)} บาท ({thaiBahtText(l.contractTotal)})
      </p>
      <p className="indent">คณะกรรมการตรวจรับพัสดุ ได้ตรวจรับงานงวดงานที่ {dots(l.periodNo, "....")} แล้ว ผลปรากฏดังนี้</p>
      <div className="lunch-egp">
        <p>๑. ผลการตรวจรับ</p>
        <p className="sub"><Check on />ถูกต้อง</p>
        <p className="sub2"><Check on />ครบถ้วนตามสัญญา</p>
        <p className="sub2"><Check />ไม่ครบถ้วนตามสัญญา</p>
        <p style={{ marginTop: "3mm" }}>๒. ค่าปรับ</p>
        <p className="sub"><Check />มีค่าปรับ</p>
        <p className="sub"><Check on />ไม่มีค่าปรับ</p>
        <p style={{ marginTop: "3mm" }}>๓. การเบิกจ่ายเงิน</p>
        <p className="sub"><Check on />เบิกจ่ายเงิน เป็นจำนวนเงินทั้งสิ้น {formatMoney(total)} บาท</p>
      </div>
      <Sign aligned labelWidth="30mm" label="ประธานกรรมการฯ" p={{ name: chair?.name ?? "", pos: "" }} />
      {members.map((m, i) => <Sign key={i} aligned labelWidth="30mm" label="กรรมการ" p={{ name: m.name, pos: "" }} />)}
      <div className="lunch-egp-note">
        <p><b>หมายเหตุ :</b> เลขที่โครงการ {dots(l.projectNo, "...............")}</p>
        <p className="pad">เลขคุมสัญญา {dots(l.contractCtrlNo, "...............")}</p>
        <p className="pad">เลขคุมตรวจรับ {dots(l.inspectCtrlNo, "...............")}</p>
      </div>
      <div className="doc-sign-row lunch-sign">
        <div>
          <Opt>ทราบ</Opt>
          <Sign label="" p={{ name: l.head.name, pos: "หัวหน้าเจ้าหน้าที่พัสดุ" }} />
        </div>
        <div>
          <Opt>เห็นชอบ</Opt>
          <Sign label="" p={l.director} date={l.docDate} />
        </div>
      </div>
    </Page>
  );
}

export const lunchTitles = [
  "บันทึกข้อความขออนุมัติเบิกจ่าย",
  "ใบส่งมอบงาน",
  "ใบตรวจรับพัสดุ (ตารางรายวัน)",
  "ภาพประกอบการตรวจรับ (ภาพอาหารรายวัน)",
  "เสนอผู้อำนวยการ (ทราบผลตรวจรับ/อนุมัติ)",
  "ใบสำคัญรับเงิน",
  "หนังสือรับรองการหักภาษี ณ ที่จ่าย",
  "ใบตรวจรับการจัดจ้าง",
] as const;

export function renderLunchDocument(index: number, l: LunchData) {
  switch (index) {
    case 0: return <LunchMemo l={l} />;
    case 1: return <LunchDelivery l={l} />;
    case 2: return <LunchInspection l={l} />;
    case 3: return <LunchPhotos l={l} />;
    case 4: return <LunchPropose l={l} />;
    case 5: return <LunchReceipt l={l} />;
    case 6: return <LunchTaxCert l={l} />;
    default: return <LunchEgp l={l} />;
  }
}

/* ================= ชุดเอกสารจัดจ้าง (ใช้คำว่า "จ้าง/ผู้รับจ้าง" ตามแบบของโรงเรียน) ================= */
/** ตัดคำว่า "จ้างเหมา/จ้าง" หน้าชื่อรายการ เพื่อไม่ให้ประโยคซ้ำเป็น "จ้างเหมาจ้างเหมา..." */
const bareWork = (n: string) => n.trim().replace(/^(จ้างเหมา|จ้าง)\s*/, "");
const hireWork = (d: DocData) => {
  const names = d.items.map((i) => bareWork(i.name)).filter(Boolean);
  return names.length ? names.join(" และ ") : `บริการสำหรับ${projectLabel(d.project)}`;
};
const hireItemTitle = (n: string) => (/^จ้าง/.test(n.trim()) ? n.trim() : `จ้างเหมา${n.trim()}`);

/* 1. รายงานขอจ้าง */
function HireRequest({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  const why = purposeText(d.purpose);
  return (
    <MemoOf d={d} subject={`รายงานขอจ้าง ${d.project}`} to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ด้วย{d.school.name}มีความประสงค์จะจัดจ้างเหมา{hireWork(d)} จำนวน {d.items.length} รายการ เพื่อ{why}
        {" "}ซึ่งได้รับอนุมัติเงินจากแผนงาน การจัดการศึกษาขั้นพื้นฐาน งาน/โครงการ {plan(d.project)} เป็นเงิน {amt} บาท ({text})
        รายละเอียดปรากฏตามเอกสารแนบท้ายบันทึกข้อความนี้
      </p>
      <p className="indent">
        งานพัสดุได้ตรวจสอบแล้วเห็นว่าสามารถดำเนินการจัดจ้างได้ตามที่เสนอ ทั้งนี้ เป็นไปตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ
        พ.ศ. 2560 มาตรา 56 วรรคหนึ่ง (2) (ข) และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560
        ข้อ 22 ข้อ 25 (5) และข้อ 79 ประกอบกับกฎกระทรวงกำหนดวงเงินการจัดซื้อจัดจ้างพัสดุโดยวิธีเฉพาะเจาะจง
        วงเงินการจัดซื้อจัดจ้างที่ไม่ทำข้อตกลงเป็นหนังสือ และวงเงินการจัดซื้อจัดจ้างในการแต่งตั้งผู้ตรวจรับพัสดุ พ.ศ. 2560
        ข้อ 1 และข้อ 5 จึงขอรายงานขอจ้าง ดังนี้
      </p>
      <p className="item">1. เหตุผลและความจำเป็นที่ต้องจ้าง คือ {why}</p>
      <p className="item">2. รายละเอียดของงานที่จะจ้าง ปรากฏตามเอกสารแนบท้ายบันทึกข้อความนี้</p>
      <p className="item">3. ราคากลางของงานที่จะจ้าง เป็นเงิน {amt} บาท</p>
      <p className="item">4. วงเงินที่จะขอจ้างครั้งนี้ เป็นเงิน {amt} บาท ({text})</p>
      <p className="item">5. กำหนดเวลาที่ต้องการให้งานแล้วเสร็จ ภายใน {d.days} วัน นับถัดจากวันที่ลงนามในใบสั่งจ้าง</p>
      <p className="item">
        6. วิธีที่จะจ้าง จ้างโดยวิธีเฉพาะเจาะจง เนื่องจากเป็นการจัดจ้างที่มีการผลิต จำหน่าย หรือให้บริการทั่วไป
        และมีวงเงินในการจัดจ้างครั้งหนึ่งไม่เกิน 500,000 บาท ตามที่กำหนดในกฎกระทรวง
      </p>
      <p className="item">7. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ โดยใช้เกณฑ์ราคา</p>
      <p className="item">
        8. ข้อเสนออื่น ๆ เห็นควรแต่งตั้ง {person(d.inspector)} ตำแหน่ง {dots(d.inspector.pos, "...............")} เป็นผู้ตรวจรับพัสดุ
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดพิจารณา หากเห็นชอบโปรดดำเนินการ ดังนี้</p>
      <Opt on>เห็นชอบในรายงานขอจ้างดังกล่าวข้างต้น</Opt>
      <Opt on>อนุมัติแต่งตั้งผู้ตรวจรับพัสดุตามที่เสนอในข้อ 8</Opt>
      <Sign aligned label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรดำเนินการตามเสนอ</Opt>
        <Sign aligned label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>เห็นชอบและอนุมัติ</Opt>
        <Reason label="ไม่อนุมัติ เนื่องจาก" />
        <Sign aligned label="" p={d.director} date={d.docDate} />
      </Approve>
    </MemoOf>
  );
}

/* 2 และ 5. รายละเอียดแนบท้าย (งานจ้าง) */
function HireAttachment({ d, withSign }: { d: DocData; withSign: boolean }) {
  const blanks = Math.max(0, 10 - d.items.length);
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0);
  return (
    <Page>
      <p className="center"><b>รายละเอียดแนบท้ายบันทึกข้อความ ที่ {d.ref} ลงวันที่ {formatThaiDate(d.docDate)}</b></p>
      <p className="center"><b>งานจ้างเหมา จำนวน {d.items.length} รายการ</b></p>
      <p className="center"><b>{d.school.name} {d.school.area}</b></p>
      <table className="doc-table">
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: "9%" }}>ลำดับที่</th>
            <th rowSpan={2}>รายละเอียดของงานที่จะจ้าง</th>
            <th rowSpan={2} style={{ width: "13%" }}>จำนวนหน่วย</th>
            <th rowSpan={2} style={{ width: "24%" }}>
              <span className="doc-th-opt"><Check />ราคามาตรฐาน</span>
              <span className="doc-th-opt"><Check on />ราคาที่ได้มาจากการสืบจากท้องตลาด (หน่วยละ)</span>
            </th>
            <th colSpan={2}>จำนวนและวงเงินที่ขอจ้างครั้งนี้</th>
          </tr>
          <tr>
            <th style={{ width: "11%" }}>หน่วยละ</th>
            <th style={{ width: "13%" }}>จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((it, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td>
              <td>{hireItemTitle(it.name)}</td>
              <td className="center">{it.qty} {it.unit}</td>
              <td className="right">{formatMoney(it.price)}</td>
              <td className="right">{formatMoney(it.price)}</td>
              <td className="right">{formatMoney(it.qty * it.price)}</td>
            </tr>
          ))}
          {Array.from({ length: blanks }).map((_, i) => (
            <tr key={`b${i}`}><td>&nbsp;</td><td /><td /><td /><td /><td /></tr>
          ))}
          <tr>
            <td colSpan={5}><b>รวมเป็นเงินทั้งสิ้น</b> ({thaiBahtText(total)})</td>
            <td className="right"><b>{formatMoney(total)}</b></td>
          </tr>
        </tbody>
      </table>
      {withSign ? (
        <div className="doc-sign-row">
          <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
          <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
        </div>
      ) : null}
    </Page>
  );
}

/* 3. รายงานผลการพิจารณาและขออนุมัติสั่งจ้าง */
function HireResult({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  return (
    <MemoOf d={d} subject="รายงานผลการพิจารณาและขออนุมัติสั่งจ้าง" to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ตามที่ผู้อำนวยการ{d.school.name}ได้เห็นชอบรายงานขอจ้างเหมา{hireWork(d)} เป็นเงิน {amt} บาท ({text})
        ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 24 รายละเอียดปรากฏตามเอกสารแนบ นั้น
      </p>
      <p className="indent">
        เจ้าหน้าที่ได้เจรจาต่อรองราคากับ {dots(d.vendor.name)} ซึ่งประกอบอาชีพรับจ้างหรือให้บริการดังกล่าวโดยตรง ปรากฏว่าผู้รับจ้างเสนอราคาเป็นเงิน {amt} บาท ({text})
        จึงเห็นควรสั่งจ้างจากผู้รับจ้างรายดังกล่าว ทั้งนี้ เป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 79
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดทราบและพิจารณา หากเห็นชอบโปรดดำเนินการ ดังนี้</p>
      <Opt on>
        อนุมัติให้สั่งจ้างจาก {dots(d.vendor.name)} ในวงเงิน {amt} บาท ({text}) กำหนดแล้วเสร็จภายใน {d.days} วัน
      </Opt>
      <Opt on>ลงนามในใบสั่งจ้าง ดังเอกสารแนบ</Opt>
      <Sign aligned label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรอนุมัติตามเสนอ</Opt>
        <Sign aligned label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>อนุมัติ</Opt>
        <Opt>ลงนามแล้ว</Opt>
        <Reason label="ไม่อนุมัติ เนื่องจาก" />
        <Sign aligned label="" p={d.director} date={d.docDate} />
      </Approve>
    </MemoOf>
  );
}

/* 4. ใบสั่งจ้าง */
function HireOrder({ d }: { d: DocData }) {
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0);
  const net = d.vatIncluded ? Math.round((total / 1.07) * 100) / 100 : total;
  const vat = d.vatIncluded ? Math.round((total - net) * 100) / 100 : 0;
  return (
    <Page tight>
      <div className="doc-memo-head">
        <img src="/doc-logo.jpg" alt="ตราครุฑ" className="doc-logo" />
        <h1>ใบสั่งจ้าง</h1>
      </div>
      <div className="doc-two">
        <div>
          <p>ผู้รับจ้าง {d.vendor.name}</p>
          <p>ที่อยู่ {d.vendor.address1}</p>
          <p>{d.vendor.address2}</p>
          <p>โทรศัพท์ {d.vendor.phone}</p>
          <p>เลขประจำตัวผู้เสียภาษี {d.vendor.taxId}</p>
          <p>เลขที่บัญชีเงินฝากธนาคาร .....................</p>
          <p>ชื่อบัญชี .....................</p>
          <p>ธนาคาร .....................</p>
        </div>
        <div>
          <p>ใบสั่งจ้าง เลขที่ {d.ref}</p>
          <p>วันที่ {formatThaiDate(d.docDate)}</p>
          <p>{d.school.name}</p>
          <p>ที่อยู่ {d.school.address1}</p>
          <p>{d.school.address2}</p>
          <p>โทรศัพท์ {d.school.phone}</p>
        </div>
      </div>
      <p className="indent">
        ตามที่ {d.vendor.name} ได้เสนอราคาตามใบเสนอราคาเลขที่ {dots(d.vendor.quoteNo)} ลงวันที่ {formatThaiDate(d.vendor.quoteDate) || ".........."}
        {" "}ไว้ต่อ{d.school.name} และ{d.school.name}ได้ตกลงจ้างตามรายการดังต่อไปนี้ โดยการสั่งจ้างนี้อยู่ภายใต้เงื่อนไขดังต่อไปนี้
      </p>
      <table className="doc-table">
        <thead>
          <tr><th style={{ width: "8%" }}>ลำดับ</th><th>รายการจ้าง</th><th style={{ width: "10%" }}>จำนวน</th><th style={{ width: "10%" }}>หน่วย</th><th style={{ width: "15%" }}>ราคาต่อหน่วย (บาท)</th><th style={{ width: "15%" }}>จำนวนเงิน (บาท)</th></tr>
        </thead>
        <tbody>
          {d.items.map((it, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td><td>{hireItemTitle(it.name)}</td><td className="center">{it.qty}</td><td className="center">{it.unit}</td>
              <td className="right">{formatMoney(it.price)}</td><td className="right">{formatMoney(it.qty * it.price)}</td>
            </tr>
          ))}
          <tr><td colSpan={5} className="right">รวมเป็นเงิน</td><td className="right">{formatMoney(net)}</td></tr>
          <tr><td colSpan={5} className="right">ภาษีมูลค่าเพิ่ม</td><td className="right">{formatMoney(vat)}</td></tr>
          <tr><td colSpan={4}>({thaiBahtText(total)})</td><td className="right"><b>รวมเป็นเงินทั้งสิ้น</b></td><td className="right"><b>{formatMoney(total)}</b></td></tr>
        </tbody>
      </table>
      <p>1. กำหนดแล้วเสร็จภายใน {d.days} วัน นับถัดจากวันที่ผู้รับจ้างได้รับใบสั่งจ้าง</p>
      <p>2. ครบกำหนดแล้วเสร็จวันที่ {formatThaiDate(d.dueDate)}</p>
      <p>3. สถานที่ปฏิบัติงาน/ส่งมอบงาน ณ {d.school.name}</p>
      <p>4. ระยะเวลารับประกัน (ถ้ามี) .....................</p>
      <p>5. สงวนสิทธิ์ค่าปรับกรณีทำงานไม่แล้วเสร็จตามกำหนด โดยคิดค่าปรับเป็นรายวันในอัตราร้อยละ 0.10 ของราคางานจ้างที่ยังไม่ได้รับมอบ</p>
      <p>6. {d.school.name}สงวนสิทธิ์ที่จะไม่รับมอบ หากปรากฏว่างานที่ทำมีลักษณะไม่ตรงตามรายการที่ระบุไว้ในใบสั่งจ้าง</p>
      <div className="doc-sign-row">
        <Sign label="ผู้สั่งจ้าง" p={d.director} date={d.docDate} />
        <Sign label="ผู้รับใบสั่งจ้าง" p={{ name: d.vendor.repName || "...................", pos: d.vendor.repPos }} date={d.docDate} />
      </div>
    </Page>
  );
}

/* 6. ใบตรวจรับงานจ้าง */
function HireInspection({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  const what = hireWork(d);
  return (
    <Page>
      <h1 className="center">ใบตรวจรับงานจ้าง</h1>
      <p className="center">ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 175</p>
      <p className="right">เลขที่ {d.ref}</p>
      <p className="right">เขียนที่ {d.school.name}</p>
      <p className="right">วันที่ {formatThaiDate(d.inspectDate)}</p>
      <p className="indent">
        ตามที่{d.school.name}ได้จัดจ้างเหมา{what} จาก {d.vendor.name} ตามใบสั่งจ้างเลขที่ {d.ref}
        {" "}ลงวันที่ {formatThaiDate(d.docDate)} ครบกำหนดแล้วเสร็จวันที่ {formatThaiDate(d.dueDate)}
      </p>
      <p className="indent">
        บัดนี้ ผู้รับจ้างได้ส่งมอบงานจ้าง{what} ตามหนังสือส่งมอบงานของผู้รับจ้างเลขที่ {dots(d.vendor.deliveryNoteNo)} ลงวันที่ {formatThaiDate(d.inspectDate)}
      </p>
      <p className="indent">การจ้างรายนี้ไม่มีการสั่งแก้ไขเปลี่ยนแปลง</p>
      <p className="indent">
        ผู้ตรวจรับพัสดุได้ตรวจรับงานจ้างเมื่อวันที่ {formatThaiDate(d.inspectDate)} แล้ว ปรากฏว่าถูกต้องครบถ้วนตามใบสั่งจ้างทุกประการ
        {" "}โดยไม่มีการส่งมอบงานเกินกำหนด จึงไม่มีค่าปรับ (ค่าปรับ - บาท) ผู้รับจ้างจึงควรได้รับเงินเป็นจำนวน {amt} บาท ({text}) ตามใบสั่งจ้างเลขที่ {d.ref}
        {" "}จึงออกหนังสือสำคัญฉบับนี้ไว้ ณ วันที่ {formatThaiDate(d.inspectDate)}
      </p>
      <p className="indent">
        จึงขอเสนอรายงานต่อผู้อำนวยการ{d.school.name} เพื่อโปรดทราบ ตามข้อ 175 (4) แห่งระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560
      </p>
      <Sign label="ผู้ตรวจรับพัสดุ" p={d.inspector} date={d.inspectDate} />
      <p className="doc-to"><b>เรียน</b> ผู้อำนวยการ{d.school.name}</p>
      <p className="indent">
        เจ้าหน้าที่พัสดุได้ตรวจสอบแล้วเห็นว่า ผู้ตรวจรับพัสดุได้ตรวจรับงานจ้างถูกต้องและรับมอบงานดังกล่าวแล้ว จึงเห็นควรจ่ายเงินให้แก่ผู้รับจ้าง
        เป็นจำนวนเงิน {amt} บาท ({text}) ทั้งนี้ ภาษีมูลค่าเพิ่ม - บาท มูลค่างานจ้าง - บาท หักภาษี ณ ที่จ่าย - บาท คงเหลือจ่ายจริง - บาท
      </p>
      <div className="doc-sign-row">
        <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.inspectDate} />
        <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.inspectDate} />
      </div>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>ทราบการตรวจรับงานจ้าง</Opt>
        <Opt>อนุมัติให้จ่ายเงินได้</Opt>
        <Sign label="" p={d.director} date={d.inspectDate} />
      </Approve>
    </Page>
  );
}

/* 7. บันทึกข้อความส่งเบิกเงิน (ตามแบบ "จ้างเหมา... ส่งเบิกเงิน" ของโรงเรียน) */
function HireDisburseMemo({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  return (
    <Memo school={schoolLine(d.school)} no={d.ref} date={d.inspectDate} subject="ส่งเบิกเงิน" to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ฝ่ายพัสดุ ขอส่งเอกสารเพื่อเบิกจ่ายเงิน ตามที่ {d.school.name} ได้จ้างเหมา{hireWork(d)} ใน{d.project}
        {" "}โดยวิธีเฉพาะเจาะจงกับ{dots(d.vendor.name, "...................")} เป็นเงินทั้งสิ้น {amt} บาท ({text})
        {d.vatIncluded ? " ซึ่งได้เป็นราคารวมภาษีมูลค่าเพิ่มแล้ว" : ""} ตามใบสั่งจ้าง เลขที่ {d.ref} ลงวันที่ {formatThaiDate(d.docDate)} นั้น
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดดำเนินการเบิกจ่ายเงินให้ต่อไป</p>
      <Sign aligned label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.inspectDate} />
      <Sign aligned label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.inspectDate} />
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt>เห็นชอบ</Opt>
        <Opt>อนุมัติ</Opt>
        <Sign aligned label="" p={d.director} date={d.inspectDate} />
      </Approve>
    </Memo>
  );
}

/* 8. ใบสำคัญรับเงิน (แบบพิมพ์ของโรงเรียน — แนบเมื่อติ๊ก "แนบใบสำคัญรับเงิน") */
/** แยกที่อยู่ภาษาไทยเป็นช่องตามแบบฟอร์ม: บ้านเลขที่ หมู่ ตำบล อำเภอ จังหวัด (แยกไม่ได้ → ใส่ทั้งข้อความในช่องบ้านเลขที่) */
function splitThaiAddress(a1: string, a2: string) {
  const t = [a1, a2].filter(Boolean).join(" ").trim();
  const pick = (re: RegExp) => re.exec(t)?.[1]?.trim() ?? "";
  const house = pick(/^\s*(?:บ้านเลขที่\s*)?([\d๐-๙][\d๐-๙/-]*)/);
  const moo = pick(/(?:หมู่ที่|หมู่|ม\.)\s*([\d๐-๙]+)/);
  const tambon = pick(/(?:ตำบล|ต\.)\s*(\S+)/);
  const amphoe = pick(/(?:อำเภอ|อ\.)\s*(\S+)/);
  const province = pick(/(?:จังหวัด|จ\.)\s*([^\s\d]+)/);
  if (!house && !tambon && !amphoe && !province) return { house: t, moo: "", tambon: "", amphoe: "", province: "" };
  return { house, moo, tambon, amphoe, province };
}

type ReceiptRow = { text: ReactNode; amount: number };
/** ใบสำคัญรับเงินตามแบบพิมพ์ของโรงเรียน (ใช้ทั้งชุดจัดจ้างและอาหารกลางวัน) */
function ReceiptForm({ name, address1, address2, date, rows, total, school, payer }: {
  name: string; address1: string; address2: string; date: string; rows: ReceiptRow[]; total: number;
  school: DocData["school"]; payer?: Person | undefined;
}) {
  const split = (n: number) => { const baht = Math.floor(n + 1e-9); return { baht, satang: Math.round((n - baht) * 100) }; };
  const t = split(total);
  const a = splitThaiAddress(address1, address2);
  const dp = dateParts(date);
  const LINE = "1px dotted #444";
  const INK = "#1f3a5f";
  const fld = (v: string, extra?: CSSProperties): ReactNode => (
    <span style={{ borderBottom: LINE, minHeight: "6.4mm", padding: "0 2mm", ...extra }}>{v || "\u00a0"}</span>
  );
  const row: CSSProperties = { display: "flex", alignItems: "flex-end", gap: "2mm", marginTop: "1.6mm" };
  const cell: CSSProperties = { borderRight: `1px solid ${INK}`, borderBottom: "1px dashed #8a9bb0", height: "8mm", padding: "0 1.5mm", verticalAlign: "middle" };
  const head: CSSProperties = { background: "#e6edf5", border: `1px solid ${INK}`, padding: "1mm", textAlign: "center", fontWeight: 700 };
  const nRows = Math.max(12, rows.length);
  return (
    <Page>
      <h1 className="center" style={{ borderBottom: `1px solid ${INK}`, paddingBottom: "2mm" }}>ใบสำคัญรับเงิน</h1>
      <div style={{ ...row, justifyContent: "flex-end", marginTop: "4mm" }}>
        <span>วันที่</span>{fld(dp.day, { width: "16mm", textAlign: "center" })}
        <span>เดือน</span>{fld(dp.month, { width: "34mm", textAlign: "center" })}
        <span>พ.ศ.</span>{fld(dp.year, { width: "24mm", textAlign: "center" })}
      </div>
      <div style={row}><span>ข้าพเจ้า</span>{fld(name, { flex: 1 })}</div>
      <div style={row}>
        <span>บ้านเลขที่</span>{fld(a.house, { width: a.moo || a.tambon ? "28mm" : undefined, flex: a.moo || a.tambon ? undefined : 1 })}
        <span>หมู่</span>{fld(a.moo, { width: "16mm", textAlign: "center" })}
        <span>ตำบล</span>{fld(a.tambon, { flex: 1 })}
      </div>
      <div style={row}>
        <span>อำเภอ</span>{fld(a.amphoe, { width: "55mm" })}
        <span>จังหวัด</span>{fld(a.province, { flex: 1 })}
      </div>
      <div style={row}><span>ได้รับเงินจาก</span>{fld(school.name, { flex: 1 })}<span>ดังรายการต่อไปนี้</span></div>
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "5mm", border: `1px solid ${INK}` }}>
        <colgroup><col /><col style={{ width: "30mm" }} /><col style={{ width: "22mm" }} /></colgroup>
        <thead>
          <tr><th rowSpan={2} style={head}>รายการ</th><th colSpan={2} style={head}>จำนวนเงิน</th></tr>
          <tr><th style={head}>บาท</th><th style={head}>สตางค์</th></tr>
        </thead>
        <tbody>
          {Array.from({ length: nRows }).map((_, i) => {
            const r = rows[i];
            const amt = r ? split(r.amount) : null;
            return (
              <tr key={i}>
                <td style={{ ...cell, ...(r && typeof r.text !== "string" ? { height: "auto", padding: "1mm 1.5mm" } : {}) }}>{r ? r.text : "\u00a0"}</td>
                <td style={{ ...cell, textAlign: "right", ...(r && typeof r.text !== "string" ? { verticalAlign: "top" } : {}) }}>{amt ? amt.baht.toLocaleString("th-TH") : ""}</td>
                <td style={{ ...cell, textAlign: "center", borderRight: "none", ...(r && typeof r.text !== "string" ? { verticalAlign: "top" } : {}) }}>{amt ? (amt.satang ? String(amt.satang).padStart(2, "0") : "-") : ""}</td>
              </tr>
            );
          })}
          <tr style={{ background: "#e6edf5" }}>
            <td style={{ ...cell, textAlign: "right", fontWeight: 700, borderBottom: "none", borderTop: `1px solid ${INK}` }}>รวม</td>
            <td style={{ ...cell, textAlign: "right", fontWeight: 700, borderBottom: "none", borderTop: `1px solid ${INK}` }}>{t.baht.toLocaleString("th-TH")}</td>
            <td style={{ ...cell, textAlign: "center", fontWeight: 700, borderRight: "none", borderBottom: "none", borderTop: `1px solid ${INK}` }}>{t.satang ? String(t.satang).padStart(2, "0") : "-"}</td>
          </tr>
        </tbody>
      </table>
      <div style={{ display: "flex", alignItems: "center", gap: "4mm", marginTop: "5mm" }}>
        <b>จำนวนเงิน (ตัวอักษร)</b>
        <span style={{ flex: 1, background: "#eef2f7", borderBottom: `1px solid ${INK}`, padding: "1.5mm 3mm", minHeight: "8mm" }}>{thaiBahtText(total)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "6mm", marginTop: "16mm", textAlign: "center" }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1mm" }}>
            <span>(ลงชื่อ)</span><span style={{ flex: 1, borderBottom: LINE, minHeight: "6mm" }} /><span>ผู้รับเงิน</span>
          </div>
          <div>( {name || "..........................................................."} )</div>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1mm" }}>
            <span>(ลงชื่อ)</span><span style={{ flex: 1, borderBottom: LINE, minHeight: "6mm" }} /><span>ผู้จ่ายเงิน</span>
          </div>
          <div>( {payer?.name || "..........................................................."} )</div>
          {payer?.pos ? <div>{payer.pos}{school.name}</div> : null}
        </div>
      </div>
    </Page>
  );
}

function HireReceipt({ d }: { d: DocData }) {
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0) || d.amount;
  return (
    <ReceiptForm
      name={d.vendor.name} address1={d.vendor.address1} address2={d.vendor.address2} date={d.inspectDate}
      rows={d.items.map((it) => ({ text: `${hireItemTitle(it.name)} จำนวน ${it.qty} ${it.unit}${it.price ? ` หน่วยละ ${formatMoney(it.price)} บาท` : ""}`, amount: it.qty * it.price }))}
      total={total} school={d.school} payer={d.payer}
    />
  );
}

export const hireTitles = [
  "รายงานขอจ้าง",
  "รายละเอียดแนบท้าย",
  "รายงานผลการพิจารณา",
  "ใบสั่งจ้าง",
  "รายละเอียดแนบท้าย (แนบใบสั่งจ้าง)",
  "ใบตรวจรับงานจ้าง",
  "บันทึกข้อความส่งเบิกเงิน",
  "ใบสำคัญรับเงิน",
] as const;

export function renderHireDocument(index: number, d: DocData) {
  switch (index) {
    case 0: return <HireRequest d={d} />;
    case 1: return <HireAttachment d={d} withSign />;
    case 2: return <HireResult d={d} />;
    case 3: return <HireOrder d={d} />;
    case 4: return <HireAttachment d={d} withSign={false} />;
    case 5: return <HireInspection d={d} />;
    case 6: return <HireDisburseMemo d={d} />;
    default: return <HireReceipt d={d} />;
  }
}

export const documentTitles = [
  "รายงานขอซื้อ",
  "รายละเอียดแนบท้าย",
  "รายงานผลการพิจารณา",
  "ใบสั่งซื้อ",
  "รายละเอียดแนบท้าย (แนบใบสั่งซื้อ)",
  "ใบตรวจรับพัสดุ",
  "ใบเบิกพัสดุ",
] as const;

export function renderDocument(index: number, d: DocData) {
  switch (index) {
    case 0: return <PurchaseRequest d={d} />;
    case 1: return <Attachment d={d} withSign />;
    case 2: return <Result d={d} />;
    case 3: return <PurchaseOrder d={d} />;
    case 4: return <Attachment d={d} withSign={false} />;
    case 5: return <Inspection d={d} />;
    default: return <Requisition d={d} />;
  }
}

/*
 * รูปแบบบันทึกข้อความ (ยึดตามหนังสือสำนักนายกรัฐมนตรี ที่ นร 0106/ว 2019)
 *  - บันทึกข้อความ (.doc-page.memo): ขอบ บน 15mm ล่าง 20mm ซ้าย(กั้นหน้า) 30mm ขวา 20mm · ย่อหน้าเยื้อง 25mm · เว้นบรรทัด 6pt
 *  - เอกสารอื่น (ใบสั่งซื้อ ใบตรวจรับ ตารางแนบ): ขอบเดิม บน 12mm ล่าง 14mm ซ้าย 20mm ขวา 17mm (พิมพ์ด้วย @page margin 0)
 *  - ฟอนต์ TH Sarabun New 16pt, line-height 1.12, ครุฑสูง 15mm, "บันทึกข้อความ" 29pt ตัวหนา, หัวข้อ ส่วนราชการ/ที่/วันที่/เรื่อง 20pt ตัวหนา
 *  - ย่อหน้าจัดชิดสองข้าง, ช่องส่วนราชการ/ที่/วันที่ เป็นเส้นจุดไข่ปลา, เรื่องมีเส้นทึบใต้บรรทัด
 *  - ลายเซ็น: ชื่ออยู่กึ่งกลางเส้นประ · หน้าที่ล้นเล็กน้อยถูกย่อให้พอดี 1 แผ่นด้วย fitDocPages
 */
export const documentCss = `
@font-face{font-family:"TH Sarabun New";src:local("TH Sarabun New"),local("THSarabunNew"),url("/__l5e/assets-v1/b23ac8e0-ae1b-4a3a-9d51-be379d210205/th-sarabun-psk.woff") format("woff");font-weight:400 500}
@font-face{font-family:"TH Sarabun New";src:local("TH Sarabun New Bold"),local("THSarabunNew-Bold"),url("/__l5e/assets-v1/8715e2a4-7c23-4a0b-adfc-d2713fcb6606/th-sarabun-psk-bold.woff") format("woff");font-weight:600 900}
.doc-sheet{--doc-fs:16pt;font-family:"TH Sarabun New","TH SarabunPSK","Sarabun",sans-serif;font-size:var(--doc-fs);line-height:1.12;color:#000;background:#fff}
.doc-sheet *{box-sizing:border-box}
.doc-page{width:210mm;min-height:297mm;padding:12mm 17mm 14mm 20mm;background:#fff;margin:0 auto 12px;box-shadow:0 1px 6px rgba(0,0,0,.18);position:relative}
.doc-page p{margin:0}
.doc-page h1{font-size:20pt;margin:0;font-weight:700}
.doc-page b{font-weight:700}
.doc-page .indent,.doc-page .item{text-indent:16mm;margin-top:1mm}
.doc-body p{text-align:justify;text-justify:inter-word}
.doc-page .nj{text-align:left}
.doc-page .center{text-align:center}.doc-page .right{text-align:right}
.doc-memo-head{position:relative;height:15mm;margin-bottom:3mm}
.doc-memo-head .doc-logo{position:absolute;left:0;top:0;height:15mm;width:auto;object-fit:contain}
.doc-page .doc-memo-head h1{text-align:center;font-size:29pt;font-weight:700;line-height:15mm}
.doc-row{display:flex;align-items:flex-end;gap:2mm;white-space:nowrap}
.doc-row .grow{flex:1;border-bottom:1px dotted #000;min-height:.95em;line-height:.95;padding:0 1.5mm;overflow:hidden;white-space:nowrap}
.doc-page .doc-subj{border-bottom:1px solid #000;padding-bottom:1mm;margin-top:.5mm}
.doc-to{margin-top:3mm!important}.doc-body{margin-top:2mm}.doc-enc{margin-bottom:1mm!important}
.doc-table{width:100%;border-collapse:collapse;table-layout:auto;margin:3mm 0;font-size:var(--doc-fs)}
.doc-table th,.doc-table td{border:1px solid #000;padding:0 1.5mm;vertical-align:middle;height:8.5mm;overflow-wrap:anywhere}
.doc-table th{text-align:center;font-weight:700;line-height:1.05}
.doc-table tr{break-inside:avoid;page-break-inside:avoid}
.doc-table.small{font-size:calc(var(--doc-fs) - 2pt)}.doc-table.small th,.doc-table.small td{height:auto}
.doc-table.doc-ap td{vertical-align:top;height:36mm;padding:1.5mm 2.5mm}
.doc-th-opt{display:block;font-weight:400;text-align:left;font-size:calc(var(--doc-fs) - 2pt)}
.doc-two{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-bottom:2mm}
.doc-page.tight{padding-top:10mm;padding-bottom:10mm}
.doc-lbl{font-size:20pt;font-weight:700}
.doc-page.memo{padding:15mm 20mm 20mm 30mm}
.doc-page.memo .doc-memo-head{margin-bottom:0}
.doc-page.memo .doc-row,.doc-page.memo .doc-subj,.doc-page.memo .doc-to,.doc-page.memo .doc-enc{margin-top:6pt!important;margin-bottom:0!important}
.doc-page.memo .doc-body{margin-top:0}
.doc-page.memo .indent,.doc-page.memo .item{text-indent:25mm;margin-top:6pt}
.doc-page.memo .doc-opt{padding-left:25mm}.doc-page.memo .doc-opt .doc-check{left:19mm}
.doc-page.memo .doc-approve>p{padding-left:25mm}
.doc-page.memo .doc-body>.doc-sign{margin-top:calc(4 * 1.12 * var(--doc-fs))}
.doc-page.land{page:land;width:297mm;min-height:210mm;padding:9mm 14mm 11mm}
.doc-page.tight .doc-table th,.doc-page.tight .doc-table td{height:7mm}
.doc-sign{display:block;width:max-content;max-width:100%;margin:12mm 5mm 2mm auto;text-align:center;break-inside:avoid}
.doc-sign p{margin:0;text-indent:0}
.doc-sig-grid{display:grid;justify-content:center;column-gap:1.2mm;row-gap:.6mm;white-space:nowrap;align-items:end}
.doc-sig-fill{display:block;border-bottom:1px dotted #000;height:.95em}
.doc-sig-name{display:flex;justify-content:center;min-width:max-content}
.doc-sign-row{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-top:3mm;break-inside:avoid}
.doc-sign-row .doc-sign,.doc-table .doc-sign{--sig-fill:30mm;margin:10mm auto 2mm;width:max-content}
.doc-check{display:inline-block;position:relative;width:3.4mm;height:3.4mm;border:.3mm solid #000;margin-right:2mm;vertical-align:-.3mm;box-sizing:border-box;flex:none}
.doc-check svg{position:absolute;left:.2mm;top:-1.2mm;width:4.4mm;height:4.4mm;overflow:visible}
.doc-opt{text-indent:0!important;padding-left:16mm;position:relative;margin:0 0 .5mm;text-align:left!important}
.doc-opt .doc-check{position:absolute;left:10mm;top:1.2mm;margin:0}
.doc-reason .doc-rl{display:flex;align-items:flex-end;gap:2mm;white-space:nowrap}
.doc-reason .doc-rl>i{flex:1;display:block;border-bottom:1px dotted #000;height:.95em}
.doc-reason .doc-rl.ex{margin-top:1.8mm}
.doc-table .doc-opt,.doc-sign-row .doc-opt{padding-left:6mm}.doc-table .doc-opt .doc-check,.doc-sign-row .doc-opt .doc-check{left:0}
.doc-th-opt .doc-check{vertical-align:-.3mm}
.doc-approve{margin-top:3mm;break-inside:avoid}.doc-approve>p{padding-left:16mm}
.doc-note{margin-top:2mm!important}
.util-ev,.util-ev p,.util-ev .doc-table,.util-ev .doc-table th,.util-ev .doc-table td{font-size:var(--doc-fs)}
.util-ev .doc-table{table-layout:fixed;margin:6mm 0 0}
.util-ev .doc-table th,.util-ev .doc-table td{height:11mm;padding:0 2.5mm}
.util-ev .doc-table th{background:#f0f0f0;text-align:center;vertical-align:middle}
.util-ev .doc-table td.right{text-align:right}
.util-ev .doc-table tr.doc-total td{background:#e2e2e2;font-weight:700;border-top:2.2px solid #000;font-size:var(--doc-fs);height:12mm}
.util-ap-page{line-height:1.3}
.util-ap-page p{margin-top:0}
.util-ap-page .indent{margin-top:4mm}
.util-ap-page .right{margin-top:1.5mm}
.util-ap-page>.doc-fit>.doc-sign{margin-top:14mm}
.util-ap-page .doc-ap{table-layout:fixed;margin-top:10mm}
.util-ap-page .doc-ap td{height:auto;width:50%;padding:3mm 4mm}
.doc-ap-cell{display:flex;flex-direction:column;min-height:92mm}
.util-ap-page .doc-ap-cell .doc-sign{margin:auto auto 2mm;--sig-fill:34mm}
.doc-page .doc-sign.tight{margin-top:6mm!important;margin-bottom:0}
.lunch-amt{display:grid;grid-template-columns:55mm 38mm 14mm;column-gap:3mm;margin:1mm 0 0 25mm;line-height:1.12}
.lunch-amt>span:nth-child(3n+2),.lunch-amt>b:nth-child(3n+2){text-align:right}
.lunch-ph{width:54mm;height:34mm;border:1px solid #000;background:#fafafa;overflow:hidden}.lunch-ph img{display:block;width:100%;height:100%;object-fit:cover}
.lunch-sg{display:flex;align-items:flex-end;gap:1mm;height:6.2mm}
.lunch-sg i{flex:1;display:block;border-bottom:1px dotted #000;height:1em}
.lunch-dots{border-bottom:1px dotted #000;height:1.15em;margin-top:2mm}
.lunch-sign.doc-sign-row{grid-template-columns:auto auto;justify-content:space-between;gap:4mm}
.lunch-sign.doc-sign-row .doc-sign{--sig-fill:16mm;margin:10mm 0 2mm;width:max-content}
.lunch-tbl{table-layout:fixed}
.lunch-tbl th,.lunch-tbl td,.lunch-rc td,.lunch-tax td{height:auto;padding:.8mm 1.5mm;vertical-align:top}
.lunch-tbl th{vertical-align:middle}
.lunch-tbl td.center,.lunch-rc td.center,.lunch-tax td.center{text-align:center}
.lunch-tbl td.right,.lunch-rc td.right,.lunch-tax td.right{text-align:right}
.lunch-tbl tr.doc-total td,.lunch-rc tr.doc-total td,.lunch-tax tr.doc-total td{height:8mm;vertical-align:middle;background:#f0f0f0}
.lunch-rc{table-layout:fixed}.lunch-rc .lunch-rc-body td{height:62mm}
.lunch-tax{table-layout:fixed}
.lunch-box{border:1px solid #000;padding:3mm 5mm;margin:3mm 0 4mm;line-height:1.3}
.lunch-egp{margin:2mm 0 4mm;padding-left:16mm}
.lunch-egp .sub{padding-left:10mm}.lunch-egp .sub2{padding-left:20mm}
.lunch-egp-note{margin-top:6mm}.lunch-egp-note .pad{padding-left:19mm}
.lunch-sign .doc-opt{padding-left:6mm;text-align:left}.lunch-sign .doc-opt .doc-check{left:0}
.doc-pending{background:#fde047;outline:1px dashed #b45309;outline-offset:1px}
@page land{size:A4 landscape;margin:0}
@media print{
 .doc-pending{background:none!important;outline:none!important}
 @page{size:A4 portrait;margin:0}
 body *{visibility:hidden!important}
 .doc-print-area,.doc-print-area *{visibility:visible!important}
 .doc-print-area{position:absolute;left:0;top:0;width:210mm}
 .doc-page{margin:0;width:210mm;min-height:296mm;box-shadow:none;page-break-after:always;break-after:page}
 .doc-page.land{width:297mm;min-height:209mm}
 .doc-skip{display:none!important}
}`;
