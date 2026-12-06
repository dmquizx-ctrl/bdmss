import { useState, type CSSProperties, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { usernameToSyntheticEmail } from "@/lib/login-identity";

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

/* ปรับสีหน้า login ได้ที่นี่ที่เดียว */
const PAGE_BACKGROUND =
  "linear-gradient(135deg, #1e3a8a 0%, #0e7490 55%, #2dd4bf 100%)"; // น้ำเงินเข้ม → ฟ้าเขียว → เขียวมิ้นต์
const ACCENT = "#0f766e"; // สีหัวเรื่อง ปุ่ม และกรอบช่องกรอกตอนคลิก
const ACCENT_HOVER = "#115e59";

function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
    "h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";

  return (
    <main
      className="flex min-h-svh items-center justify-center px-4 py-10"
      style={
        {
          background: PAGE_BACKGROUND,
          "--accent": ACCENT,
          "--accent-hover": ACCENT_HOVER,
        } as CSSProperties
      }
    >
      <div className="w-full max-w-[448px] rounded-xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-[var(--accent)]">ระบบบริหารงานพัสดุ</h1>
          <p className="mt-1 text-lg text-slate-500">โรงเรียนบ้านดอนมูล</p>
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
              autoComplete="username"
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
            className="h-11 w-full rounded-md bg-[var(--accent)] text-base font-semibold text-white transition hover:bg-[var(--accent-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>
      </div>
    </main>
  );
}
