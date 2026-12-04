import { Bot, CheckCircle2, Workflow } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StatCard } from "@/components/dashboard/stat-card";
import { AppSidebar, MobileNav } from "@/components/layout/app-sidebar";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { getDictionary, getLocale } from "@/lib/i18n/dictionaries";
import { DialogDemo } from "./dialog-demo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.ui.title };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

/** Living reference for the design system, in both languages and themes. */
export default async function DesignSystemPage() {
  const locale = await getLocale();
  const t = await getDictionary();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <MobileNav />
          <div>
            <h1 className="text-2xl font-bold">{t.ui.title}</h1>
            <p className="text-muted-foreground">{t.ui.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </header>

      <Section title={t.ui.buttons}>
        <div className="flex flex-wrap gap-3">
          <Button variant="gradient">{t.ui.openDialog}</Button>
          <Button>{t.ui.primary}</Button>
          <Button variant="secondary">{t.ui.secondary}</Button>
          <Button variant="outline">{t.ui.outline}</Button>
          <Button variant="ghost">{t.ui.ghost}</Button>
          <Button variant="destructive">{t.ui.destructive}</Button>
          <Button disabled>{t.common.save}</Button>
        </div>
      </Section>

      <Section title={t.ui.inputs}>
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="agent-name">{t.ui.agentName}</Label>
            <Input id="agent-name" placeholder={t.ui.agentNamePlaceholder} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{t.ui.email}</Label>
            <Input id="email" type="email" dir="ltr" placeholder="name@company.sa" />
          </div>
        </div>
      </Section>

      <Section title={t.ui.badges}>
        <div className="flex flex-wrap gap-2">
          <Badge variant="success">{t.ui.active}</Badge>
          <Badge>{t.ui.draft}</Badge>
          <Badge variant="accent">{t.ui.new}</Badge>
          <Badge variant="outline">{t.common.comingSoon}</Badge>
        </div>
      </Section>

      <Section title={t.ui.stats}>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={t.ui.totalAgents} value={12} icon={Bot} locale={locale} change={20} changeLabel={t.ui.vsLastMonth} />
          <StatCard label={t.ui.activeWorkflows} value={4} icon={Workflow} locale={locale} change={-5} changeLabel={t.ui.vsLastMonth} />
          <StatCard label={t.ui.tasksCompleted} value={1284} icon={CheckCircle2} locale={locale} change={12.5} changeLabel={t.ui.vsLastMonth} />
        </div>
      </Section>

      <Section title={t.ui.cards}>
        <Card className="max-w-sm">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>{t.ui.agentCardTitle}</CardTitle>
              <Badge variant="success">{t.ui.active}</Badge>
            </div>
            <CardDescription>{t.ui.agentCardBody}</CardDescription>
          </CardHeader>
          <CardContent />
          <CardFooter>
            <Button size="sm">{t.common.continue}</Button>
            <Button size="sm" variant="ghost">{t.nav.settings}</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title={t.ui.dialog}>
        <DialogDemo />
      </Section>

      <Section title={t.ui.sidebar}>
        <div className="flex h-[30rem] overflow-hidden rounded-xl border">
          <AppSidebar className="flex" />
          <div className="flex-1 bg-muted/50 p-6 text-muted-foreground">{t.nav.overview}</div>
        </div>
      </Section>
    </div>
  );
}
