import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/**
 * ตรวจว่าผู้ใช้ล็อกอินแล้วหรือยัง ถ้ายังไม่ล็อกอิน (หรือออกจากระบบ/เซสชันหมดอายุ)
 * จะส่งกลับไปหน้าเข้าสู่ระบบ "/" ทันที
 */
export function useAuthGuard() {
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession) void navigate({ to: "/" });
    });

    supabase.auth
      .getSession()
      .then(({ data: current }) => {
        if (!active) return;
        setSession(current.session);
        setChecking(false);
        if (!current.session) void navigate({ to: "/" });
      })
      .catch(() => {
        if (!active) return;
        setChecking(false);
        void navigate({ to: "/" });
      });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  return { session, checking };
}
