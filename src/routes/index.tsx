import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { usernameToSyntheticEmail } from "@/lib/login-identity";
import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "เข้าสู่ระบบ | ระบบบริหารงานพัสดุ โรงเรียนบ้านดอนมูล" },
      {
        name: "description",
        content: "เข้าสู่ระบบบริหารงานพัสดุและครุภัณฑ์ โรงเรียนบ้านดอนมูล",
      },
      { property: "og:title", content: "เข้าสู่ระบบ | ระบบบริหารงานพัสดุ โรงเรียนบ้านดอนมูล" },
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

/* ปรับสีหน้า login ได้ที่นี่ที่เดียว — ใช้โทนเขียว-ทองเดียวกับธีมของระบบใน styles.css */
const PAGE_BACKGROUND =
  "linear-gradient(135deg, oklch(0.3 0.08 158) 0%, oklch(0.44 0.11 154) 55%, oklch(0.6 0.13 158) 100%)"; // เขียวเข้ม → เขียว → เขียวสด
const ACCENT = "oklch(0.44 0.11 154)"; // สีหัวเรื่อง ปุ่ม และกรอบช่องกรอกตอนคลิก
const ACCENT_HOVER = "oklch(0.37 0.1 155)";
const GOLD = "oklch(0.84 0.15 82)"; // สีทองเดียวกับ --accent ของธีม ใช้เป็นจุดเน้น

function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // เช็กเซสชันเดิมก่อน: ถ้ายังล็อกอินค้างอยู่ให้ข้ามไป /dashboard เลย ไม่ต้องกรอกซ้ำ
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session) void navigate({ to: "/dashboard", replace: true });
        else setCheckingSession(false);
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const email = usernameToSyntheticEmail(username);
    if (!email) {
      setError("กรุณากรอกชื่อผู้ใช้");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

      if (signInError) {
        setError("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
        return;
      }

      await navigate({ to: "/dashboard" });
    } catch {
      setError("ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "h-10 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-[16px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";

  if (checkingSession) {
    return <main className="min-h-svh" style={{ background: PAGE_BACKGROUND }} aria-busy="true" />;
  }

  return (
    <main
      className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-4 py-10"
      style={
        {
          background: PAGE_BACKGROUND,
          "--accent": ACCENT,
          "--accent-hover": ACCENT_HOVER,
        } as CSSProperties
      }
    >
      {/* วงกลมโปร่งแสงตกแต่งพื้นหลัง */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full opacity-20"
        style={{ background: GOLD }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-20 size-96 rounded-full border-[28px] border-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-24 left-[12%] size-24 rounded-full border-4 border-white/10"
      />

      <div
        className="relative w-full max-w-[400px] rounded-xl border-t-4 bg-white p-6 shadow-2xl sm:p-7"
        style={{ borderTopColor: GOLD }}
      >
        <div className="mb-5 text-center">
          <img
            src="/school-logo.png"
            alt="ตราโรงเรียนบ้านดอนมูล"
            width={96}
            height={94}
            className="mx-auto mb-3 h-24 w-auto"
          />
          <h1 className="font-display text-xl font-bold text-[var(--accent)]">
            ระบบบริหารงานพัสดุ
          </h1>
          <p className="font-serif mt-0.5 text-base font-semibold text-slate-600">
            โรงเรียนบ้านดอนมูล
          </p>
          <div
            aria-hidden="true"
            className="mx-auto mt-3 h-1 w-12 rounded-full"
            style={{ background: GOLD }}
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-900">
              ชื่อผู้ใช้
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="off"
              placeholder="กรุณาใส่ชื่อผู้ใช้"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-900">
              รหัสผ่าน
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="กรุณาใส่รหัสผ่าน"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                title={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" className="size-5" />
                ) : (
                  <Eye aria-hidden="true" className="size-5" />
                )}
              </button>
            </div>
          </div>

          {error ? (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="font-display h-10 w-full rounded-md bg-[var(--accent)] text-[16px] font-semibold text-white transition hover:bg-[var(--accent-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>
      </div>

      <p className="relative mt-5 text-center text-sm text-white/80">
        โรงเรียนบ้านดอนมูล · ปีงบประมาณ {getThaiFiscalYear(new Date())}
      </p>
    </main>
  );
}
