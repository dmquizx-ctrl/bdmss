import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { matchByAmount, splitByMonth, utilityRequests, type BudgetRequest } from "@/lib/budget-items";
import type { UtilRow } from "@/components/procurement/documents";
import { getBudgetRequests } from "@/lib/budget.functions";
import { formatMoney, formatThaiDate } from "@/lib/procurement-utils";

const satang = (n: number) => Math.round(n * 100);
const sumOf = (rows: UtilRow[], k: "water" | "electric" | "internet" | "misc") => rows.reduce((t, r) => t + r[k], 0);

/** ดึงรายการย่อยจากระบบงบประมาณ: เติมให้เองเมื่อตารางยังว่างและยอดตรงกันใบเดียว นอกนั้นให้เลือกเอง */
export function BudgetFill({
  fiscalYear, amount, month, empty, rows, onFill,
}: {
  fiscalYear: number;
  amount: number;
  month: string;
  empty: boolean;
  /** แถวปัจจุบันในตารางเดือน — ใช้ตรวจว่ารวมหลายเดือนไว้แถวเดียวหรือไม่ */
  rows: UtilRow[];
  onFill: (rows: UtilRow[]) => void;
}) {
  const [state, setState] = useState<{ requests: BudgetRequest[] | null; error: string }>({ requests: null, error: "" });
  const filled = useRef(false);

  useEffect(() => {
    let alive = true;
    filled.current = false;
    setState({ requests: null, error: "" });
    getBudgetRequests({ data: { fiscalYear } })
      .then((requests) => { if (alive) setState({ requests, error: "" }); })
      .catch((e) => { if (alive) setState({ requests: null, error: e instanceof Error ? e.message : String(e) }); });
    return () => { alive = false; };
  }, [fiscalYear, amount]);

  useEffect(() => {
    if (!state.requests || filled.current) return;
    const [first, ...rest] = matchByAmount(state.requests, amount);
    if (!first || rest.length) return;
    const split = splitByMonth(first.items, month);
    // แถวเดียวที่ยอดเท่ากับผลรวมของหลายเดือน (เช่นที่เคยบันทึกไว้รวมกัน) → แยกเป็นแถวละเดือน
    const merged = split.length > 1 && rows.length === 1 && satang(rows[0]!.water) === satang(sumOf(split, "water")) && satang(rows[0]!.electric) === satang(sumOf(split, "electric")) && satang(rows[0]!.internet) === satang(sumOf(split, "internet")) && satang(rows[0]!.misc) === satang(sumOf(split, "misc"));
    if (!empty && !merged) return;
    filled.current = true;
    onFill(split);
  }, [state.requests, amount, month, empty, rows, onFill]);

  if (state.error) return <p className="text-sm text-destructive">ดึงรายการย่อยไม่ได้: {state.error}</p>;
  if (!state.requests) return <p className="text-sm text-muted-foreground">กำลังดึงรายการย่อยจากระบบงบประมาณ...</p>;

  const matches = matchByAmount(state.requests, amount);
  const choices = matches.length ? matches : utilityRequests(state.requests);
  if (!choices.length) return <p className="text-sm text-muted-foreground">ระบบงบประมาณยังไม่มีรายการย่อยค่าสาธารณูปโภค</p>;

  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">
        {matches.length ? "คำขอในระบบงบประมาณที่ยอดตรงกัน" : "ไม่มีคำขอที่ยอดตรงกัน เลือกเองได้ (ตรวจยอดอีกครั้ง)"}
      </p>
      {choices.map((r) => (
        <Button key={r.id} type="button" variant="outline" size="sm" className="h-auto whitespace-normal text-left" onClick={() => onFill(splitByMonth(r.items, month))}>
          ใช้รายการย่อย: {formatThaiDate(r.date)} · {r.description} · {formatMoney(r.amount)}
        </Button>
      ))}
    </div>
  );
}
