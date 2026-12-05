import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AgentEditor } from "./agent-editor";

// The agent id is only known at request time, so this page renders on demand.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.agents.title };
}

export default function AgentPage() {
  return <AgentEditor />;
}
