"use client";

import { Archive, ArrowLeft, ArrowRight, Loader2, RotateCcw, Rocket, Undo2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AgentForm } from "@/components/agents/agent-form";
import { errorMessage, Notice } from "@/components/auth/form-error";
import { ChatPanel } from "@/components/chat/chat-panel";
import { Button } from "@/components/ui/button";
import { fromAgent, toPayload, type Agent, type AgentFields, type AgentStatus } from "@/lib/agents";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { useModels } from "@/lib/models";
import { TestModelBanner } from "../../playground/playground";
import { StatusBadge } from "../status-badge";

export function AgentEditor() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const { id } = useParams<{ id: string }>();
  const workspaceId = me?.workspaces[0]?.id;
  const { models } = useModels();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [fields, setFields] = useState<AgentFields | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [chatKey, setChatKey] = useState(0);
  const Back = locale === "ar" ? ArrowRight : ArrowLeft;

  const base = workspaceId ? `/workspaces/${workspaceId}/agents/${id}` : null;

  useEffect(() => {
    if (!base) return;
    let cancelled = false;
    api<Agent>(base)
      .then((a) => {
        if (cancelled) return;
        setAgent(a);
        setFields(fromAgent(a));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 422)) setNotFound(true);
        else setStatus({ kind: "error", text: errorMessage(t, err) });
      });
    return () => {
      cancelled = true;
    };
  }, [base, t]);

  const dirty = !!agent && !!fields && JSON.stringify(toPayload(fields)) !== JSON.stringify(toPayload(fromAgent(agent)));

  async function patch(json: Record<string, unknown>, successText: string) {
    if (!base) return;
    setPending(true);
    setStatus(null);
    try {
      const updated = await api<Agent>(base, { method: "PATCH", json });
      setAgent(updated);
      setFields(fromAgent(updated));
      setStatus({ kind: "success", text: successText });
      return true;
    } catch (err) {
      setStatus({ kind: "error", text: errorMessage(t, err) });
      return false;
    } finally {
      setPending(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!fields) return;
    if (await patch(toPayload(fields), t.editor.saved)) setChatKey((k) => k + 1);
  }

  const setAgentStatus = (s: AgentStatus) => patch({ status: s }, t.agents.status[s]);

  const backLink = (
    <Link
      href={`/${locale}/dashboard/agents`}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <Back className="size-4" aria-hidden />
      {t.agents.title}
    </Link>
  );

  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {backLink}
        <Notice kind="error">{t.agents.notFound}</Notice>
      </div>
    );
  }
  if (!agent || !fields) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {backLink}
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
      </div>
    );
  }

  const usesTestModel = models?.models.find((m) => m.id === agent.model)?.is_test;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-3">
        {backLink}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl" aria-hidden>
              {agent.avatar || "🤖"}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold" dir="auto">
                {agent.name}
              </h1>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <StatusBadge status={agent.status} />
                <span>{t.editor.version.replace("{n}", formatNumber(agent.version, locale))}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {agent.status === "draft" && (
              <Button variant="gradient" disabled={pending || dirty} onClick={() => setAgentStatus("published")}>
                <Rocket aria-hidden />
                {t.editor.publish}
              </Button>
            )}
            {agent.status === "published" && (
              <Button variant="outline" disabled={pending} onClick={() => setAgentStatus("draft")}>
                <Undo2 aria-hidden />
                {t.editor.unpublish}
              </Button>
            )}
            {agent.status === "archived" ? (
              <Button variant="outline" disabled={pending} onClick={() => setAgentStatus("draft")}>
                <RotateCcw aria-hidden />
                {t.editor.restore}
              </Button>
            ) : (
              <Button variant="ghost" disabled={pending} onClick={() => setAgentStatus("archived")}>
                <Archive aria-hidden />
                {t.editor.archive}
              </Button>
            )}
          </div>
        </div>
      </div>

      {status && <Notice kind={status.kind}>{status.text}</Notice>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <form onSubmit={save} className="space-y-4">
          <AgentForm value={fields} onChange={setFields} models={models} disabled={pending} />
          <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/90 py-3 backdrop-blur">
            {dirty && <span className="text-sm text-muted-foreground">{t.editor.unsaved}</span>}
            <Button type="submit" disabled={pending || !dirty}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {pending ? t.editor.saving : t.editor.save}
            </Button>
          </div>
        </form>

        <section className="flex flex-col gap-3 lg:sticky lg:top-4 lg:h-[calc(100vh-8rem)]" aria-labelledby="test-title">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="test-title" className="font-semibold">
                {t.editor.testTitle}
              </h2>
              <p className="text-sm text-muted-foreground">{dirty ? t.editor.testUnsaved : t.editor.testBody}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setChatKey((k) => k + 1)}>
              <RotateCcw aria-hidden />
              {t.editor.newChat}
            </Button>
          </div>
          {usesTestModel && <TestModelBanner />}
          <ChatPanel
            key={chatKey}
            className="min-h-[24rem] flex-1"
            path={base ? `${base}/chat` : null}
            assistantName={agent.name}
            emptyText={t.editor.testEmpty}
          />
        </section>
      </div>
    </div>
  );
}
