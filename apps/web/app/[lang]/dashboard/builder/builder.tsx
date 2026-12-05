"use client";

import { ArrowLeft, ArrowRight, Loader2, PenLine, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AgentForm } from "@/components/agents/agent-form";
import { errorMessage, Notice } from "@/components/auth/form-error";
import { fieldClass } from "@/components/chat/chat-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { emptyAgent, toPayload, type Agent, type AgentDraft, type AgentFields } from "@/lib/agents";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { useI18n } from "@/lib/i18n/provider";
import { useModels } from "@/lib/models";
import { cn } from "@/lib/utils";

export function Builder() {
  const { t, locale } = useI18n();
  const { me } = useSession();
  const router = useRouter();
  const workspaceId = me?.workspaces[0]?.id;
  const { models } = useModels();
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<AgentFields | null>(null);
  const [writtenBy, setWrittenBy] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Back = locale === "ar" ? ArrowRight : ArrowLeft;

  async function draft(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    setPending(true);
    setError(null);
    try {
      const d = await api<AgentDraft>(`/workspaces/${workspaceId}/agents/draft`, {
        method: "POST",
        json: { description },
      });
      const { written_by, ...rest } = d;
      setFields(rest);
      setWrittenBy(written_by);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setPending(false);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !fields) return;
    setPending(true);
    setError(null);
    try {
      const agent = await api<Agent>(`/workspaces/${workspaceId}/agents`, {
        method: "POST",
        json: toPayload(fields),
      });
      // Next keeps this page mounted (hidden) after navigating, so clear it for the next agent.
      setFields(null);
      setDescription("");
      setWrittenBy(null);
      setPending(false);
      router.push(`/${locale}/dashboard/agents/${agent.id}`);
    } catch (err) {
      setError(errorMessage(t, err));
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.builder.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.builder.subtitle}</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}

      {!fields ? (
        <Card className="p-5">
          <form onSubmit={draft} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="agent-describe">{t.builder.describeLabel}</Label>
              <textarea
                id="agent-describe"
                dir="auto"
                rows={5}
                minLength={15}
                maxLength={2000}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.builder.describePlaceholder}
                aria-describedby="describe-hint"
                className={cn(fieldClass, "resize-y leading-relaxed")}
              />
              <p id="describe-hint" className="text-xs text-muted-foreground">
                {t.builder.describeHint}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="gradient" disabled={pending || description.trim().length < 15}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                {pending ? t.builder.drafting : t.builder.draft}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setFields(emptyAgent(models?.default ?? ""));
                  setWrittenBy(null);
                }}
              >
                <PenLine aria-hidden />
                {t.builder.scratch}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <form onSubmit={create} className="space-y-4">
          {writtenBy && (
            <Notice kind="success">
              {writtenBy === "template" ? t.builder.draftedByTemplate : t.builder.draftedBy}
            </Notice>
          )}
          <AgentForm value={fields} onChange={setFields} models={models} disabled={pending} />
          <div className="flex flex-wrap justify-between gap-2">
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setFields(null)}>
              <Back aria-hidden />
              {t.builder.back}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {pending ? t.builder.creating : t.builder.create}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
