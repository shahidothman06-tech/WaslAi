import { describe, expect, it } from "vitest";
import { formatNumber, timeAgo } from "@/lib/format";

const now = new Date("2026-12-05T12:00:00Z");

describe("timeAgo", () => {
  it("formats in English", () => {
    expect(timeAgo("2026-12-05T11:57:00Z", "en", now)).toBe("3 minutes ago");
    expect(timeAgo("2026-12-04T12:00:00Z", "en", now)).toBe("yesterday");
    expect(timeAgo("2026-12-05T11:59:58Z", "en", now)).toBe("now");
  });
  it("formats in Arabic", () => {
    expect(timeAgo("2026-12-05T11:57:00Z", "ar", now)).toBe("قبل ٣ دقائق");
  });
});

describe("formatNumber", () => {
  it("uses Arabic-Indic digits for Arabic", () => {
    expect(formatNumber(1284, "ar")).toBe("١٬٢٨٤");
    expect(formatNumber(1284, "en")).toBe("1,284");
  });
});
