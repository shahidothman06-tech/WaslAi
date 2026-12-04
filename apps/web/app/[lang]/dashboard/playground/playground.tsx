"use client";

import { Info, RotateCcw, Send, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { errorMessage, Notice } from "@/components/auth/form-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { streamApi } from "@/lib/sse";
import { cn } from "@/lib/utils";

type Model = { id: string; label: string; provider: string; tier: string; is_test: boolean };
type Models = { default: string | null; models: Model[] };
type Stats = {
  model: string;
  stop_reason: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: string;
  latency_ms: number;
};
type Turn = { role: "user" | "assistant"; content: string; stats?: Stats; error?: string };
type Usage = { total_cost_usd: string; total_calls: number };

const fieldClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function formatUsd(value: string | number, locale: string): string {
  const n = Number(value);
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: n > 0 && n < 0.01 ? 6 : 2,
  }).format(n);
}

export function Playground() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const workspaceId = me?.workspaces[0]?.id;
  const [models, setModels] = useState<Models | null>(null);
  const [model, setModel] = useState<string>("");
  const [system, setSystem] = useState("");
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadUsage = useCallback(() => {
    if (!workspaceId) return;
    api<Usage>(`/workspaces/${workspaceId}/usage`)
      .then(setUsage)
      .catch(() => undefined);
  }, [workspaceId]);

  useEffect(() => {
    let cancelled = false;
    api<Models>("/models")
      .then((m) => {
        if (cancelled) return;
        setModels(m);
        setModel(m.default ?? m.models[0]?.id ?? "");
      })
      .catch((err) => !cancelled && setError(errorMessage(t, err)));
    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    api<Usage>(`/workspaces/${workspaceId}/usage`)
      .then((u) => !cancelled && setUsage(u))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);

  const selected = models?.models.find((m) => m.id === model);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || streaming || !workspaceId) return;
    setError(null);
    const history = [...turns.filter((x) => !x.error && x.content), { role: "user" as const, content: text }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const update = (fn: (last: Turn) => Turn) =>
      setTurns((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);

    try {
      const body = {
        model: model || undefined,
        system: system.trim() || undefined,
        messages: history.map(({ role, content }) => ({ role, content })),
      };
      for await (const ev of streamApi(`/workspaces/${workspaceId}/playground`, body, controller.signal)) {
        if (ev.event === "delta") {
          const chunk = (ev.data as { text: string }).text;
          update((last) => ({ ...last, content: last.content + chunk }));
        } else if (ev.event === "done") {
          update((last) => ({ ...last, stats: ev.data as Stats }));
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
      loadUsage();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  function statsLine(s: Stats): string {
    return t.playground.stats
      .replace("{in}", formatNumber(s.input_tokens, locale))
      .replace("{out}", formatNumber(s.output_tokens, locale))
      .replace("{cost}", formatUsd(s.cost_usd, locale))
      .replace("{secs}", formatNumber(Math.round(s.latency_ms / 100) / 10, locale));
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="flex min-h-[70vh] flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t.playground.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.playground.subtitle}</p>
        </div>

        {selected?.is_test && (
          <div
            data-testid="test-model-banner"
            className="flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5 text-sm"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <span>{t.playground.testBanner}</span>
          </div>
        )}
        {error && <Notice kind="error">{error}</Notice>}

        <Card className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" data-testid="transcript">
            {turns.length === 0 && (
              <p className="py-16 text-center text-sm text-muted-foreground">{t.playground.empty}</p>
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
                    {turn.role === "user" ? t.playground.you : t.playground.assistant}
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
            <label htmlFor="pg-input" className="sr-only">
              {t.playground.placeholder}
            </label>
            <textarea
              id="pg-input"
              dir="auto"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t.playground.placeholder}
              maxLength={4000}
              className={cn(fieldClass, "min-h-11 resize-none")}
            />
            {streaming ? (
              <Button type="button" variant="outline" onClick={() => abortRef.current?.abort()}>
                <Square aria-hidden />
                {t.playground.stop}
              </Button>
            ) : (
              <Button type="submit" disabled={!input.trim() || !models?.models.length}>
                <Send aria-hidden className="rtl:-scale-x-100" />
                {t.playground.send}
              </Button>
            )}
          </form>
        </Card>
      </div>

      <aside className="space-y-4">
        <Card className="space-y-4 p-4">
          <div className="space-y-2">
            <Label htmlFor="pg-model">{t.playground.model}</Label>
            <select
              id="pg-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              disabled={streaming || !models}
              className={cn(fieldClass, "h-10 py-0")}
            >
              {models?.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.is_test ? t.playground.testModel : m.label}
                </option>
              ))}
            </select>
            {selected?.is_test && <Badge variant="success">{t.playground.free}</Badge>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="pg-system">{t.playground.system}</Label>
            <textarea
              id="pg-system"
              dir="auto"
              rows={4}
              value={system}
              onChange={(e) => setSystem(e.target.value)}
              placeholder={t.playground.systemPlaceholder}
              maxLength={4000}
              className={cn(fieldClass, "resize-y")}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={streaming || turns.length === 0}
            onClick={() => setTurns([])}
          >
            <RotateCcw aria-hidden />
            {t.playground.clear}
          </Button>
        </Card>

        <Card className="space-y-3 p-4" data-testid="usage-card">
          <h2 className="text-sm font-semibold">{t.playground.usageTitle}</h2>
          {usage && usage.total_calls > 0 ? (
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{t.playground.usageCalls}</dt>
              <dd className="text-end font-medium" data-testid="usage-calls">
                {formatNumber(usage.total_calls, locale)}
              </dd>
              <dt className="text-muted-foreground">{t.playground.usageCost}</dt>
              <dd className="text-end font-medium">{formatUsd(usage.total_cost_usd, locale)}</dd>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">{t.playground.noUsage}</p>
          )}
        </Card>
      </aside>
    </div>
  );
}
