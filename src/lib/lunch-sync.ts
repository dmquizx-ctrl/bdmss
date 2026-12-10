/** กติกาซิงก์ข้อมูลอาหารกลางวันระหว่างเครื่องนี้กับฐานข้อมูลกลาง */
export type SyncMeta = { version: string; hash: string };
export type RemoteRow = { data: unknown; version: string };

/** แปลงเป็นข้อความโดยเรียงชื่อฟิลด์ (ฐานข้อมูลอาจสลับลำดับฟิลด์) */
export function hashData(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(hashData).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${hashData(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** hasLocal = เครื่องนี้เคยกรอกรายการนี้ไว้ */
export function decideSync(local: unknown, hasLocal: boolean, meta: SyncMeta | null, remote: RemoteRow | null): "pull" | "push" | "conflict" | "same" {
  if (!remote) return hasLocal ? "push" : "same";
  if (!hasLocal || hashData(local) === hashData(remote.data)) return "pull";
  if (!meta) return "conflict";
  const localChanged = hashData(local) !== meta.hash;
  const remoteChanged = remote.version !== meta.version;
  if (!localChanged) return "pull";
  return remoteChanged ? "conflict" : "push";
}
