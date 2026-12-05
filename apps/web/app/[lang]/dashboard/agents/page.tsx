import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AgentList } from "./agent-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.agents.title };
}

export default function AgentsPage() {
  return <AgentList />;
}
