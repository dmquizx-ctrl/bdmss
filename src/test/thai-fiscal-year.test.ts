import { describe, expect, it } from "vitest";

import { getThaiFiscalYear } from "@/lib/thai-fiscal-year";

describe("Thai fiscal year", () => {
  it("keeps September 30, 2026 in fiscal year 2569", () => {
    expect(getThaiFiscalYear(new Date(2026, 8, 30))).toBe(2569);
  });

  it("starts fiscal year 2570 on October 1, 2026", () => {
    expect(getThaiFiscalYear(new Date(2026, 9, 1))).toBe(2570);
  });
});