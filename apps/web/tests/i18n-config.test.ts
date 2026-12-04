import { describe, expect, it } from "vitest";
import { dirFor, isLocale, negotiateLocale, switchLocalePath } from "@/lib/i18n/config";

describe("negotiateLocale", () => {
  it("prefers an explicit cookie", () => {
    expect(negotiateLocale("en", "ar-SA,ar;q=0.9")).toBe("en");
  });
  it("ignores an invalid cookie", () => {
    expect(negotiateLocale("fr", "en-US,en;q=0.9")).toBe("en");
  });
  it("uses the highest-quality supported language", () => {
    expect(negotiateLocale(undefined, "fr-FR;q=1, en;q=0.5, ar;q=0.8")).toBe("ar");
    expect(negotiateLocale(undefined, "en-GB,en;q=0.9")).toBe("en");
  });
  it("falls back to Arabic", () => {
    expect(negotiateLocale(undefined, null)).toBe("ar");
    expect(negotiateLocale(undefined, "fr,de;q=0.8")).toBe("ar");
    expect(negotiateLocale(undefined, "en;q=0")).toBe("ar");
  });
});

describe("switchLocalePath", () => {
  it("swaps an existing prefix", () => {
    expect(switchLocalePath("/en/dashboard/agents", "ar")).toBe("/ar/dashboard/agents");
    expect(switchLocalePath("/ar", "en")).toBe("/en");
  });
  it("adds a prefix when missing", () => {
    expect(switchLocalePath("/", "en")).toBe("/en");
    expect(switchLocalePath("/pricing", "ar")).toBe("/ar/pricing");
  });
});

describe("helpers", () => {
  it("knows directions and locales", () => {
    expect(dirFor("ar")).toBe("rtl");
    expect(dirFor("en")).toBe("ltr");
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("AR")).toBe(false);
  });
});
