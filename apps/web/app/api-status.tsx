"use client";

import { useEffect, useState } from "react";

type State = "checking" | "ok" | "down";

export function ApiStatus() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal, cache: "no-store" })
      .then((res) => setState(res.ok ? "ok" : "down"))
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === "AbortError")) setState("down");
      });
    return () => controller.abort();
  }, []);

  const label = {
    checking: "Checking API… · جارٍ التحقق",
    ok: "API connected · الخادم متصل",
    down: "API unreachable · الخادم غير متاح",
  }[state];
  const dot = { checking: "bg-yellow-400", ok: "bg-emerald-500", down: "bg-red-500" }[state];

  return (
    <p className="inline-flex items-center gap-2 text-sm opacity-80" data-testid="api-status" data-state={state}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </p>
  );
}
