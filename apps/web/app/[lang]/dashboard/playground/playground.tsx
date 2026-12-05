"use client";

import { Info, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { errorMessage, Notice } from "@/components/auth/form-error";
import { ChatPanel, fieldClass, formatUsd } from "@/components/chat/chat-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { modelLabel, useModels } from "@/lib/models";
import { cn } from "@/lib/utils";

type Usage = { total_cost_usd: string; total_calls: number };

export function Playground() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const workspaceId = me?.workspaces[0]?.id;
  const { models, error: modelsError } = useModels();
  const [picked, setPicked] = useState<string>("");
  const [system, setSystem] = useState("");
  const [chatKey, setChatKey] = useState(0);
  const [usage, setUsage] = useState<Usage | null>(null);

  const model = picked || models?.default || "";

  const loadUsage = useCallback(() => {
    if (!workspaceId) return;
    api<Usage>(`/workspaces/${workspaceId}/usage`)
      .then(setUsage)
      .catch(() => undefined);
  }, [workspaceId]);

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

  const selected = models?.models.find((m) => m.id === model);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="flex min-h-[70vh] flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t.playground.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.playground.subtitle}</p>
        </div>
        {selected?.is_test && <TestModelBanner />}
        {modelsError ? <Notice kind="error">{errorMessage(t, modelsError)}</Notice> : null}
        <ChatPanel
          key={chatKey}
          className="flex-1"
          path={workspaceId && models?.models.length ? `/workspaces/${workspaceId}/playground` : null}
          body={{ model: model || undefined, system: system.trim() || undefined }}
          onTurnDone={loadUsage}
        />
      </div>

      <aside className="space-y-4">
        <Card className="space-y-4 p-4">
          <div className="space-y-2">
            <Label htmlFor="pg-model">{t.playground.model}</Label>
            <select
              id="pg-model"
              value={model}
              onChange={(e) => setPicked(e.target.value)}
              disabled={!models}
              className={cn(fieldClass, "h-10 py-0")}
            >
              {models?.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {modelLabel(t, m)}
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
          <Button type="button" variant="outline" className="w-full" onClick={() => setChatKey((k) => k + 1)}>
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

export function TestModelBanner() {
  const { t } = useI18n();
  return (
    <div
      data-testid="test-model-banner"
      className="flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5 text-sm"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
      <span>{t.playground.testBanner}</span>
    </div>
  );
}
