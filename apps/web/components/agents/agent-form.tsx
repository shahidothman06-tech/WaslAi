"use client";

import { Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { fieldClass } from "@/components/chat/chat-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { TOOL_KEYS, type AgentFields } from "@/lib/agents";
import { useI18n } from "@/lib/i18n/provider";
import { modelLabel, type Models } from "@/lib/models";
import { cn } from "@/lib/utils";

const TOOL_RISK: Record<(typeof TOOL_KEYS)[number], "read" | "draft" | "external"> = {
  datetime: "read",
  calculator: "read",
  web_fetch: "read",
  draft_email: "draft",
  create_document: "draft",
};

function Section({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
      </div>
      {children}
    </Card>
  );
}

/** The agent's editable fields. Controlled: the parent owns `value`. */
export function AgentForm({
  value,
  onChange,
  models,
  disabled,
}: {
  value: AgentFields;
  onChange: (next: AgentFields) => void;
  models: Models | null;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const f = t.builder.fields;
  const set = <K extends keyof AgentFields>(key: K, v: AgentFields[K]) => onChange({ ...value, [key]: v });
  const modelKnown = !value.model || models?.models.some((m) => m.id === value.model);

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <Section title={f.identity} body={f.identityBody}>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <div className="space-y-2">
            <Label htmlFor="agent-name">{f.name}</Label>
            <Input
              id="agent-name"
              dir="auto"
              required
              maxLength={80}
              value={value.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="agent-avatar">{f.avatar}</Label>
            <Input
              id="agent-avatar"
              maxLength={16}
              className="text-center text-lg"
              value={value.avatar}
              onChange={(e) => set("avatar", e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="agent-description">{f.description}</Label>
          <Input
            id="agent-description"
            dir="auto"
            maxLength={500}
            value={value.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </div>
      </Section>

      <Section title={f.behaviour} body={f.behaviourBody}>
        <div className="space-y-2">
          <Label htmlFor="agent-personality">{f.personality}</Label>
          <Input
            id="agent-personality"
            dir="auto"
            maxLength={500}
            placeholder={f.personalityPlaceholder}
            value={value.personality}
            onChange={(e) => set("personality", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium leading-none" id="objectives-label">
            {f.objectives}
          </p>
          <ul className="space-y-2" aria-labelledby="objectives-label">
            {value.objectives.map((o, i) => (
              <li key={i} className="flex gap-2">
                <Input
                  dir="auto"
                  maxLength={200}
                  aria-label={`${f.objectives} ${i + 1}`}
                  placeholder={f.objectivePlaceholder}
                  value={o}
                  onChange={(e) =>
                    set(
                      "objectives",
                      value.objectives.map((x, j) => (j === i ? e.target.value : x)),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={f.removeObjective}
                  onClick={() => set("objectives", value.objectives.filter((_, j) => j !== i))}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          {value.objectives.length < 8 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set("objectives", [...value.objectives, ""])}
            >
              <Plus aria-hidden />
              {f.addObjective}
            </Button>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="agent-instructions">{f.instructions}</Label>
          <textarea
            id="agent-instructions"
            dir="auto"
            required
            minLength={10}
            maxLength={8000}
            rows={7}
            aria-describedby="instructions-hint"
            value={value.instructions}
            onChange={(e) => set("instructions", e.target.value)}
            className={cn(fieldClass, "resize-y leading-relaxed")}
          />
          <p id="instructions-hint" className="text-xs text-muted-foreground">
            {f.instructionsHint}
          </p>
        </div>
      </Section>

      <Section title={f.brain} body={f.brainBody}>
        <div className="space-y-2">
          <Label htmlFor="agent-model">{f.model}</Label>
          <select
            id="agent-model"
            value={value.model}
            onChange={(e) => set("model", e.target.value)}
            className={cn(fieldClass, "h-10 py-0")}
          >
            {!modelKnown && <option value={value.model}>{value.model}</option>}
            {models?.models.map((m) => (
              <option key={m.id} value={m.id}>
                {modelLabel(t, m)}
              </option>
            ))}
          </select>
          {!modelKnown && <p className="text-xs text-destructive">{f.modelUnavailable}</p>}
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium leading-none">{f.tools}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {TOOL_KEYS.map((key) => {
              const checked = value.tools.includes(key);
              return (
                <label
                  key={key}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
                    checked && "border-primary bg-primary/5",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--color-primary)]"
                      checked={checked}
                      onChange={(e) =>
                        set("tools", e.target.checked ? [...value.tools, key] : value.tools.filter((x) => x !== key))
                      }
                    />
                    {t.builder.tools[key]}
                  </span>
                  <Badge variant="outline">{t.builder.risk[TOOL_RISK[key]]}</Badge>
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{f.toolsHint}</p>
        </div>
      </Section>
    </fieldset>
  );
}
