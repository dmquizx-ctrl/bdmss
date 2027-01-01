import type { ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  Landmark,
  LayoutDashboard,
  LogOut,
  PackageSearch,
  Settings,
  School,
  Store,
  Wrench,
} from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { PageScroller } from "@/components/inventory/page-scroller";
import { SystemSwitcher } from "@/components/SystemSwitcher";
import { useAuthGuard } from "@/lib/use-auth-guard";
import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";

const navigation = [
  { id: "dashboard", label: "แดชบอร์ด", icon: LayoutDashboard },
  { id: "materials", label: "ทะเบียนวัสดุ", mobileLabel: "วัสดุ", icon: PackageSearch },
  { id: "assets", label: "ทะเบียนครุภัณฑ์", mobileLabel: "ครุภัณฑ์", icon: Boxes },
  { id: "stock", label: "รับ–จ่ายวัสดุ", mobileLabel: "เบิกจ่าย", icon: ArrowLeftRight },
  { id: "procurement", label: "จัดซื้อจัดจ้าง", mobileLabel: "จัดซื้อ", icon: ClipboardList },
  { id: "budget", label: "โครงการ / งบประมาณ", mobileLabel: "งบประมาณ", icon: Landmark },
  { id: "vendors", label: "ผู้ขาย / ร้านค้า", mobileLabel: "ร้านค้า", icon: Store },
  { id: "repairs", label: "ซ่อมบำรุง", mobileLabel: "ซ่อมบำรุง", icon: Wrench },
  { id: "reports", label: "รายงาน", mobileLabel: "รายงาน", icon: BarChart3 },
  { id: "settings", label: "ตั้งค่า", mobileLabel: "ตั้งค่า", icon: Settings },
] as const;

const mobileNavigation = [
  { ...navigation[0], mobileLabel: "หน้าหลัก" },
  navigation[1],
  navigation[2],
  navigation[3],
  navigation[8],
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (router) => router.location.pathname });
  const isDashboard = pathname === "/dashboard";
  const fiscalYear = getThaiFiscalYear(new Date());
  const navigate = useNavigate();
  const { session, checking } = useAuthGuard();

  async function handleSignOut() {
    await supabase.auth.signOut();
    await navigate({ to: "/" });
  }

  if (checking || !session) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        กำลังตรวจสอบสิทธิ์...
      </div>
    );
  }

  return (
    <SidebarProvider defaultOpen>
      <Sidebar collapsible="icon" className="border-r border-sidebar-border">
        <SidebarHeader className="px-4 pb-4 pt-5">
          <div className="flex items-center gap-3 overflow-hidden">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <School aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-bold">โรงเรียนบ้านดอนมูล</p>
              <p className="mt-0.5 truncate text-xs text-sidebar-foreground/65">งานพัสดุและครุภัณฑ์</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarSeparator />
        <SidebarContent className="pt-2">
          <SidebarGroup>
            <SidebarGroupLabel>เมนูหลัก</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navigation.map((item) => {
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.id}>
                      {item.id === "dashboard" || item.id === "procurement" || item.id === "budget" || item.id === "vendors" || item.id === "materials" ? (
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `/${item.id}`}
                          tooltip={item.label}
                          className="h-10"
                        >
                          <Link to={item.id === "dashboard" ? "/dashboard" : item.id === "budget" ? "/budget" : item.id === "vendors" ? "/vendors" : item.id === "materials" ? "/materials" : "/procurement"}>
                            <Icon aria-hidden="true" />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      ) : (
                        <SidebarMenuButton
                          disabled
                          tooltip={`${item.label} · เร็ว ๆ นี้`}
                          className="h-10"
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="gap-3 px-3 pb-4">
          <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/70 p-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/45 text-sm font-bold text-accent-foreground">
              พ
            </span>
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-semibold">เจ้าหน้าที่พัสดุ</p>
              <p className="truncate text-xs text-sidebar-foreground/65">{session.user.email?.replace(/@bdmss\.app$/, "")}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={handleSignOut}
            className="justify-start text-sidebar-foreground"
          >
            <LogOut aria-hidden="true" />
            <span className="group-data-[collapsible=icon]:hidden">ออกจากระบบ</span>
          </Button>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="min-h-svh min-w-0 overflow-x-hidden bg-background">
        <SystemSwitcher current="bdmss" />
        <header className="sticky top-9 z-20 flex h-16 items-center justify-between border-b border-border/70 bg-background/90 px-4 backdrop-blur-md md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger aria-label="ย่อหรือขยายเมนู" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">ระบบบริหารงานพัสดุ</p>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">โรงเรียนบ้านดอนมูล</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground sm:inline-flex">
              ปีงบประมาณ {fiscalYear}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="การแจ้งเตือน"
              title="การแจ้งเตือน"
              className="relative bg-card"
            >
              <Bell aria-hidden="true" />
              <span className="absolute right-2 top-2 size-2 rounded-full bg-accent ring-2 ring-card" />
            </Button>
            <div className="hidden size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary sm:flex">
              พ
            </div>
          </div>
        </header>

        <div className="min-h-0 min-w-0 flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-8 md:pt-8">
          {children}
        </div>
        <PageScroller />
        <nav
          aria-label="เมนูหลักบนมือถือ"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1.5 shadow-[0_-8px_24px_-20px_var(--foreground)] backdrop-blur-md md:hidden"
        >
          {mobileNavigation.map((item) => {
            const Icon = item.icon;
            const active = item.id === "dashboard" && isDashboard;
            return item.id === "dashboard" ? (
              <Button
                key={item.id}
                asChild
                variant="ghost"
                className={`h-14 flex-col gap-1 rounded-lg px-1 text-[10px] ${active ? "text-primary" : "text-muted-foreground"}`}
              >
                <Link to="/dashboard" aria-current={active ? "page" : undefined}>
                  <Icon aria-hidden="true" className="size-5" />
                  <span>{item.mobileLabel}</span>
                </Link>
              </Button>
            ) : (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                disabled
                title={`${item.label} · เร็ว ๆ นี้`}
                className="h-14 flex-col gap-1 rounded-lg px-1 text-[10px] text-muted-foreground"
              >
                <Icon aria-hidden="true" className="size-5" />
                <span>{item.mobileLabel}</span>
              </Button>
            );
          })}
        </nav>
      </SidebarInset>
    </SidebarProvider>
  );
}
