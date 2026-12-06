import type { ReactNode } from "react";

import { formatMoney, formatThaiDate, thaiBahtText } from "@/lib/procurement-utils";

export type DocItem = { name: string; qty: number; unit: string; price: number };
export type Person = { name: string; pos: string };

export type DocData = {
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
  inspector: Person;
  requester: Person;
  school: { name: string; area: string; address1: string; address2: string; phone: string };
};

const dots = (s: string | number | undefined, fallback = "..........") =>
  s === undefined || s === "" ? fallback : String(s);

function Page({ children, tight }: { children: ReactNode; tight?: boolean }) {
  return <section className={tight ? "doc-page tight" : "doc-page"}>{children}</section>;
}

function Memo({ d, subject, to, children }: { d: DocData; subject: string; to: string; children: ReactNode }) {
  return (
    <Page>
      <div className="doc-memo-head">
        <img src="/doc-logo.jpg" alt="" className="doc-logo" />
        <h1>บันทึกข้อความ</h1>
      </div>
      <p><b>ส่วนราชการ</b> {d.school.name}</p>
      <p><b>ที่</b> ........................... <b>วันที่</b> {formatThaiDate(d.docDate)}</p>
      <p><b>เรื่อง</b> {subject}</p>
      <p>เรียน {to}</p>
      {children}
    </Page>
  );
}

function Sign({ label, p, date }: { label: string; p: Person; date?: string }) {
  return (
    <div className="doc-sign">
      <p>ลงชื่อ......................................{label}</p>
      <p>({p.name})</p>
      {p.pos ? <p>ตำแหน่ง {p.pos}</p> : null}
      {date ? <p>วันที่ {formatThaiDate(date)}</p> : null}
    </div>
  );
}

const plan = (project: string) => project.replace(/^โครงการ/, "");

/* 1. รายงานขอซื้อ */
function PurchaseRequest({ d }: { d: DocData }) {
  const amt = formatMoney(d.amount);
  const text = thaiBahtText(d.amount);
  return (
    <Memo d={d} subject={`รายงานขอซื้อพัสดุ ${d.project}`} to={`ผู้อำนวยการ${d.school.name}`}>
      <p className="indent">
        ด้วย {d.school.name} มีความประสงค์จะขอซื้อพัสดุ จำนวน {d.items.length} รายการ เพื่อ {d.purpose}
        {" "}ซึ่งได้รับอนุมัติเงินจากแผนงาน งาน/โครงการ{plan(d.project)} จำนวน {amt} บาท ({text}) รายละเอียดดังแนบ
      </p>
      <p className="indent">
        งานพัสดุได้ตรวจสอบแล้วเห็นควรจัดซื้อตามเสนอ และเพื่อให้เป็นไปตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ
        พ.ศ.2560 ข้อ 56 วรรคหนึ่ง (2) (ข) และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560
        ข้อ 22 ข้อ 79 ข้อ 25 (5) และกฎกระทรวงกำหนดวงเงินการจัดซื้อจัดจ้างพัสดุโดยวิธีเฉพาะเจาะจง
        วงเงินการจัดซื้อจัดจ้างที่ไม่ทำข้อตกลงเป็นหนังสือ และวงเงินการจัดซื้อจัดจ้างในการแต่งตั้งผู้ตรวจรับพัสดุ พ.ศ. 2560
        ข้อ 1 และข้อ 5 จึงขอรายงานขอซื้อ ดังนี้
      </p>
      <p>1. เหตุผลและความจำเป็นที่ต้องซื้อคือ {d.purpose}</p>
      <p>2. รายละเอียดของที่จะซื้อคือ (ตามรายละเอียดตามบันทึกที่แนบ)</p>
      <p>3. ราคากลางของพัสดุที่จะซื้อเป็นเงิน {amt} บาท</p>
      <p>4. วงเงินที่จะขอซื้อครั้งนี้ {amt} บาท ({text})</p>
      <p>5. กำหนดเวลาที่ต้องการใช้พัสดุภายใน {d.days} วัน นับถัดจากวันลงนามในสัญญา</p>
      <p>
        6. ซื้อโดยวิธีเฉพาะเจาะจง เนื่องจาก การจัดจ้างพัสดุที่มีการผลิต จำหน่าย ก่อสร้าง หรือให้บริการทั่วไปและมีวงเงินในการจัดซื้อจัดจ้างครั้งหนึ่งไม่เกิน
        500,000 บาท ที่กำหนดในกฎกระทรวง
      </p>
      <p>7. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ โดยใช้เกณฑ์ราคา</p>
      <p>8. ข้อเสนออื่น ๆ เห็นควรแต่งตั้งผู้ตรวจรับพัสดุ ตามเสนอ</p>
      <p className="center"><b>จึงเรียนมาเพื่อโปรดพิจารณา</b></p>
      <p>1. เห็นชอบในรายงานขอซื้อดังกล่าวข้างต้น</p>
      <p>2. อนุมัติให้แต่งตั้ง {d.inspector.name} ตำแหน่ง {d.inspector.pos} เป็นผู้ตรวจรับพัสดุ</p>
    </Memo>
  );
}

