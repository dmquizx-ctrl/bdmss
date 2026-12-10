import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";

import { AppShell } from "@/components/inventory/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getBudgetOverview, type BudgetOverview } from "@/lib/budget.functions";
import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";

export const Route = createFileRoute("/budget")({
  head: () => ({ meta: [{ title: "โครงการ / งบประมาณ | โรงเรียนบ้านดอนมูล" }, { name: "description", content: "รายการโครงการและกิจกรรม งบประมาณที่ตั้งไว้ ใช้ไป และคงเหลือ จากระบบแผนการเบิกจ่ายงบประมาณ" }] }),
  component: BudgetPage,
});

type Row = Record<string, unknown>;

/** ชื่อฟิลด์ที่เป็นไปได้ — ปรับให้ตรงเมื่อเห็นข้อมูลจริงในส่วน "ข้อมูลดิบ" */
const NAME_KEYS = ["name", "title", "project_name"];
const DEPT_KEYS = ["department", "department_name", "division", "work_group", "group_name", "unit"];
const OWNER_KEYS = ["responsible", "responsible_person", "owner", "owner_name", "person_in_charge"];
const STATUS_KEYS = ["status", "status_label"];
const PARENT_KEYS = ["parent_id", "project_id", "parent_project_id"];
const NO_KEYS = ["no", "number", "seq", "order_no", "code"];

const pick = (r: Row, keys: string[]): string => {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
};
const money = (n: number) => (n ? n.toLocaleString("th-TH", { maximumFractionDigits: 2 }) : "-");

type Line = { id: string; parentId: string; no: string; name: string; dept: string; owner: string; status: string; budget: number; used: number };

function buildLines(o: BudgetOverview): Line[] {
  const used = new Map<string, number>();
  for (const m of o.monthlyPlans) {
    const id = String(m["project_id"] ?? "");
    used.set(id, (used.get(id) ?? 0) + (Number(m["actual_amount"]) || 0));
  }
  const ids = new Set(o.projects.map((p) => String(p["id"] ?? "")));
  return o.projects.map((p) => {
    const parent = PARENT_KEYS.map((k) => (p[k] == null ? "" : String(p[k]))).find((v) => v && ids.has(v)) ?? "";
    const id = String(p["id"] ?? "");
    return {
      id, parentId: parent === id ? "" : parent, no: pick(p, NO_KEYS), name: pick(p, NAME_KEYS) || `(ไม่มีชื่อ #${id})`,
      dept: pick(p, DEPT_KEYS), owner: pick(p, OWNER_KEYS), status: pick(p, STATUS_KEYS),
      budget: Number(p["budget_amount"]) || 0, used: used.get(id) ?? 0,
    };
  });
}

function BudgetPage() {
  const [fy, setFy] = useState(getThaiFiscalYear(new Date()));
  const [data, setData] = useState<BudgetOverview | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      setData((await getBudgetOverview({ data: { fiscalYear: fy } })) as BudgetOverview);
      setState("ok");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, [fy]);
  useEffect(() => { void load(); }, [load]);

  const lines = useMemo(() => (data ? buildLines(data) : []), [data]);
  const depts = useMemo(() => Array.from(new Set(lines.map((l) => l.dept).filter(Boolean))), [lines]);
  const groups = useMemo(() => {
    const kw = q.trim();
    const top = lines.filter((l) => !l.parentId);
    const kids = (id: string) => lines.filter((l) => l.parentId === id);
    const visible = top.filter((t) => (!dept || t.dept === dept) && (!kw || t.name.includes(kw) || kids(t.id).some((k) => k.name.includes(kw))));
    const map = new Map<string, { head: Line; children: Line[] }[]>();
    for (const t of visible) {
      const key = t.dept || "ไม่ระบุฝ่ายงาน";
      map.set(key, [...(map.get(key) ?? []), { head: t, children: kids(t.id) }]);
    }
    return Array.from(map.entries());
  }, [lines, q, dept]);

  const raw = useMemo(() => data ? JSON.stringify({ ปีที่ได้: data.fiscalYearUsed, กลุ่มข้อมูล: data.sections, projects: data.projects.slice(0, 4), monthly_plans: data.monthlyPlans.slice(0, 4) }, null, 2) : "", [data]);

  return (
    <AppShell>
      <div className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">โครงการ / งบประมาณ</h1>
          <span className="text-sm text-muted-foreground">ข้อมูลจากระบบแผนการเบิกจ่ายงบประมาณ (อ่านอย่างเดียว)</span>
          <div className="ml-auto flex items-center gap-2">
            <label className="text-sm">ปีงบประมาณ พ.ศ.</label>
            <Input className="w-24" type="number" value={fy} onChange={(e) => setFy(Number(e.target.value) || fy)} />
            <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="size-4" /> โหลดใหม่</Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="ค้นหาชื่อโครงการ" value={q} onChange={(e) => setQ(e.target.value)} />
          {depts.length > 0 && (
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">ทุกฝ่ายงาน</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
        </div>

        {state === "loading" && <p className="text-sm text-muted-foreground">กำลังดึงข้อมูลจากระบบงบประมาณ…</p>}
        {state === "error" && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">ดึงข้อมูลไม่ได้: {error}</p>}
        {state === "ok" && lines.length === 0 && <p className="text-sm text-muted-foreground">ไม่พบรายการโครงการในปี {fy} (ดูโครงสร้างข้อมูลด้านล่าง)</p>}

        {groups.map(([name, items]) => {
          const sum = items.reduce((t, i) => ({ b: t.b + i.head.budget, u: t.u + i.head.used }), { b: 0, u: 0 });
          return (
            <Card key={name}>
              <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <CardTitle className="text-base">{name}</CardTitle>
                <span className="text-sm text-muted-foreground">ตั้งไว้ {money(sum.b)} · ใช้ไป {money(sum.u)} · คงเหลือ {money(sum.b - sum.u)}</span>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-muted-foreground"><th className="w-12 py-1">ที่</th><th>ชื่อโครงการ/กิจกรรม</th><th>ผู้รับผิดชอบ</th><th className="text-right">งบประมาณ</th><th className="text-right">ใช้ไปแล้ว</th><th className="text-right">คงเหลือ</th><th className="pl-3">สถานะ</th></tr></thead>
                  <tbody>
                    {items.flatMap(({ head, children }) => [head, ...children].map((l, i) => (
                      <tr key={l.id} className="border-b last:border-0">
                        <td className="py-1.5 text-muted-foreground">{i === 0 ? l.no : ""}</td>
                        <td className={i === 0 ? "font-semibold" : "pl-4 text-muted-foreground"}>{i === 0 ? "" : "– "}{l.name}</td>
                        <td>{l.owner}</td>
                        <td className="text-right">{money(l.budget)}</td>
                        <td className="text-right">{money(l.used)}</td>
                        <td className="text-right">{money(l.budget - l.used)}</td>
                        <td className="pl-3">{l.status}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          );
        })}

        {data && (
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">ข้อมูลดิบจากระบบงบประมาณ (ไว้ตรวจชื่อฟิลด์ — ส่งภาพ/คัดลอกให้ผู้พัฒนาได้)</summary>
            <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{raw}</pre>
          </details>
        )}
      </div>
    </AppShell>
  );
}
