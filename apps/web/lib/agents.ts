export type AgentStatus = "draft" | "published" | "archived";

export type AgentFields = {
  name: string;
  description: string;
  avatar: string;
  personality: string;
  objectives: string[];
  instructions: string;
  model: string;
  tools: string[];
};

export type Agent = {
  id: string;
  name: string;
  description: string | null;
  avatar: string | null;
  personality: string | null;
  objectives: string[];
  instructions: string;
  model: string;
  tools: string[];
  model_available: boolean;
  status: AgentStatus;
  version: number;
  created_at: string;
  updated_at: string;
};

export type AgentDraft = AgentFields & { written_by: string };

export const TOOL_KEYS = ["datetime", "calculator", "web_fetch", "draft_email", "create_document"] as const;

export const emptyAgent = (model = ""): AgentFields => ({
  name: "",
  description: "",
  avatar: "🤖",
  personality: "",
  objectives: [],
  instructions: "",
  model,
  tools: [],
});

/** API payload: empty optional strings become null, blank objectives are dropped. */
export function toPayload(f: AgentFields) {
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  return {
    name: f.name.trim(),
    description: opt(f.description),
    avatar: opt(f.avatar),
    personality: opt(f.personality),
    objectives: f.objectives.map((o) => o.trim()).filter(Boolean),
    instructions: f.instructions.trim(),
    model: f.model || null,
    tools: f.tools,
  };
}

export function fromAgent(a: Agent): AgentFields {
  return {
    name: a.name,
    description: a.description ?? "",
    avatar: a.avatar ?? "",
    personality: a.personality ?? "",
    objectives: a.objectives,
    instructions: a.instructions,
    model: a.model,
    tools: a.tools,
  };
}
