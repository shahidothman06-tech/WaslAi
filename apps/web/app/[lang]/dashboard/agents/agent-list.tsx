"use client";

import { Bot, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Agent } from "@/lib/agents";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { timeAgo } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { StatusBadge } from "./status-badge";

export function AgentList() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const workspaceId = me?.workspaces[0]?.id;
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [archived, setArchived] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    api<Agent[]>(`/workspaces/${workspaceId}/agents?include_archived=${archived}`)
      .then((a) => {
        if (cancelled) return;
        setAgents(a);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [workspaceId, archived]);

  const newHref = `/${locale}/dashboard/builder`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t.agents.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.agents.subtitle}</p>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="size-4"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />
            {t.agents.showArchived}
          </label>
          <Button asChild variant="gradient">
            <Link href={newHref}>
              <Plus aria-hidden />
              {t.agents.new}
            </Link>
          </Button>
        </div>
      </div>

      {failed && <Notice kind="error">{t.agents.loadError}</Notice>}

      {agents && agents.length === 0 && (
        <Card className="flex flex-col items-center gap-4 border-dashed p-10 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Bot className="size-7" aria-hidden />
          </span>
          <h2 className="font-semibold">{t.agents.emptyTitle}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{t.agents.emptyBody}</p>
          <Button asChild>
            <Link href={newHref}>{t.agents.new}</Link>
          </Button>
        </Card>
      )}

      {agents && agents.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="agent-list">
          {agents.map((a) => (
            <li key={a.id}>
              <Link
                href={`/${locale}/dashboard/agents/${a.id}`}
                className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="flex h-full flex-col gap-3 p-5 transition-colors hover:border-primary/50">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid size-11 place-items-center rounded-xl bg-muted text-2xl" aria-hidden>
                      {a.avatar || "🤖"}
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold" dir="auto">
                      {a.name}
                    </h2>
                    {a.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground" dir="auto">
                        {a.description}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.agents.updated.replace("{when}", timeAgo(a.updated_at, locale))}
                  </p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
