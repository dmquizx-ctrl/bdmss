import { deleteLunchPhotoFn, uploadLunchPhotoFn } from "@/lib/lunch-photos.functions";

/** รูปอาหารเก็บใน Google Drive (ผ่าน Apps Script — ดู lunch-photos.gs) · ที่อยู่รูปที่เก็บในข้อมูล = ลิงก์ภาพย่อของ Drive */
const viewUrl = (id: string) => `https://drive.google.com/thumbnail?id=${id}&sz=w1000`;

/** ย่อรูปในเบราว์เซอร์ก่อนอัปโหลด: ด้านยาวสุดไม่เกิน max พิกเซล แปลงเป็น JPEG — ประหยัดพื้นที่ (ปกติเหลือ ~80–150 KB) */
export async function compressImage(file: File, max = 1000, quality = 0.75): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * s));
  canvas.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("เบราว์เซอร์ไม่รองรับการย่อรูป");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("แปลงรูปไม่สำเร็จ"))), "image/jpeg", quality));
}

/** ย่อแล้วอัปโหลดขึ้น Google Drive คืนที่อยู่รูป (URL) เพื่อเก็บในรายการอาหารของวันนั้น */
export async function uploadLunchPhoto(date: string, file: File): Promise<string> {
  let blob: Blob;
  try { blob = await compressImage(file); } catch { throw new Error("เปิดไฟล์รูปนี้ไม่ได้ (ใช้ไฟล์ JPG/PNG)"); }
  const data = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => no(new Error("อ่านไฟล์รูปไม่ได้"));
    r.readAsDataURL(blob);
  });
  const { id } = await uploadLunchPhotoFn({ data: { date: date || "nodate", data } });
  return viewUrl(id);
}

/** ลบไฟล์รูปออกจาก Drive (ย้ายไปถังขยะ) — ถ้าลบไม่ได้แค่ค้างไฟล์ ไม่ทำให้หน้าล้ม */
export async function removeLunchPhoto(url: string): Promise<void> {
  const id = /[?&]id=([\w-]+)/.exec(url)?.[1];
  if (!id) return;
  try { await deleteLunchPhotoFn({ data: { id } }); } catch { /* ignore */ }
}
