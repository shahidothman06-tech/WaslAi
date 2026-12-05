"use client";

import { Badge } from "@/components/ui/badge";
import type { AgentStatus } from "@/lib/agents";
import { useI18n } from "@/lib/i18n/provider";

export function StatusBadge({ status }: { status: AgentStatus }) {
  const { t } = useI18n();
  const variant = status === "published" ? "success" : status === "draft" ? "accent" : "outline";
  return (
    <Badge variant={variant} data-testid="agent-status">
      {t.agents.status[status]}
    </Badge>
  );
}
