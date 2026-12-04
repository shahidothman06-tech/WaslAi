"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

type State = "checking" | "ok" | "down";

const dotClass: Record<State, string> = {
  checking: "bg-yellow-400",
  ok: "bg-success",
  down: "bg-destructive",
};

export function ApiStatus() {
  const { t } = useI18n();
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

  return (
    <p
      className="inline-flex items-center gap-2 text-sm text-muted-foreground"
      data-testid="api-status"
      data-state={state}
      role="status"
    >
      <span className={`size-2 rounded-full ${dotClass[state]}`} aria-hidden />
      {t.apiStatus[state]}
    </p>
  );
}
