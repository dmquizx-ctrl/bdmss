import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Boxes, CircleAlert, Eye, EyeOff, PackageCheck, School } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "เข้าสู่ระบบ | โรงเรียนบ้านดอนมูล" },
      {
        name: "description",
        content: "เข้าสู่ระบบบริหารงานพัสดุและครุภัณฑ์ โรงเรียนบ้านดอนมูล",
      },
      { property: "og:title", content: "เข้าสู่ระบบ | โรงเรียนบ้านดอนมูล" },
      {
        property: "og:description",
        content: "เข้าสู่ระบบบริหารงานพัสดุและครุภัณฑ์ โรงเรียนบ้านดอนมูล",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  return (
    <main className="min-h-svh bg-muted/50 p-0 md:p-6">
      <div className="mx-auto grid min-h-svh max-w-[1440px] overflow-hidden bg-card md:min-h-[calc(100svh-3rem)] md:rounded-3xl md:border md:border-border/70 md:shadow-xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex xl:p-14">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary-foreground/10">
              <School aria-hidden="true" className="size-6" />
            </span>
            <div>
              <p className="font-bold">โรงเรียนบ้านดอนมูล</p>
              <p className="text-sm text-primary-foreground/75">งานพัสดุและครุภัณฑ์</p>
            </div>
          </div>

          <div className="max-w-xl py-12">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1.5 text-sm">
              <span className="size-2 rounded-full bg-accent" />
              <span>พื้นที่ทำงานของโรงเรียน</span>
            </div>
            <h1 className="text-4xl font-semibold leading-tight xl:text-5xl">
              จัดการทรัพย์สิน
              <br />
              ของโรงเรียนได้อย่างมั่นใจ
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-primary-foreground/80">
              รวมข้อมูลวัสดุ ครุภัณฑ์ การเบิกจ่าย และงบประมาณไว้ในที่เดียว
            </p>

            <div className="mt-10 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-4">
                <PackageCheck aria-hidden="true" className="mb-5 size-5 text-accent" />
                <p className="text-sm font-semibold">วัสดุคงคลัง</p>
                <p className="mt-1 text-xs text-primary-foreground/70">รับเข้าและเบิกจ่าย</p>
              </div>
              <div className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-4">
                <Boxes aria-hidden="true" className="mb-5 size-5 text-accent" />
                <p className="text-sm font-semibold">ครุภัณฑ์</p>
                <p className="mt-1 text-xs text-primary-foreground/70">ติดตามได้เป็นชิ้น</p>
              </div>
              <div className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-4">
                <School aria-hidden="true" className="mb-5 size-5 text-accent" />
                <p className="text-sm font-semibold">งบโรงเรียน</p>
                <p className="mt-1 text-xs text-primary-foreground/70">ดูยอดใช้และคงเหลือ</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-primary-foreground/65">ระบบบริหารงานพัสดุ โรงเรียนบ้านดอนมูล</p>
        </section>

        <section className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 xl:px-20">
          <div className="mx-auto w-full max-w-sm">
            <div className="mb-9 flex items-center gap-3 lg:hidden">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <School aria-hidden="true" className="size-6" />
              </span>
              <div>
                <p className="font-bold text-foreground">โรงเรียนบ้านดอนมูล</p>
                <p className="text-sm text-muted-foreground">ระบบบริหารงานพัสดุ</p>
              </div>
            </div>

            <div className="mb-8">
              <p className="text-sm font-semibold text-primary">ยินดีต้อนรับ</p>
              <h2 className="mt-2 text-3xl font-semibold text-foreground">เข้าสู่ระบบ</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                ใช้อีเมลและรหัสผ่านบัญชีบุคลากรของโรงเรียน
              </p>
            </div>

            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                setMessage("กำลังเตรียมบัญชีบุคลากรสำหรับการเข้าสู่ระบบ");
              }}
            >
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium text-foreground">
                  อีเมล
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="name@school.ac.th"
                  required
                  className="h-11 rounded-xl bg-background"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="password" className="text-sm font-medium text-foreground">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="กรอกรหัสผ่าน"
                    required
                    className="h-11 rounded-xl bg-background pr-12"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    title={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-1 top-1 h-9 w-9 text-muted-foreground"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </div>
              <Button type="submit" className="h-11 w-full rounded-xl text-sm">
                เข้าสู่ระบบ
                <ArrowRight aria-hidden="true" />
              </Button>
              {message ? (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-border bg-muted px-3 py-2.5 text-sm text-muted-foreground"
                >
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
                  {message}
                </p>
              ) : null}
            </form>

            <div className="my-7 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>หรือ</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <Button asChild variant="outline" className="h-11 w-full rounded-xl bg-card">
              <Link to="/dashboard">
                ดูแดชบอร์ดตัวอย่าง
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">
              สำหรับเจ้าหน้าที่พัสดุ ผู้บริหาร และครู
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
