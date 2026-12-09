import { useState } from "react";
import { ArrowLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BudgetRequest } from "@/lib/budget-items";
import { formatMoney, formatThaiDate } from "@/lib/procurement-utils";

const tripText = (trip: Record<string, unknown>, key: string) => {
  const v = trip[key];
  return typeof v === "string" ? v.trim() : "";
};

/** ข้อมูลไปราชการที่ดึงจากระบบงบประมาณ (ดูอย่างเดียว) — แก้ไข/พิมพ์ฟอร์มได้ที่ระบบงบประมาณ */
export function TravelPanel({
  entry, matched, requests, loading, onBack,
}: {
  entry: { ref: string; date: string; description: string; amount: number };
  matched: BudgetRequest | null;
  /** คำขอทั้งหมดที่ดึงได้จากระบบงบประมาณ (ใช้ให้เลือกเองเมื่อจับคู่อัตโนมัติไม่ได้) */
  requests: BudgetRequest[];
  loading: boolean;
  onBack: () => void;
}) {
  const [pickedId, setPickedId] = useState("");
  const travelRequests = requests.filter((r) => r.travel);
  const request = matched ?? travelRequests.find((r) => r.id === pickedId) ?? null;
  const t = request?.travel;
  const total = t ? Math.round(t.travelers.reduce((s, p) => s + p.total, 0) * 100) / 100 : 0;
  const diff = Math.round((total - entry.amount) * 100) / 100;
  const trip = t?.trip ?? {};
  const when = [tripText(trip, "start_date"), tripText(trip, "end_date")].filter(Boolean).map((d) => formatThaiDate(d));

  return (
    <div className="space-y-4">
      <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับ</Button>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
            <Badge variant="outline">{entry.ref}</Badge> {entry.description}
            <Badge>ไปราชการ</Badge>
          </CardTitle>
          <p className="text-sm text-muted-foreground">{formatThaiDate(entry.date)} · {formatMoney(entry.amount)} บาท</p>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {loading && <p className="text-muted-foreground">กำลังดึงข้อมูลจากระบบงบประมาณ...</p>}
          {!loading && !t && (
            <div className="space-y-2">
              <p className="text-amber-600">
                {requests.length === 0
                  ? "ยังไม่ได้ข้อมูลจากระบบงบประมาณ"
                  : travelRequests.length === 0
                    ? `ระบบงบประมาณส่งคำขอมา ${requests.length} รายการ แต่ยังไม่มีรายการไปราชการที่มีข้อมูลผู้เดินทาง — ตรวจว่าระบบงบประมาณเผยแพร่เวอร์ชันล่าสุดแล้ว`
                    : "จับคู่อัตโนมัติไม่ได้ (ยอดที่จ่ายอาจไม่เท่ายอดที่ขอ) เลือกคำขอไปราชการที่ตรงกับรายการนี้ได้เลย"}
              </p>
              {travelRequests.map((r) => (
                <Button key={r.id} variant="outline" size="sm" className="mr-2 h-auto whitespace-normal py-1 text-left" onClick={() => setPickedId(r.id)}>
                  {r.requestNo || r.id} · {r.travel?.project || r.description} · {r.travel?.activity} · {formatMoney(r.amount)} บาท
                </Button>
              ))}
            </div>
          )}
          {t && request && (
            <>
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <p><span className="text-muted-foreground">เลขคำขอ:</span> {request.requestNo || "-"}</p>
                <p><span className="text-muted-foreground">วันที่:</span> {request.date ? formatThaiDate(request.date) : "-"}</p>
                <p><span className="text-muted-foreground">ฝ่าย/กลุ่มงาน:</span> {t.department || "-"}</p>
                <p><span className="text-muted-foreground">โครงการ:</span> {t.project || "-"}</p>
                <p><span className="text-muted-foreground">กิจกรรม:</span> {t.activity || "-"}</p>
                <p><span className="text-muted-foreground">ประเภทเงิน:</span> {t.fundType || "-"}</p>
                <p><span className="text-muted-foreground">ผู้รับผิดชอบ:</span> {t.responsible || "-"}</p>
                {tripText(trip, "venue") && <p><span className="text-muted-foreground">สถานที่:</span> {tripText(trip, "venue")}</p>}
                {when.length > 0 && <p><span className="text-muted-foreground">วันที่เดินทาง:</span> {when.join(" – ")}</p>}
              </div>
              {t.purpose && <p><span className="text-muted-foreground">เพื่อ:</span> {t.purpose}</p>}

              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left">
                    <tr>
                      <th className="p-2">ผู้เดินทาง</th><th className="p-2">ตำแหน่ง</th>
                      <th className="p-2 text-right">วัน</th><th className="p-2 text-right">เบี้ยเลี้ยง/วัน</th>
                      <th className="p-2 text-right">ที่พัก</th><th className="p-2 text-right">พาหนะ</th>
                      <th className="p-2 text-right">อื่นๆ</th><th className="p-2 text-right">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.travelers.map((p, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">{p.name}</td><td className="p-2">{p.position}</td>
                        <td className="p-2 text-right tabular-nums">{p.days || 1}</td>
                        <td className="p-2 text-right tabular-nums">{formatMoney(p.allowance)}</td>
                        <td className="p-2 text-right tabular-nums">{formatMoney(p.lodging)}</td>
                        <td className="p-2 text-right tabular-nums">{formatMoney(p.transport)}</td>
                        <td className="p-2 text-right tabular-nums">{formatMoney(p.other)}</td>
                        <td className="p-2 text-right font-medium tabular-nums">{formatMoney(p.total)}</td>
                      </tr>
                    ))}
                    <tr className="border-t bg-muted/30 font-semibold">
                      <td className="p-2" colSpan={7}>รวมทั้งสิ้น</td>
                      <td className="p-2 text-right tabular-nums">{formatMoney(total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {diff !== 0 && <p className="text-amber-600">ยอดตามคำขอ ({formatMoney(total)}) ไม่เท่ากับยอดในทะเบียนคู่จ่าย ({formatMoney(entry.amount)}) — ถ้าเบิกจ่ายบางส่วนถือว่าปกติ ถ้าไม่ใช่ให้ตรวจรายการ</p>}
              <p className="text-xs text-muted-foreground">ข้อมูลนี้ดึงจากระบบงบประมาณ แก้ไขและพิมพ์ฟอร์มไปราชการ (บันทึกข้อความ / แบบ 8708 / บก 111) ได้ที่ระบบงบประมาณ</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
