import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { Builder } from "./builder";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.builder.title };
}

export default function BuilderPage() {
  return <Builder />;
}
