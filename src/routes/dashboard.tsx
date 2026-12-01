import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  ClipboardCheck,
  PackageSearch,
  Search,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/inventory/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "แดชบอร์ดพัสดุ | โรงเรียนบ้านดอนมูล" },
      {
        name: "description",
        content: "ภาพรวมวัสดุ ครุภัณฑ์ คำขอจัดซื้อ และงบประมาณของโรงเรียนบ้านดอนมูล",
      },
      { property: "og:title", content: "แดชบอร์ดพัสดุ | โรงเรียนบ้านดอนมูล" },
      {
        property: "og:description",
        content: "ภาพรวมวัสดุ ครุภัณฑ์ คำขอจัดซื้อ และงบประมาณของโรงเรียนบ้านดอนมูล",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

const monthlySpending = [
  { month: "ต.ค.", amount: 14500 },
  { month: "พ.ย.", amount: 22300 },
  { month: "ธ.ค.", amount: 19800 },
  { month: "ม.ค.", amount: 25400 },
  { month: "ก.พ.", amount: 17800 },
  { month: "มี.ค.", amount: 29100 },
  { month: "เม.ย.", amount: 21200 },
  { month: "พ.ค.", amount: 25600 },
  { month: "มิ.ย.", amount: 31200 },
  { month: "ก.ค.", amount: 18600 },
  { month: "ส.ค.", amount: 23800 },
  { month: "ก.ย.", amount: 16400 },
];

const categoryShare = [
  { name: "สำนักงาน", value: 42, color: "var(--chart-1)", marker: "bg-chart-1" },
  { name: "การเรียนการสอน", value: 32, color: "var(--chart-2)", marker: "bg-chart-2" },
  { name: "คอมพิวเตอร์", value: 16, color: "var(--chart-3)", marker: "bg-chart-3" },
  { name: "งานบ้านงานครัว", value: 10, color: "var(--chart-4)", marker: "bg-chart-4" },
];

type ActivityType = "รับเข้า" | "เบิกจ่าย" | "ขอซื้อ";

const activities: Array<{
  item: string;
  category: string;
  amount: string;
  date: string;
  type: ActivityType;
}> = [
  { item: "ปากกาลูกลื่น สีน้ำเงิน", category: "วัสดุสำนักงาน", amount: "12 ด้าม", date: "24 พ.ย. 2569", type: "รับเข้า" },
  { item: "กระดาษ A4 80 แกรม", category: "วัสดุสำนักงาน", amount: "5 รีม", date: "23 พ.ย. 2569", type: "เบิกจ่าย" },
  { item: "หมึกพิมพ์ Epson 003", category: "วัสดุคอมพิวเตอร์", amount: "2 ขวด", date: "22 พ.ย. 2569", type: "ขอซื้อ" },
  { item: "โต๊ะนักเรียนไม้", category: "ครุภัณฑ์ห้องเรียน", amount: "8 ตัว", date: "20 พ.ย. 2569", type: "เบิกจ่าย" },
  { item: "หนังสืออ่านเสริม", category: "วัสดุการเรียนการสอน", amount: "25 เล่ม", date: "19 พ.ย. 2569", type: "รับเข้า" },
];

const stockAlerts = [
  { name: "กระดาษ A4 80 แกรม", category: "วัสดุสำนักงาน", current: "6 รีม", threshold: "ขั้นต่ำ 10 รีม", level: "low" },
  { name: "หมึกพิมพ์ Epson 003", category: "วัสดุคอมพิวเตอร์", current: "2 ขวด", threshold: "ขั้นต่ำ 3 ขวด", level: "critical" },
  { name: "ปากกาลูกลื่น สีน้ำเงิน", category: "วัสดุสำนักงาน", current: "18 ด้าม", threshold: "ขั้นต่ำ 20 ด้าม", level: "low" },
] as const;

const activityBadgeClass: Record<ActivityType, string> = {
  รับเข้า: "border-transparent bg-secondary text-secondary-foreground",
  เบิกจ่าย: "border-transparent bg-primary/10 text-primary",
  ขอซื้อ: "border-transparent bg-accent/35 text-accent-foreground",
};

const numberFormatter = new Intl.NumberFormat("th-TH");

function DashboardPage() {
  const [searchText, setSearchText] = useState("");
  const fiscalYear = getThaiFiscalYear(new Date());
  const todayLabel = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  const visibleActivities = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase("th-TH");
    if (!query) return activities;
    return activities.filter((activity) =>
      `${activity.item} ${activity.category} ${activity.type}`.toLocaleLowerCase("th-TH").includes(query),
    );
  }, [searchText]);

  return (
    <AppShell>
      <div className="mx-auto max-w-[1440px] space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-primary">ข้อมูลตัวอย่าง · {todayLabel}</p>
            <h1 className="mt-1 text-2xl font-semibold text-foreground sm:text-3xl">ภาพรวมงานพัสดุ</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              สรุปวัสดุ ครุภัณฑ์ และงบประมาณประจำปีงบประมาณ {fiscalYear}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start rounded-xl border border-border/70 bg-card px-3.5 py-2 text-sm font-medium text-foreground sm:self-auto">
            <span className="size-2 rounded-full bg-primary" />
            ปีงบประมาณ {fiscalYear}
          </div>
        </div>

        <section aria-label="สรุปภาพรวม" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="ครุภัณฑ์ทั้งหมด" value="236" note="รายการในทะเบียน" icon={Boxes} iconTone="primary" trend="เพิ่ม 8 รายการในปีนี้" />
          <StatCard label="วัสดุใกล้หมด" value="12" note="รายการที่ควรตรวจสอบ" icon={PackageSearch} iconTone="amber" trend="3 รายการต่ำกว่าขั้นต่ำ" />
          <StatCard label="คำขอรออนุมัติ" value="4" note="รายการรอผู้อำนวยการ" icon={ClipboardCheck} iconTone="blue" trend="2 รายการส่งวันนี้" />
          <StatCard label="งบประมาณคงเหลือ" value="฿82,450" note="จากงบที่จัดสรรทั้งหมด" icon={Wallet} iconTone="orange" trend="ใช้ไปแล้ว 67%" />
        </section>

        <section aria-label="กราฟสรุป" className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
          <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 p-5 pb-2 sm:p-6 sm:pb-2">
              <div>
                <CardTitle className="text-base">การใช้จ่ายรายเดือน</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">ยอดจัดซื้อและจัดจ้าง · ปีงบประมาณ {fiscalYear}</p>
              </div>
              <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">บาท</span>
            </CardHeader>
            <CardContent className="px-3 pb-5 pt-2 sm:px-5 sm:pb-6">
              <div className="h-[250px] w-full sm:h-[280px]" aria-label="กราฟแท่งแสดงยอดใช้จ่ายรายเดือน">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlySpending} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} stroke="var(--muted-foreground)" />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      stroke="var(--muted-foreground)"
                      tickFormatter={(value: number) => `${numberFormatter.format(value / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(value) => [`฿${numberFormatter.format(Number(value))}`, "ยอดจัดซื้อ"]}
                      cursor={{ fill: "var(--muted)" }}
                    />
                    <Bar dataKey="amount" fill="var(--chart-1)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/70 shadow-sm">
            <CardHeader className="p-5 pb-2 sm:p-6 sm:pb-2">
              <CardTitle className="text-base">สัดส่วนหมวดวัสดุ</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">จำนวนรายการตามหมวดในทะเบียน</p>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 sm:px-6 sm:pb-6">
              <div className="relative mx-auto h-[220px] w-full max-w-[340px]" aria-label="กราฟวงกลมสัดส่วนหมวดวัสดุ">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryShare}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {categoryShare.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [`${numberFormatter.format(Number(value))} รายการ`, "จำนวน"]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs text-muted-foreground">รวมทั้งหมด</span>
                  <span className="mt-1 text-2xl font-semibold text-foreground">100</span>
                  <span className="text-xs text-muted-foreground">รายการ</span>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                {categoryShare.map((category) => (
                  <div key={category.name} className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span className={`size-2 shrink-0 rounded-full ${category.marker}`} />
                    <span className="truncate">{category.name}</span>
                    <span className="ml-auto font-medium text-foreground">{category.value}%</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
          <Card className="rounded-2xl border-border/70 shadow-sm">
            <CardHeader className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <CardTitle className="text-base">รายการเคลื่อนไหวล่าสุด</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">รับเข้า เบิกจ่าย และคำขอจัดซื้อ</p>
              </div>
              <div className="relative w-full sm:max-w-[230px]">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="ค้นหารายการล่าสุด"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="ค้นหารายการ..."
                  className="h-9 rounded-lg bg-background pl-9 text-sm"
                />
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-2 sm:px-2">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-sm">
                  <thead>
                    <tr className="border-y border-border/70 bg-muted/50 text-xs font-medium text-muted-foreground">
                      <th scope="col" className="px-5 py-3">รายการ</th>
                      <th scope="col" className="px-3 py-3">กิจกรรม</th>
                      <th scope="col" className="px-3 py-3">วันที่</th>
                      <th scope="col" className="px-5 py-3 text-right">จำนวน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleActivities.map((activity) => (
                      <tr key={`${activity.item}-${activity.date}`} className="border-b border-border/60 last:border-0">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-foreground">{activity.item}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{activity.category}</p>
                        </td>
                        <td className="px-3 py-3.5">
                          <Badge className={activityBadgeClass[activity.type]}>{activity.type}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-muted-foreground">{activity.date}</td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium text-foreground">{activity.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleActivities.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <Search aria-hidden="true" className="mx-auto size-5 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium text-foreground">ไม่พบรายการที่ค้นหา</p>
                    <p className="mt-1 text-xs text-muted-foreground">ลองค้นหาด้วยชื่อวัสดุหรือประเภทกิจกรรม</p>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/70 shadow-sm">
            <CardHeader className="flex flex-row items-start gap-3 space-y-0 p-5 sm:p-6">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/30 text-accent-foreground">
                <AlertTriangle aria-hidden="true" className="size-4" />
              </span>
              <div>
                <CardTitle className="text-base">วัสดุใกล้ถึงจุดสั่งซื้อ</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">ตรวจสอบรายการก่อนคงเหลือไม่พอใช้</p>
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 sm:px-6 sm:pb-6">
              <div className="divide-y divide-border/70">
                {stockAlerts.map((item) => (
                  <div key={item.name} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.category} · {item.threshold}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-foreground">{item.current}</p>
                      <Badge
                        className={
                          item.level === "critical"
                            ? "mt-1 border-transparent bg-destructive/10 text-destructive"
                            : "mt-1 border-transparent bg-accent/35 text-accent-foreground"
                        }
                      >
                        {item.level === "critical" ? "ต่ำกว่าขั้นต่ำ" : "ใกล้หมด"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4 text-sm">
                <span className="text-muted-foreground">ยอดคงเหลืองบประมาณ</span>
                <span className="font-semibold text-foreground">฿82,450</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-primary">
                <TrendingUp aria-hidden="true" className="size-3.5" />
                <span>ข้อมูลตัวอย่าง ณ ปีงบประมาณ {fiscalYear}</span>
                <ArrowUpRight aria-hidden="true" className="ml-auto size-3.5" />
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </AppShell>
  );
}

type StatCardProps = {
  label: string;
  value: string;
  note: string;
  trend: string;
  icon: typeof Boxes;
  iconTone: "primary" | "amber" | "blue" | "orange";
};

const statIconTones = {
  primary: "bg-primary/10 text-primary",
  amber: "bg-accent/35 text-accent-foreground",
  blue: "bg-chart-3/15 text-chart-3",
  orange: "bg-chart-4/15 text-chart-4",
};

function StatCard({ label, value, note, trend, icon: Icon, iconTone }: StatCardProps) {
  return (
    <Card className="rounded-2xl border-border/70 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <p className="mt-2 truncate text-2xl font-semibold text-foreground">{value}</p>
          </div>
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${statIconTones[iconTone]}`}>
            <Icon aria-hidden="true" className="size-5" />
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/70 pt-3">
          <span className="text-xs text-muted-foreground">{note}</span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            {iconTone === "amber" ? <AlertTriangle aria-hidden="true" className="size-3.5" /> : <ArrowUpRight aria-hidden="true" className="size-3.5" />}
            {trend}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}