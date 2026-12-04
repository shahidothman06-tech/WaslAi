import type { Metadata } from "next";
import { Welcome } from "./welcome";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.nav.overview };
}

// Placeholder overview. Real stats, activity and quick-create arrive in Milestone 1.5.
export default function DashboardPage() {
  return <Welcome />;
}
