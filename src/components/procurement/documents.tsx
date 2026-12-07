import type { ReactNode } from "react";

import { formatMoney, formatThaiDate, parseIsoDate, thaiBahtText } from "@/lib/procurement-utils";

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
  school: { name: string; area: string; address1: string; address2: string; phone: string };
};

/* ---------- ตัวช่วยจัดข้อความ ---------- */
const dots = (s: string | number | undefined, fallback = "..........") =>
  s === undefined || s === "" ? fallback : String(s);

/** ตัดคำนำหน้าที่ซ้ำกับถ้อยคำในแบบฟอร์ม เพื่อไม่ให้เกิด "เพื่อเพื่อ..." */
const stripLead = (s: string, lead: string) => s.trim().replace(new RegExp(`^${lead}\\s*`), "");
const plan = (project: string) => stripLead(project, "โครงการ");
const purposeText = (p: string) => stripLead(p, "เพื่อ") || "ดำเนินกิจกรรมของโรงเรียน";
const person = (p: Person) => dots(p.name, "...................................");

/* ---------- องค์ประกอบพื้นฐานของแบบฟอร์ม ---------- */
function Page({ children, tight }: { children: ReactNode; tight?: boolean }) {
  return <section className={tight ? "doc-page tight" : "doc-page"}>{children}</section>;
}

