"use client";

import { Send, Square } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { errorMessage } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { streamApi } from "@/lib/sse";
import { cn } from "@/lib/utils";

export type TurnStats = {
  model: string;
  stop_reason: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: string;
  latency_ms: number;
};
type Turn = { role: "user" | "assistant"; content: string; stats?: TurnStats; error?: string };

export const fieldClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export function formatUsd(value: string | number, locale: string): string {
  const n = Number(value);
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: n > 0 && n < 0.01 ? 6 : 2,
  }).format(n);
}

/**
 * A streaming chat box. Posts `{...body, messages}` to `path` and renders the SSE reply.
 * Remount it (change its `key`) to start a new chat.
 */
export function ChatPanel({
  path,
  body,
  assistantName,
  emptyText,
  disabled,
  onTurnDone,
  className,
}: {
  path: string | null;
  body?: Record<string, unknown>;
  assistantName?: string;
  emptyText?: string;
  disabled?: boolean;
  onTurnDone?: () => void;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || streaming || !path || disabled) return;
    const history = [...turns.filter((x) => !x.error && x.content), { role: "user" as const, content: text }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const update = (fn: (last: Turn) => Turn) =>
      setTurns((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);

    try {
      const payload = { ...body, messages: history.map(({ role, content }) => ({ role, content })) };
      for await (const ev of streamApi(path, payload, controller.signal)) {
        if (ev.event === "delta") {
          const chunk = (ev.data as { text: string }).text;
          update((last) => ({ ...last, content: last.content + chunk }));
        } else if (ev.event === "done") {
          update((last) => ({ ...last, stats: ev.data as TurnStats }));
        } else if (ev.event === "error") {
          const code = (ev.data as { code: string }).code;
          update((last) => ({ ...last, error: errorMessage(t, new ApiError(0, code, code)) }));
        }
      }
    } catch (err) {
      update((last) => ({ ...last, error: errorMessage(t, err) }));
    } finally {
      setStreaming(false);
      abortRef.current = null;
      onTurnDone?.();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  function statsLine(s: TurnStats): string {
    return t.playground.stats
      .replace("{in}", formatNumber(s.input_tokens, locale))
      .replace("{out}", formatNumber(s.output_tokens, locale))
      .replace("{cost}", formatUsd(s.cost_usd, locale))
      .replace("{secs}", formatNumber(Math.round(s.latency_ms / 100) / 10, locale));
  }

  return (
    <Card className={cn("flex flex-col overflow-hidden", className)}>
      <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" data-testid="transcript">
        {turns.length === 0 && (
          <p className="py-16 text-center text-sm text-muted-foreground">{emptyText ?? t.playground.empty}</p>
        )}
        {turns.map((turn, i) => (
          <div key={i} className={cn("flex", turn.role === "user" ? "justify-end" : "justify-start")}>
            <div
              data-testid={`turn-${turn.role}`}
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-3 text-sm",
                turn.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              <p className="mb-1 text-xs font-medium opacity-70">
                {turn.role === "user" ? t.playground.you : (assistantName ?? t.playground.assistant)}
              </p>
              <div dir="auto" className="whitespace-pre-wrap leading-relaxed">
                {turn.content || (streaming && i === turns.length - 1 && !turn.error ? t.playground.thinking : "")}
              </div>
              {turn.stats?.stop_reason === "max_tokens" && (
                <p className="mt-2 text-xs text-muted-foreground">{t.playground.cutOff}</p>
              )}
              {turn.stats?.stop_reason === "refusal" && (
                <p className="mt-2 text-xs text-muted-foreground">{t.playground.refused}</p>
              )}
              {turn.error && (
                <p className="mt-2 text-xs text-destructive" role="alert" data-testid="turn-error">
                  {turn.error}
                </p>
              )}
              {turn.stats && (
                <p className="mt-2 text-xs text-muted-foreground" data-testid="turn-stats">
                  {statsLine(turn.stats)}
                </p>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t p-3">
        <label htmlFor="chat-input" className="sr-only">
          {t.playground.placeholder}
        </label>
        <textarea
          id="chat-input"
          dir="auto"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t.playground.placeholder}
          maxLength={4000}
          disabled={disabled}
          className={cn(fieldClass, "min-h-11 resize-none")}
        />
        {streaming ? (
          <Button type="button" variant="outline" onClick={() => abortRef.current?.abort()}>
            <Square aria-hidden />
            {t.playground.stop}
          </Button>
        ) : (
          <Button type="submit" disabled={!input.trim() || !path || disabled}>
            <Send aria-hidden className="rtl:-scale-x-100" />
            {t.playground.send}
          </Button>
        )}
      </form>
    </Card>
  );
}
