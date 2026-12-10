import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { VendorPicker } from "@/components/procurement/vendor-directory";

const list = [
  { id: "1", name: "ร้านเอ", address1: "", address2: "", phone: "", taxId: "111", repName: "", repPos: "", updatedAt: "" },
  { id: "2", name: "ร้านบี", address1: "", address2: "", phone: "", taxId: "222", repName: "", repPos: "", updatedAt: "" },
];

describe("VendorPicker", () => {
  it("shows every vendor from the database as a clickable button", () => {
    const onPick = vi.fn();
    render(<VendorPicker list={list} status="ok" selectedName="" onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: /ร้านบี/ }));
    expect(onPick).toHaveBeenCalledWith("ร้านบี");
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("tells the user when the list is still empty", () => {
    render(<VendorPicker list={[]} status="ok" selectedName="" onPick={() => {}} />);
    expect(screen.getByText(/ยังไม่มีผู้ขายในรายชื่อกลาง/)).toBeTruthy();
  });
});
