/** ข้อมูลผู้ขายที่เก็บในรายชื่อกลาง (ตาราง vendors บนเซิร์ฟเวอร์) — ไม่รวมเลขใบเสนอราคา/ใบส่งของ เพราะแต่ละเอกสารไม่เหมือนกัน */
export type VendorFields = {
  name: string;
  address1: string;
  address2: string;
  phone: string;
  taxId: string;
  repName: string;
  repPos: string;
};

export type VendorRecord = VendorFields & { id: string; updatedAt: string };

/** ชื่อคอลัมน์ในฐานข้อมูล (snake_case) */
export type VendorRow = {
  id: string;
  name: string;
  address1: string;
  address2: string;
  phone: string;
  tax_id: string;
  rep_name: string;
  rep_pos: string;
  updated_at: string;
};

const clean = (v: unknown, max = 300) => String(v ?? "").trim().slice(0, max);

/** ชื่อสำหรับเทียบว่าเป็นร้านเดียวกัน: ตัดช่องว่างหัวท้าย/ซ้ำ และไม่สนตัวพิมพ์ใหญ่เล็ก */
export const normVendorName = (name: string) => name.replace(/\s+/g, " ").trim().toLowerCase();

export function cleanVendor(v: Partial<VendorFields>): VendorFields {
  return {
    name: clean(v.name, 200).replace(/\s+/g, " "),
    address1: clean(v.address1),
    address2: clean(v.address2),
    phone: clean(v.phone, 60),
    taxId: clean(v.taxId, 40),
    repName: clean(v.repName, 150),
    repPos: clean(v.repPos, 150),
  };
}

export const vendorToRow = (v: VendorFields) => ({
  name: v.name,
  address1: v.address1,
  address2: v.address2,
  phone: v.phone,
  tax_id: v.taxId,
  rep_name: v.repName,
  rep_pos: v.repPos,
});

export const rowToVendor = (r: VendorRow): VendorRecord => ({
  id: r.id,
  name: r.name,
  address1: r.address1 ?? "",
  address2: r.address2 ?? "",
  phone: r.phone ?? "",
  taxId: r.tax_id ?? "",
  repName: r.rep_name ?? "",
  repPos: r.rep_pos ?? "",
  updatedAt: r.updated_at,
});

/** ข้อมูลหลักของผู้ขายสองชุดเหมือนกันหรือไม่ (ใช้เช็กว่าต้องกด "อัปเดตรายชื่อกลาง" หรือไม่) */
export function sameVendorData(a: Partial<VendorFields>, b: Partial<VendorFields>): boolean {
  const x = cleanVendor(a);
  const y = cleanVendor(b);
  return (
    normVendorName(x.name) === normVendorName(y.name) &&
    x.address1 === y.address1 &&
    x.address2 === y.address2 &&
    x.phone === y.phone &&
    x.taxId === y.taxId &&
    x.repName === y.repName &&
    x.repPos === y.repPos
  );
}
