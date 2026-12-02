import { describe, expect, it } from "vitest";

import { usernameToSyntheticEmail } from "@/lib/login-identity";

describe("username-only login identity", () => {
  it("maps the requested @min username to its internal sign-in address", () => {
    expect(usernameToSyntheticEmail("@min")).toBe("min@bdmss.local");
  });
});