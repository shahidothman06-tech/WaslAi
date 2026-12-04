import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { SettingsForms } from "./settings-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.settings.title };
}

export default function SettingsPage() {
  return <SettingsForms />;
}