/* 2 และ 5. รายละเอียดแนบท้าย (ใช้ซ้ำ 2 ครั้งเหมือนฟอร์มตัวอย่าง) */
function Attachment({ d, withSign }: { d: DocData; withSign: boolean }) {
  const blanks = Math.max(0, 10 - d.items.length);
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0);
  return (
    <Page>
      <p className="center"><b>รายละเอียดแนบท้ายบันทึกข้อความ ที่ ............ ลงวันที่ {formatThaiDate(d.docDate)}</b></p>
      <p className="center"><b>งานจัดซื้อพัสดุ จำนวน {d.items.length} รายการ</b></p>
      <p className="center"><b>{d.school.name} {d.school.area}</b></p>
      <table className="doc-table">
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: "9%" }}>ลำดับที่</th>
            <th rowSpan={2}>รายละเอียดของพัสดุที่จะซื้อ</th>
            <th rowSpan={2} style={{ width: "13%" }}>จำนวนหน่วย</th>
            <th rowSpan={2} style={{ width: "22%" }}>☐ ราคามาตรฐาน<br />☑ ราคาที่ได้มาจากการสืบจากท้องตลาด (หน่วยละ)</th>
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
    <Memo d={d} subject="รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ" to={`หัวหน้าเจ้าหน้าที่พัสดุ ${d.school.name}`}>
      <p className="indent">
        ตามที่ผู้อำนวยการ{d.school.name} เห็นชอบรายงานขอซื้อ วัสดุอุปกรณ์ใน{d.project} จำนวน {amt} บาท ({text})
        ตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 24 รายละเอียดดังแนบ
      </p>
      <p className="indent">
        ในการนี้เจ้าหน้าที่ได้เจรจาตกลงราคากับ {d.vendor.name} ซึ่งมีอาชีพขายแล้ว ปรากฏว่าเสนอราคาเป็นเงิน {amt} บาท ({text}) ดังนั้น
        เพื่อให้เป็นไปตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 79
        จึงเห็นควรจัดซื้อจากผู้เสนอราคารายดังกล่าว
      </p>
      <p className="indent">จึงเรียนมาเพื่อโปรดทราบ และพิจารณา</p>
      <p>1. อนุมัติให้สั่งซื้อจาก {d.vendor.name} เป็นผู้ขายทำการจำหน่ายสินค้าในวงเงิน {amt} บาท ({text}) กำหนดเวลาการส่งมอบ {d.days} วัน</p>
      <p>2. ลงนามในสัญญา/ใบสั่งซื้อ/ใบสั่งจ้าง ดังแนบ</p>
      <Sign label="เจ้าหน้าที่" p={{ name: d.officer.name, pos: "" }} date={d.docDate} />
      <p>- อนุมัติ</p>
      <p>- ลงนามแล้ว</p>
      <Sign label="หัวหน้าเจ้าหน้าที่" p={{ name: d.head.name, pos: "" }} />
    </Memo>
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
        <img src="/doc-logo.jpg" alt="" className="doc-logo" />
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
          <p>ใบสั่งซื้อ เลขที่ ............./...............</p>
          <p>วันที่ {formatThaiDate(d.docDate)}</p>
          <p>{d.school.name}</p>
          <p>ที่อยู่ {d.school.address1}</p>
          <p>{d.school.address2}</p>
          <p>โทรศัพท์ {d.school.phone}</p>
        </div>
      </div>
      <p className="indent">
        ตามที่ {d.vendor.name} ได้เสนอราคา ตามใบเสนอราคาเลขที่ {dots(d.vendor.quoteNo)} ลงวันที่ {formatThaiDate(d.vendor.quoteDate) || ".........."}
        {" "}ไว้ต่อ{d.school.name} ซึ่งได้รับราคาและตกลงซื้อ ตามรายการดังต่อไปนี้ การสั่งซื้อ อยู่ภายใต้เงื่อนไขต่อไปนี้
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
      <p>โรงเรียนสงวนสิทธิ์ที่จะไม่รับมอบถ้าปรากฏว่าสินค้านั้นมีลักษณะไม่ตรงตามรายการที่ระบุไว้ในใบสั่งซื้อ</p>
      <div className="doc-sign-row">
        <Sign label="ผู้สั่งซื้อ" p={{ name: d.officer.name, pos: "เจ้าหน้าที่พัสดุ" }} date={d.docDate} />
        <Sign label="ผู้ขาย" p={{ name: d.vendor.repName || "...................", pos: d.vendor.repPos }} date={d.docDate} />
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
      <p className="right">เขียนที่ {d.school.name}</p>
      <p className="right">วันที่ {formatThaiDate(d.inspectDate)}</p>
      <p className="indent">
        ตามที่{d.school.name} ได้จัดซื้อ {what} จาก {d.vendor.name} ตามสัญญา / ใบสั่ง เลขที่ ............. /............
        {" "}ลงวันที่ {formatThaiDate(d.docDate)} ครบกำหนดส่งมอบวันที่ {formatThaiDate(d.dueDate)}
      </p>
      <p className="indent">
        บัดนี้ผู้ขายได้จัดส่ง {what} ตามหนังสือส่งมอบของผู้ขายเลขที่ {dots(d.vendor.deliveryNoteNo)} ลงวันที่ {formatThaiDate(d.inspectDate)}
      </p>
      <p className="indent">การซื้อรายนี้ได้สั่งแก้ไขเปลี่ยนแปลงคือ ..........-..........</p>
      <p className="indent">
        คณะกรรมการตรวจรับพัสดุได้ตรวจรับงานเมื่อวันที่ {formatThaiDate(d.inspectDate)} แล้วปรากฏว่างานเสร็จเรียบร้อยถูกต้องตาม สัญญา / ใบสั่งซื้อ
        ทุกประการ เมื่อวันที่ {formatThaiDate(d.inspectDate)} โดยส่งมอบเกินกำหนด จำนวน ..-.. วัน คิดค่าปรับในอัตรา ..-.. รวมเป็นเงินทั้งสิ้น ..-.. บาท
        จึงออกหนังสือสำคัญฉบับนี้ให้ไว้ วันที่ {formatThaiDate(d.inspectDate)} ผู้ขายควรได้รับเงินเป็น จำนวน {amt} บาท ({text}) ตาม สัญญา / ใบสั่งซื้อ เลขที่ ............/............
      </p>
      <p className="indent">
        จึงขอเสนอรายงานต่อผู้อำนวยการ{d.school.name} เพื่อโปรดทราบ ตามนัยข้อ 175 (4) แห่งระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและบริหารพัสดุภาครัฐ พ.ศ.2560
      </p>
      <Sign label="ผู้ตรวจรับพัสดุ" p={{ name: d.inspector.name, pos: "" }} />
      <p>เรียน ผู้อำนวยการ{d.school.name}</p>
      <p className="indent">
        ผู้ตรวจรับพัสดุได้ตรวจรับพัสดุถูกต้อง และได้รับมอบงาน ดังกล่าวแล้ว ซึ่งจะต้องจ่ายเงินให้แก่ ผู้ขาย เป็นจำนวนเงิน {amt} บาท ({text})
        บวกภาษีมูลค่าเพิ่ม - บาท มูลค่าสินค้า - บาท หักภาษี ณ ที่จ่าย - บาท คงเหลือจ่ายจริง - บาท
      </p>
    </Page>
  );
}

