import { describe, expect, it } from "vitest";
import { parseSse } from "@/lib/sse";

describe("parseSse", () => {
  it("parses complete events and keeps the remainder", () => {
    const { events, rest } = parseSse(
      'event: delta\ndata: {"text":"مر"}\n\nevent: done\ndata: {"cost_usd":"0"}\n\nevent: del',
    );
    expect(events).toEqual([
      { event: "delta", data: { text: "مر" } },
      { event: "done", data: { cost_usd: "0" } },
    ]);
    expect(rest).toBe("event: del");
  });

  it("handles CRLF and non-JSON data", () => {
    const { events } = parseSse("data: hello\r\n\r\n");
    expect(events).toEqual([{ event: "message", data: "hello" }]);
  });
});
