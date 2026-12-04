import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { Playground } from "./playground";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.playground.title };
}

export default function PlaygroundPage() {
  return <Playground />;
}