/* 7. ใบเบิกพัสดุ */
function Requisition({ d }: { d: DocData }) {
  const blanks = Math.max(0, 8 - d.items.length);
  return (
    <Page>
      <h1 className="center">ใบเบิกพัสดุ</h1>
      <p className="right">เลขที่ .................</p>
      <p className="right">{d.school.name}</p>
      <p className="right">วันที่ {formatThaiDate(d.inspectDate)}</p>
      <p className="indent">ข้าพเจ้าขอเบิกสิ่งของตามรายการต่อไปนี้ เพื่อ {d.purpose}</p>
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
      <p className="center">ได้รับของครบถ้วนถูกต้องแล้ว อนุญาตให้เบิกได้</p>
      <div className="doc-sign-row">
        <Sign label="ผู้รับของ" p={d.inspector} date={d.inspectDate} />
        <Sign label="ผู้สั่งจ่าย" p={d.head} date={d.inspectDate} />
      </div>
    </Page>
  );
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

export const documentCss = `
@import url("https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap");
.doc-sheet{font-family:"Sarabun","TH Sarabun New",sans-serif;font-size:12pt;line-height:1.55;color:#000;background:#fff}
.doc-page{width:210mm;min-height:297mm;padding:14mm 18mm;box-sizing:border-box;background:#fff;margin:0 auto 12px;box-shadow:0 1px 6px rgba(0,0,0,.18)}
.doc-page p{margin:0 0 4pt}.doc-page h1{font-size:16pt;margin:0}
.doc-page .indent{text-indent:12mm;text-align:justify}.doc-page .center{text-align:center}.doc-page .right{text-align:right}
.doc-memo-head{display:flex;align-items:center;justify-content:center;position:relative;margin-bottom:8pt}
.doc-memo-head .doc-logo{position:absolute;left:0;top:0;width:22mm;height:22mm;object-fit:contain}
.doc-memo-head h1{padding-top:6mm;padding-bottom:6mm}
.doc-table{width:100%;border-collapse:collapse;margin:6pt 0;font-size:11.5pt}
.doc-table th,.doc-table td{border:1px solid #000;padding:2pt 4pt;vertical-align:top}
.doc-two{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-bottom:6pt}
.doc-page.tight{font-size:11pt;line-height:1.35;padding-top:10mm;padding-bottom:8mm}.doc-page.tight .doc-sign{margin:8pt 0 2pt}
.doc-sign{text-align:center;margin:14pt 0 6pt}.doc-sign p{margin:0}
.doc-sign-row{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-top:8pt}
@media print{
 @page{size:A4;margin:0}
 body *{visibility:hidden!important}
 .doc-print-area,.doc-print-area *{visibility:visible!important}
 .doc-print-area{position:absolute;left:0;top:0;width:100%}
 .doc-page{margin:0;box-shadow:none;page-break-after:always;break-after:page}
 .doc-skip{display:none!important}
}`;
