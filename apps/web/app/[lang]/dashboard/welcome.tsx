"use client";

import { Activity, BarChart3, Bot, CheckCircle2, Plus, Sparkles, Workflow } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { timeAgo } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

type Overview = {
  stats: { total_agents: number; active_workflows: number; tasks_completed: number };
  recent_activity: { id: number; action: string; actor_name: string | null; metadata?: { name?: unknown }; created_at: string }[];
  agent_performance: { agent_id: string; name: string; tasks_completed: number; success_rate: number }[];
};

function EmptyState({ icon: Icon, text }: { icon: typeof Activity; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
      <Icon className="size-6 opacity-60" aria-hidden />
      {text}
    </div>
  );
}

export function Welcome() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const workspaceId = me?.workspaces[0]?.id;
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (!workspaceId) return;
    setFailed(false);
    api<Overview>(`/workspaces/${workspaceId}/overview`)
      .then(setData)
      .catch(() => setFailed(true));
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    api<Overview>(`/workspaces/${workspaceId}/overview`)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (!me) return null;
  const builderHref = `/${locale}/dashboard/builder`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="welcome">
            {t.dashboard.welcome.replace("{name}", me.user.full_name)}
          </h1>
          <p className="mt-1 text-muted-foreground">{t.dashboard.intro}</p>
        </div>
        <Button asChild variant="gradient">
          <Link href={builderHref}>
            <Plus aria-hidden />
            {t.dashboard.quickCreate}
          </Link>
        </Button>
      </div>

      {failed && (
        <Card className="flex items-center justify-between gap-4 p-4 text-sm">
          <span>{t.dashboard.loadError}</span>
          <Button size="sm" variant="outline" onClick={load}>
            {t.dashboard.retry}
          </Button>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3" data-testid="stats">
        <StatCard label={t.dashboard.stats.totalAgents} value={data?.stats.total_agents ?? 0} icon={Bot} locale={locale} />
        <StatCard label={t.dashboard.stats.activeWorkflows} value={data?.stats.active_workflows ?? 0} icon={Workflow} locale={locale} />
        <StatCard label={t.dashboard.stats.tasksCompleted} value={data?.stats.tasks_completed ?? 0} icon={CheckCircle2} locale={locale} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>{t.dashboard.agentPerformance}</CardTitle>
          </CardHeader>
          <CardContent>
            {data && data.agent_performance.length > 0 ? (
              <ul className="space-y-3">
                {data.agent_performance.map((a) => (
                  <li key={a.agent_id} className="flex items-center gap-3 text-sm">
                    <span className="w-32 truncate">{a.name}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${a.success_rate * 100}%` }} />
                    </span>
                    <span className="tabular-nums text-muted-foreground">{a.tasks_completed}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={BarChart3} text={t.dashboard.noPerformance} />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t.dashboard.recentActivity}</CardTitle>
          </CardHeader>
          <CardContent>
            {data && data.recent_activity.length > 0 ? (
              <ol className="space-y-3" data-testid="activity">
                {data.recent_activity.map((a) => {
                  const key = a.action.replace(/\./g, "_") as keyof typeof t.dashboard.actions;
                  return (
                    <li key={a.id} className="flex items-start gap-3 text-sm">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {t.dashboard.actions[key] ?? a.action}
                          {typeof a.metadata?.name === "string" && (
                            <span className="text-muted-foreground"> · {a.metadata.name}</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {a.actor_name && `${a.actor_name} · `}
                          <time dateTime={a.created_at}>{timeAgo(a.created_at, locale)}</time>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState icon={Activity} text={t.dashboard.noActivity} />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="flex flex-col items-start gap-4 border-dashed p-6 sm:flex-row sm:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div className="flex-1">
          <p className="font-semibold">{t.dashboard.getStarted}</p>
          <p className="text-sm text-muted-foreground">{t.dashboard.getStartedBody}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/${locale}/dashboard/explore`}>{t.nav.explore}</Link>
        </Button>
      </Card>
    </div>
  );
}
