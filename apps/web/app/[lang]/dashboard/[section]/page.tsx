import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NAV_ICONS } from "@/components/layout/nav-items";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getDictionary, getLocale } from "@/lib/i18n/dictionaries";

// Sections that are planned but not built yet, with the roadmap phase that delivers them.
const SECTIONS = {
  explore: { nav: "explore", phase: 3 },
  agents: { nav: "myAgents", phase: 2 },
  builder: { nav: "builder", phase: 2 },
  automations: { nav: "automations", phase: 4 },
  knowledge: { nav: "knowledge", phase: 3 },
  integrations: { nav: "integrations", phase: 4 },
  analytics: { nav: "analytics", phase: 5 },
} as const;

type Section = keyof typeof SECTIONS;
const isSection = (s: string): s is Section => s in SECTIONS;

export async function generateStaticParams() {
  return Object.keys(SECTIONS).map((section) => ({ section }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/dashboard/[section]">): Promise<Metadata> {
  const { section } = await params;
  const t = await getDictionary();
  return isSection(section) ? { title: t.nav[SECTIONS[section].nav] } : {};
}

export default async function ComingSoonPage({ params }: PageProps<"/[lang]/dashboard/[section]">) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  const locale = await getLocale();
  const t = await getDictionary();
  const { nav, phase } = SECTIONS[section];
  const Icon = NAV_ICONS[nav];
  const Arrow = locale === "ar" ? ArrowRight : ArrowLeft;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">{t.nav[nav]}</h1>
      <Card className="flex flex-col items-center gap-4 border-dashed p-10 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="size-7" aria-hidden />
        </span>
        <Badge variant="accent">
          {t.comingSoon.phase.replace("{n}", new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US").format(phase))}
        </Badge>
        <p className="max-w-md text-muted-foreground">{t.comingSoon[nav]}</p>
        <Button asChild variant="outline">
          <Link href={`/${locale}/dashboard`}>
            <Arrow aria-hidden />
            {t.comingSoon.back}
          </Link>
        </Button>
      </Card>
    </div>
  );
}
