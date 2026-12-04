import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const { safeNext } = await import("@/components/auth/forms");

describe("safeNext (post-login redirect)", () => {
  it("allows pages in the same locale", () => {
    expect(safeNext("/ar/dashboard/agents", "ar")).toBe("/ar/dashboard/agents");
  });
  it("rejects other sites and protocol-relative URLs", () => {
    expect(safeNext("https://evil.example", "ar")).toBe("/ar/dashboard");
    expect(safeNext("//evil.example/ar/", "ar")).toBe("/ar/dashboard");
    expect(safeNext(null, "en")).toBe("/en/dashboard");
  });
});
