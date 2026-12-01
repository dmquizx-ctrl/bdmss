import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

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

/**
 * ชื่อผู้ใช้ -> อีเมลสำหรับ Supabase Auth
 * - ถ้าผู้ใช้พิมพ์อีเมลมาเต็ม (มี @) ใช้ตามนั้น
 * - ถ้าพิมพ์เป็นชื่อผู้ใช้ จะต่อท้ายด้วยโดเมนนี้ (แก้ให้ตรงกับบัญชีจริงของระบบได้)
 */
const LOGIN_EMAIL_DOMAIN = "bdmss.local";

function toLoginEmail(username: string) {
  const value = username.trim();
  return value.includes("@") ? value : `${value}@${LOGIN_EMAIL_DOMAIN}`;
}

function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError("");
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: toLoginEmail(username),
        password,
      });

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

  return (
    <main
      className="flex min-h-svh items-center justify-center px-4 py-10"
      style={{ background: "linear-gradient(135deg, #16a34a 0%, #84b229 50%, #facc15 100%)" }}
    >
      <div className="w-full max-w-[448px] rounded-lg bg-white p-6 shadow-2xl sm:p-7">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-[#16a34a]">ระบบบริหารงานพัสดุ</h1>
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
              className="h-10 w-full rounded-md border border-slate-200 bg-[#faf9ff] px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#16a34a] focus:ring-2 focus:ring-[#16a34a]/25"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-900">
              รหัสผ่าน
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="กรุณาใส่รหัสผ่าน"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="h-10 w-full rounded-md border border-slate-200 bg-[#faf9ff] px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#16a34a] focus:ring-2 focus:ring-[#16a34a]/25"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="h-10 w-full rounded-md bg-[#16a34a] text-sm font-semibold text-white transition hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/40 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>
      </div>
    </main>
  );
}
