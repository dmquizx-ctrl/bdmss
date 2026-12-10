import { describe, expect, it } from "vitest";

import { cleanVendor, normVendorName, rowToVendor, sameVendorData, vendorToRow } from "@/lib/vendors";

describe("vendor directory helpers", () => {
  it("treats names with extra spaces or case as the same shop", () => {
    expect(normVendorName("  ร้าน  ABC  ")).toBe(normVendorName("ร้าน ABC"));
  });

  it("trims fields and detects real changes (e.g. tax id)", () => {
    const a = { name: "ร้านเอ", taxId: "1234567890123", phone: "081" };
    expect(sameVendorData(a, { ...a, name: " ร้านเอ ", phone: "081 " })).toBe(true);
    expect(sameVendorData(a, { ...a, taxId: "1234567890124" })).toBe(false);
  });

  it("round-trips between app fields and database columns", () => {
    const v = cleanVendor({ name: "ร้านบี", address1: "1", address2: "2", phone: "3", taxId: "4", repName: "5", repPos: "6" });
    const row = { id: "x", updated_at: "t", ...vendorToRow(v) };
    expect(rowToVendor(row)).toMatchObject(v);
  });
});
