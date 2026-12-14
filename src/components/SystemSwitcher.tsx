import { CalendarRange, Package, Wallet } from "lucide-react";

/** ทางลัดสลับระหว่าง 3 ระบบของโรงเรียน (ไฟล์เดียวกันในทุกระบบ) — คลิก = เปิดในแท็บเดิม · Ctrl+คลิก / คลิกกลาง = เปิดแท็บใหม่ */
export const SYSTEMS = [
  { id: "bdmv", label: "ระบบการเงิน", full: "ระบบจัดการการเงิน", href: "https://bdmv.vercel.app/", icon: Wallet },
  { id: "budgetdm", label: "แผนการเบิกจ่าย", full: "ระบบแผนการเบิกจ่ายงบประมาณ", href: "https://budgetdm.vercel.app/", icon: CalendarRange },
  { id: "bdmss", label: "ระบบพัสดุ", full: "ระบบบริหารงานพัสดุ", href: "https://bdmss.vercel.app/dashboard", icon: Package },
] as const;

export type SystemId = (typeof SYSTEMS)[number]["id"];

/** แถบบางๆ บนสุดของหน้า (สูง 36px) มีไอคอนสลับไปอีกระบบ */
export function SystemSwitcher({ current }: { current: SystemId }) {
  return (
    <nav
      aria-label="สลับระบบ"
      className="no-print sticky top-0 z-40 flex h-9 items-center gap-1 bg-slate-900 px-2 text-white shadow-sm print:hidden sm:px-4"
    >
      <span className="mr-2 hidden text-xs text-slate-300 md:inline">โรงเรียนบ้านดอนมูล</span>
      {SYSTEMS.map((sys) => {
        const Icon = sys.icon;
        const active = sys.id === current;
        return (
          <a
            key={sys.id}
            href={sys.href}
            title={`${sys.full}${active ? " (ระบบนี้)" : " · Ctrl+คลิก = เปิดแท็บใหม่"}`}
            aria-current={active ? "page" : undefined}
            className={[
              "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors",
              active ? "pointer-events-none bg-white text-slate-900" : "text-slate-200 hover:bg-white/15 hover:text-white",
            ].join(" ")}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{sys.label}</span>
          </a>
        );
      })}
    </nav>
  );
}
