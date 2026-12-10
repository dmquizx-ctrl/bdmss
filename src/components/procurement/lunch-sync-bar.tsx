import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { loadLunchJob, saveLunchJob } from "@/lib/lunch-jobs.functions";
import { decideSync, hashData, type SyncMeta } from "@/lib/lunch-sync";

type State = "loading" | "saved" | "saving" | "conflict" | "error";

const metaKey = (key: string) => `bdmss.lunchsync.v1:${key}`;
const readMeta = (key: string): SyncMeta | null => {
  try { return JSON.parse(localStorage.getItem(metaKey(key)) ?? "null") as SyncMeta | null; } catch { return null; }
};
const writeMeta = (key: string, m: SyncMeta) => {
  try { localStorage.setItem(metaKey(key), JSON.stringify(m)); } catch { /* ถูกบล็อก */ }
};

export function LunchSyncBar<T>({ syncKey, job, hasLocal, apply }: { syncKey: string; job: T; hasLocal: boolean; apply: (data: T) => void }) {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const latest = useRef({ job, hasLocal, apply });
  latest.current = { job, hasLocal, apply };
  const meta = useRef<SyncMeta | null>(null);
  const ready = useRef(false);
  const busy = useRef(false);

  const fail = (e: unknown) => { setError(e instanceof Error ? e.message : String(e)); setState("error"); };

  const push = useCallback(async (base: string | null) => {
    if (busy.current) return;
    busy.current = true;
    const data = latest.current.job;
    setState("saving");
    try {
      const { version } = await saveLunchJob({ data: { key: syncKey, json: JSON.stringify(data), base } });
      if (!version) { ready.current = false; setState("conflict"); return; }
      meta.current = { version, hash: hashData(data) };
      writeMeta(syncKey, meta.current);
      ready.current = true;
      setState("saved");
      setTick((t) => t + 1); // ถ้าแก้ต่อระหว่างบันทึก ให้บันทึกอีกรอบ
    } catch (e) {
      fail(e);
    } finally {
      busy.current = false;
    }
  }, [syncKey]);

  const sync = useCallback(async (takeRemote = false) => {
    ready.current = false;
    setState("loading");
    try {
      const row = await loadLunchJob({ data: { key: syncKey } });
      const remote = row ? { data: JSON.parse(row.json) as unknown, version: row.version } : null;
      const { job: local, hasLocal: has } = latest.current;
      const action = takeRemote && remote ? "pull" : decideSync(local, has, readMeta(syncKey), remote);
      if (action === "conflict") { meta.current = { version: remote!.version, hash: "" }; setState("conflict"); return; }
      if (action === "push") { await push(remote?.version ?? null); return; }
      if (remote) {
        meta.current = { version: remote.version, hash: hashData(remote.data) };
        writeMeta(syncKey, meta.current);
        latest.current.apply(remote.data as T);
      } else {
        meta.current = null;
      }
      ready.current = true;
      setState("saved");
    } catch (e) {
      fail(e);
    }
  }, [syncKey, push]);

  useEffect(() => { void sync(); }, [sync]);

  // บันทึกอัตโนมัติหลังหยุดแก้ 1.5 วินาที
  const hash = hashData(job);
  useEffect(() => {
    if (!ready.current || !latest.current.hasLocal || meta.current?.hash === hash) return;
    const t = setTimeout(() => void push(meta.current?.version ?? null), 1500);
    return () => clearTimeout(t);
  }, [hash, tick, push]);

  const pending = state === "saved" && hasLocal && meta.current?.hash !== hash;

  return (
    <div className={`doc-skip flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${state === "conflict" || state === "error" ? "border-red-300 bg-red-50 text-red-700" : ""}`}>
      {state === "loading" ? "กำลังโหลดข้อมูลจากส่วนกลาง… (รอสักครู่ก่อนแก้ไข)"
        : state === "saving" || pending ? (
          <>
            <span>กำลังบันทึกขึ้นส่วนกลาง…</span>
            {state !== "saving" && <Button size="sm" onClick={() => void push(meta.current?.version ?? null)}>บันทึกตอนนี้</Button>}
          </>
        )
        : state === "saved" ? (
          <>
            <span>✓ ข้อมูลตรงกับส่วนกลางแล้ว</span>
            <Button size="sm" variant="outline" onClick={() => void sync()}>ตรวจ/บันทึกอีกครั้ง</Button>
          </>
        )
        : state === "conflict" ? (
          <>
            <span>ข้อมูลในเครื่องนี้ไม่ตรงกับส่วนกลาง (อาจมีเครื่องอื่นแก้ไว้) เลือกว่าจะใช้ชุดไหน</span>
            <Button size="sm" variant="outline" onClick={() => void sync(true)}>ใช้ข้อมูลส่วนกลาง</Button>
            <Button size="sm" variant="outline" onClick={() => { if (window.confirm("เขียนทับข้อมูลส่วนกลางด้วยข้อมูลในเครื่องนี้?")) void (async () => {
              try {
                const row = await loadLunchJob({ data: { key: syncKey } });
                await push(row?.version ?? null);
              } catch (e) { fail(e); }
            })(); }}>ใช้ข้อมูลเครื่องนี้</Button>
          </>
        ) : (
          <>
            <span>ยังบันทึกขึ้นส่วนกลางไม่ได้ (ข้อมูลยังอยู่ในเครื่องนี้): {error}</span>
            <Button size="sm" variant="outline" onClick={() => void sync()}>ลองใหม่</Button>
          </>
        )}
    </div>
  );
}