/** ช่องเครื่องหมายถูก ☑ / ☐ (วาดด้วย SVG ไม่ขึ้นกับฟอนต์) */
function Check({ on }: { on?: boolean }) {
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

function Opt({ on, children }: { on?: boolean; children: ReactNode }) {
  return <p className="doc-opt"><Check on={on} />{children}</p>;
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

/** บันทึกข้อความตามระเบียบสำนักนายกรัฐมนตรีว่าด้วยงานสารบรรณ — ครุฑสูง 1.5 ซม. */
function Memo({
  school, no, date, subject, to, children,
}: { school: string; no: string; date: string; subject: string; to: string; children: ReactNode }) {
  return (
    <Page>
      <div className="doc-memo-head">
        <img src="/doc-logo.jpg" alt="ตราครุฑ" className="doc-logo" />
        <h1>บันทึกข้อความ</h1>
      </div>
      <div className="doc-line"><b>ส่วนราชการ</b><span className="v">{school}</span></div>
      <div className="doc-line-two">
        <div className="doc-line"><b>ที่</b><span className="v">{no}</span></div>
        <div className="doc-line"><b>วันที่</b><span className="v">{formatThaiDate(date)}</span></div>
      </div>
      <div className="doc-line"><b>เรื่อง</b><span className="v">{subject}</span></div>
      <p className="doc-to"><b>เรียน</b> {to}</p>
      {children}
    </Page>
  );
}

function Sign({ label, p, date }: { label: string; p: Person; date?: string }) {
  return (
    <div className="doc-sign">
      <p className="doc-sign-line">ลงชื่อ<span className="doc-dots" />{label}</p>
      <p>({p.name || "..................................."})</p>
      {p.pos ? <p>ตำแหน่ง {p.pos}</p> : null}
      {date ? <p>วันที่ {formatThaiDate(date)}</p> : null}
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
        {" "}ซึ่งได้รับอนุมัติเงินจากแผนงาน งาน/โครงการ{plan(d.project)} เป็นเงิน {amt} บาท ({text})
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
      <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรดำเนินการตามเสนอ</Opt>
        <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt on>เห็นชอบและอนุมัติ</Opt>
        <Opt>ไม่อนุมัติ เนื่องจาก ..............................................</Opt>
        <Sign label="" p={d.director} />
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
        ตามที่ผู้อำนวยการ{d.school.name}ได้เห็นชอบรายงานขอซื้อวัสดุอุปกรณ์ใน{d.project} เป็นเงิน {amt} บาท ({text})
        ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 24 รายละเอียดปรากฏตามเอกสารแนบ นั้น
      </p>
      <p className="indent">
        เจ้าหน้าที่ได้เจรจาต่อรองราคากับ {dots(d.vendor.name)} ซึ่งประกอบอาชีพจำหน่ายพัสดุดังกล่าวโดยตรง ปรากฏว่าผู้ขายเสนอราคาเป็นเงิน {amt} บาท ({text})
        จึงเห็นควรจัดซื้อจากผู้เสนอราคารายดังกล่าว ทั้งนี้ เป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 79
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดทราบและพิจารณา หากเห็นชอบโปรดดำเนินการ ดังนี้</p>
      <Opt on>
        อนุมัติให้สั่งซื้อจาก {dots(d.vendor.name)} ในวงเงิน {amt} บาท ({text}) กำหนดส่งมอบภายใน {d.days} วัน
      </Opt>
      <Opt on>ลงนามในใบสั่งซื้อ ดังเอกสารแนบ</Opt>
      <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <Approve title="ความเห็นหัวหน้าเจ้าหน้าที่">
        <Opt on>ตรวจสอบแล้ว เห็นควรอนุมัติตามเสนอ</Opt>
        <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} date={d.docDate} />
      </Approve>
      <Approve title="คำสั่งผู้อำนวยการ">
        <Opt on>อนุมัติ</Opt>
        <Opt on>ลงนามแล้ว</Opt>
        <Opt>ไม่อนุมัติ เนื่องจาก ..............................................</Opt>
        <Sign label="" p={d.director} />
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
  const what = `วัสดุ อุปกรณ์ ${d.project}`;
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
        <Opt on>ทราบการตรวจรับพัสดุ</Opt>
        <Opt on>อนุมัติให้จ่ายเงินได้</Opt>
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
const monthsText = (rows: UtilRow[]) => {
  const m = rows.map((r) => r.month.trim()).filter(Boolean);
  if (m.length === 0) return "";
  if (m.length === 1) return `ประจำเดือน ${m[0]}`;
  return `ประจำเดือน ${m.slice(0, -1).join(" ")} และ ${m[m.length - 1]}`;
};

function UtilRequestMemo({ u }: { u: UtilData }) {
  const amt = formatMoney(u.amount);
  const remaining = u.budget - u.previous - u.amount;
  return (
    <Memo
      school={schoolLine({ ...u.school })}
      no={utilNo(u)}
      date={u.docDate}
      subject="ขออนุมัติเบิกจ่ายเงินค่าสาธารณูปโภค"
      to={`ผู้อำนวยการ${u.school.name}`}
    >
      <p className="doc-enc"><b>สิ่งที่ส่งมาด้วย</b> หลักฐานการขอเบิก จำนวน 2 ฉบับ</p>
      <p className="indent">
        ด้วย{u.school.name}ได้จัดส่งเอกสารและหลักฐานเพื่อขอเบิกเงินค่าสาธารณูปโภค {monthsText(u.rows)} โดยมีรายละเอียดทางการเงิน ดังนี้
      </p>
      <p className="item nj">แผนงาน การจัดการศึกษาขั้นพื้นฐาน งาน/โครงการ ..................</p>
      <p className="item nj">หมวด เงินอุดหนุน รายการ ค่าสาธารณูปโภค (งบค่าใช้จ่ายรายหัวนักเรียน)</p>
      <p className="item nj">ได้รับจัดสรรงบประมาณ {formatMoney(u.budget)} บาท อนุมัติเงินประจำงวด ............................ บาท</p>
      <p className="item nj">เบิกครั้งก่อน {formatMoney(u.previous)} บาท เบิกครั้งนี้ {amt} บาท ({thaiBahtText(u.amount)}) คงเหลือ {formatMoney(remaining)} บาท</p>
      <p className="indent">
        ทั้งนี้ ได้ตรวจสอบแล้วว่าถูกต้อง และเป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 และที่แก้ไขเพิ่มเติม
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดทราบและพิจารณาดำเนินการ</p>
      <Sign label="เจ้าหน้าที่การเงิน" p={u.finance} date={u.docDate} />
      <Approve title="ความเห็นของผู้อำนวยการ">
        <Opt on>อนุมัติให้เบิกจ่ายตามเสนอ</Opt>
        <Opt>ไม่อนุมัติ เนื่องจาก ..............................................</Opt>
        <Sign label="" p={u.director} />
      </Approve>
    </Memo>
  );
}

function UtilEvidence({ u }: { u: UtilData }) {
  const sum = (f: (r: UtilRow) => number) => u.rows.reduce((s, r) => s + f(r), 0);
  const schoolShort = u.school.name.replace(/^โรงเรียน/, "");
  return (
    <Page>
      <p className="center"><b>ค่าสาธารณูปโภค แผนงบประมาณเงินอุดหนุนค่าใช้จ่ายรายหัวนักเรียนระดับประถมศึกษา</b></p>
      <p className="center"><b>{u.school.name} {district}</b></p>
      <table className="doc-table small">
        <thead>
          <tr>
            <th style={{ width: "5%" }}>ที่</th><th>โรงเรียน</th><th style={{ width: "7%" }}>เดือน</th>
            <th>ค่าน้ำประปา</th><th>ค่าไฟฟ้า</th><th>ค่าอินเทอร์เน็ต</th><th>ค่าใช้จ่ายเบ็ดเตล็ด</th>
            <th>รวม</th><th>ผู้สำรองจ่าย</th><th>เลขที่บัญชี</th>
          </tr>
        </thead>
        <tbody>
          {u.rows.map((r, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td><td>{schoolShort}</td><td className="center">{r.month}</td>
              <td className="right">{money(r.water)}</td><td className="right">{money(r.electric)}</td>
              <td className="right">{money(r.internet)}</td><td className="right">{money(r.misc)}</td>
              <td className="right">{formatMoney(rowTotal(r))}</td>
              <td>{i === 0 ? u.payerName : ""}</td><td>{i === 0 ? u.bank : ""}</td>
            </tr>
          ))}
          <tr>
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
    <Page>
      <p className="center"><b>ใบขออนุมัติเบิกเงินค่าสาธารณูปโภค</b></p>
      <p className="right">เลขที่ {utilNo(u)}</p>
      <p className="right">วันที่ {formatThaiDate(u.docDate)}</p>
      <p className="indent">
        ข้าพเจ้า {dots(u.payerName, "...................................")} ขออนุมัติเบิกเงินค่าสาธารณูปโภค เป็นเงิน {amt} บาท ({thaiBahtText(u.amount)})
        เนื่องจากข้าพเจ้าได้สำรองจ่ายเงินส่วนตัวไปก่อนแล้ว
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดอนุมัติ</p>
      <Sign label="ผู้ขอเบิก" p={{ name: u.payerName, pos: "" }} date={u.docDate} />
      <table className="doc-table">
        <tbody>
          <tr>
            <td style={{ width: "50%" }}>
              <p><b>ความเห็นเจ้าหน้าที่การเงิน</b></p>
              <Opt on>เห็นควรอนุมัติให้จ่ายเงินจากรายการค่าสาธารณูปโภค เป็นเงิน {amt} บาท</Opt>
              <Opt>ไม่เห็นควร เนื่องจาก .....................</Opt>
              <Sign label="เจ้าหน้าที่การเงิน" p={u.finance} />
            </td>
            <td>
              <p><b>ความเห็นผู้บริหารสถานศึกษา</b></p>
              <Opt on>อนุมัติให้จ่ายเงินได้</Opt>
              <Opt>ไม่อนุมัติ เนื่องจาก .....................</Opt>
              <Sign label="" p={u.director} />
            </td>
          </tr>
        </tbody>
      </table>
    </Page>
  );
}

export const utilityTitles = ["บันทึกข้อความขออนุมัติเบิก", "หลักฐานขอเบิก (ตาราง)", "ใบขออนุมัติเบิกและความเห็น"] as const;

export function renderUtilityDocument(index: number, u: UtilData) {
  if (index === 0) return <UtilRequestMemo u={u} />;
  if (index === 1) return <UtilEvidence u={u} />;
  return <UtilApproval u={u} />;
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
 * มาตรฐานหน้ากระดาษตามระเบียบสำนักนายกรัฐมนตรีว่าด้วยงานสารบรรณ
 *  - A4, ขอบซ้าย 3 ซม. ขวา 2 ซม. บน 1.5 ซม. ล่าง 2 ซม.
 *  - ตราครุฑสูง 1.5 ซม. คำว่า "บันทึกข้อความ" ตัวหนา 26pt
 *  - ย่อหน้าเยื้อง 2.5 ซม. ตัวอักษร Sarabun (14pt ของ Sarabun ≈ ขนาดสายตาเท่า TH SarabunPSK 16pt)
 */
export const documentCss = `
.doc-sheet{--doc-fs:14pt;font-family:"Sarabun","TH SarabunPSK","TH Sarabun New",sans-serif;font-size:var(--doc-fs);line-height:1.38;color:#000;background:#fff}
.doc-page{width:210mm;min-height:297mm;padding:15mm 20mm 20mm 30mm;box-sizing:border-box;background:#fff;margin:0 auto 12px;box-shadow:0 1px 6px rgba(0,0,0,.18)}
.doc-page p{margin:0 0 3pt}.doc-page h1{font-size:20pt;margin:0;font-weight:700}
.doc-page .indent{text-indent:2.5cm;text-align:justify}
.doc-page .item{text-indent:2.5cm;text-align:justify}
.doc-page .nj{text-align:left}
.doc-page .center{text-align:center}.doc-page .right{text-align:right}
.doc-memo-head{display:flex;align-items:center;justify-content:center;position:relative;min-height:1.5cm;margin-bottom:6pt}
.doc-memo-head .doc-logo{position:absolute;left:0;top:50%;transform:translateY(-50%);height:1.5cm;width:1.5cm;object-fit:contain}
.doc-page .doc-memo-head h1{font-size:26pt;line-height:1.2}
.doc-line{display:flex;align-items:baseline;gap:2mm;border-bottom:1px dotted #000;margin-bottom:3pt;padding-bottom:1pt}
.doc-line b{font-size:calc(var(--doc-fs) + 3pt);white-space:nowrap}
.doc-line .v{flex:1}
.doc-line-two{display:grid;grid-template-columns:1fr 1fr;column-gap:6mm}
.doc-to{margin-top:4pt!important}.doc-enc{margin-bottom:4pt!important}
.doc-table{width:100%;border-collapse:collapse;margin:6pt 0;font-size:calc(var(--doc-fs) - 1pt)}
.doc-table th,.doc-table td{border:1px solid #000;padding:2pt 4pt;vertical-align:top}
.doc-table.small{font-size:calc(var(--doc-fs) - 3pt)}.doc-table.small th{text-align:center}
.doc-th-opt{display:block;font-weight:400;text-align:left;font-size:calc(var(--doc-fs) - 2pt)}
.doc-two{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-bottom:6pt}
.doc-page.tight{font-size:calc(var(--doc-fs) - 2pt);line-height:1.3;padding-top:10mm;padding-bottom:10mm}
.doc-page.tight .doc-sign{margin:8pt 0 2pt}
.doc-page.tight h1{font-size:22pt}
.doc-dots{display:inline-block;width:5.2cm;border-bottom:1px dotted #000;margin:0 1mm}
.doc-sign-line{white-space:nowrap}
.doc-sign-row .doc-dots,.doc-table .doc-dots{width:3.2cm}
.doc-sign{text-align:center;margin:18pt 0 6pt 6.5cm;width:9.5cm;break-inside:avoid}.doc-sign p{margin:0;text-indent:0}
.doc-sign-row{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-top:8pt;break-inside:avoid}
.doc-sign-row .doc-sign,.doc-table .doc-sign,.doc-page.tight .doc-sign-row .doc-sign{margin:14pt 0 4pt;width:auto}
.doc-check{display:inline-block;position:relative;width:3.6mm;height:3.6mm;border:.3mm solid #000;margin-right:2.2mm;vertical-align:-.6mm;box-sizing:border-box;flex:none}
.doc-check svg{position:absolute;left:.2mm;top:-1.2mm;width:4.4mm;height:4.4mm;overflow:visible}
.doc-opt{text-indent:0!important;padding-left:2.5cm;position:relative;margin:0 0 2pt}
.doc-opt .doc-check{position:absolute;left:1.9cm;top:1.6mm;margin:0}
.doc-table .doc-opt,.doc-sign-row .doc-opt{padding-left:6mm}.doc-table .doc-opt .doc-check,.doc-sign-row .doc-opt .doc-check{left:0}
.doc-th-opt .doc-check{vertical-align:-.5mm}
.doc-approve{margin-top:8pt;break-inside:avoid}.doc-approve>p{padding-left:2.5cm}
.doc-note{margin-top:8pt!important;font-size:calc(var(--doc-fs) - 2pt)}
@media print{
 @page{size:A4;margin:15mm 20mm 20mm 30mm}
 body *{visibility:hidden!important}
 .doc-print-area,.doc-print-area *{visibility:visible!important}
 .doc-print-area{position:absolute;left:0;top:0;width:100%}
 .doc-page{margin:0;padding:0;width:auto;min-height:0;box-shadow:none;page-break-after:always;break-after:page}
 .doc-skip{display:none!important}
}`;
