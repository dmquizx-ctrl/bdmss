import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LunchSyncBar } from "@/components/procurement/lunch-sync-bar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BudgetRequest, TravelMatch } from "@/lib/budget-items";
import { formatMoney, formatThaiDate } from "@/lib/procurement-utils";
import { buildTravelPrintHtml, travelDraftOf } from "@/lib/budgetdm-print/travel-draft";

const tripText = (trip: Record<string, unknown>, key: string) => {
  const v = trip[key];
  return typeof v === "string" ? v.trim() : "";
};

/** ข้อมูลไปราชการที่ดึงจากระบบงบประมาณ (ดูอย่างเดียว) — แก้ไข/พิมพ์ฟอร์มได้ที่ระบบงบประมาณ */
export function TravelPanel({
  entry, match, requests, usedIds, onLink, onUnlink, linkedId, hasLocalLink, applyRemoteLink, loading, onBack,
}: {
  entry: { ref: string; date: string; description: string; amount: number };
  match: TravelMatch;
  /** รหัสคำขอที่ผูกกับรายการอื่นแล้ว -> เลข บค ของรายการนั้น */
  usedIds: Map<string, string>;
  onLink: (requestId: string) => void;
  onUnlink: () => void;
  /** คำขอที่ผูกไว้ (ว่าง = ยังไม่ผูก) และตัวซิงก์กับส่วนกลาง เพื่อให้ทุกเครื่องเห็นการผูกเดียวกัน */
  linkedId: string;
  hasLocalLink: boolean;
  applyRemoteLink: (requestId: string) => void;
  /** คำขอทั้งหมดที่ดึงได้จากระบบงบประมาณ (ใช้ให้เลือกเองเมื่อจับคู่อัตโนมัติไม่ได้) */
  requests: BudgetRequest[];
  loading: boolean;
  onBack: () => void;
}) {
  const travelRequests = requests.filter((r) => r.travel);
  const request = match.request;
  const [changing, setChanging] = useState(false);
  const t = request?.travel;
  const draft = useMemo(() => (request ? travelDraftOf(request) : null), [request]);
  const html = useMemo(() => (draft ? buildTravelPrintHtml(draft) : ""), [draft]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [frameH, setFrameH] = useState(1200);
  const onFrameLoad = () => {
    const doc = frameRef.current?.contentDocument;
    if (doc) setFrameH(doc.documentElement.scrollHeight + 16);
  };
  const printNow = async () => {
    const w = frameRef.current?.contentWindow;
    if (!w) return;
    try { await w.document.fonts.ready; } catch { /* ignore */ }
    w.focus();
    w.print();
  };
  const total = t ? Math.round(t.travelers.reduce((s, p) => s + p.total, 0) * 100) / 100 : 0;
  const diff = Math.round((total - entry.amount) * 100) / 100;
  const trip = t?.trip ?? {};
  const when = [tripText(trip, "start_date"), tripText(trip, "end_date")].filter(Boolean).map((d) => formatThaiDate(d));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> กลับ</Button>
        {html && match.via !== "auto" && <Button size="sm" onClick={() => void printNow()}><Printer className="size-4" /> พิมพ์บันทึกข้อความและใบเบิกไปราชการ</Button>}
      </div>
      <LunchSyncBar syncKey={`travel:${entry.ref}`} job={{ requestId: linkedId }} hasLocal={hasLocalLink} apply={(d: { requestId: string }) => applyRemoteLink(d.requestId ?? "")} />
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
          {!loading && (!t || changing) && (
            <div className="space-y-2">
              <p className="text-amber-600">
                {changing
                  ? "เลือกคำขอที่ถูกต้องสำหรับรายการนี้"
                  : requests.length === 0
                  ? "ยังไม่ได้ข้อมูลจากระบบงบประมาณ"
                  : travelRequests.length === 0
                    ? `ระบบงบประมาณส่งคำขอมา ${requests.length} รายการ แต่ยังไม่มีรายการไปราชการที่มีข้อมูลผู้เดินทาง — ตรวจว่าระบบงบประมาณเผยแพร่เวอร์ชันล่าสุดแล้ว`
                    : "จับคู่อัตโนมัติไม่ได้ (ยอดที่จ่ายอาจไม่เท่ายอดที่ขอ) เลือกคำขอไปราชการที่ตรงกับรายการนี้ได้เลย"}
              </p>
              {travelRequests.map((r) => {
                const usedBy = usedIds.get(r.id);
                return (
                  <Button key={r.id} variant="outline" size="sm" disabled={!!usedBy} className="mr-2 h-auto whitespace-normal py-1 text-left" onClick={() => { onLink(r.id); setChanging(false); }}>
                    {r.requestNo || r.id} · {r.travel?.project || r.description} · {r.travel?.activity} · {r.date ? formatThaiDate(r.date) : ""} · {formatMoney(r.amount)} บาท · ผู้เดินทางรวม {formatMoney(r.travel?.travelers.reduce((s, p) => s + p.total, 0) ?? 0)}
                    {usedBy ? ` (ใช้กับ ${usedBy} แล้ว)` : ""}
                  </Button>
                );
              })}
              <p className="text-xs text-muted-foreground">ทางที่แน่นอนที่สุด: ใส่เลขคำขอ (เช่น ดม017/2570) ไว้ในรายการของทะเบียนคู่จ่าย ระบบจะจับคู่ให้เองโดยไม่ต้องเลือก</p>
            </div>
          )}
          {t && request && (
            <>
              {match.via === "auto" && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-800">
                  <span>จับคู่ให้อัตโนมัติจากยอดเงิน/ชื่อรายการ — ตรวจว่าเป็นคำขอ {request.requestNo || request.id} ของรายการนี้จริงก่อนพิมพ์</span>
                  <Button size="sm" onClick={() => onLink(request.id)}>ยืนยันว่าถูกต้อง</Button>
                </div>
              )}
              {match.via === "linked" && (
                <p className="text-xs text-emerald-700">ผูกกับคำขอ {request.requestNo || request.id} แล้ว <button className="underline" onClick={onUnlink}>ยกเลิกการผูก</button></p>
              )}
              <p className="text-xs"><button className="underline" onClick={() => setChanging(true)}>ไม่ใช่คำขอนี้ — เลือกคำขออื่น</button></p>
              {match.via === "disbursed" && <p className="text-xs text-emerald-700">จับคู่จากยอดและวันที่เบิกจริงที่บันทึกไว้ในระบบงบประมาณ ({request.requestNo})</p>}
              {match.via === "key" && <p className="text-xs text-emerald-700">จับคู่จากเลขคำขอ {request.requestNo} ที่ระบุในรายการ</p>}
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
              {!html && <p className="text-xs text-amber-600">ระบบงบประมาณยังไม่ส่งข้อมูลสำหรับพิมพ์ (draft) มา — เผยแพร่ระบบงบประมาณเวอร์ชันล่าสุดก่อน</p>}
              <p className="text-xs text-muted-foreground">ข้อมูลนี้ดึงจากระบบงบประมาณ ถ้าต้องแก้ไขให้แก้ที่ระบบงบประมาณแล้วกลับมาโหลดใหม่</p>
            </>
          )}
        </CardContent>
      </Card>
      {html && (
        <div className="overflow-x-auto rounded-lg border bg-muted/30">
          <iframe ref={frameRef} title="ตัวอย่างบันทึกข้อความไปราชการ" srcDoc={html} onLoad={onFrameLoad} className="mx-auto block w-full min-w-[820px] border-0" style={{ height: frameH }} />
        </div>
      )}
    </div>
  );
}
