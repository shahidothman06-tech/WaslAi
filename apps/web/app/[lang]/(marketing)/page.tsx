import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Blocks,
  Bot,
  Briefcase,
  Check,
  Headset,
  Languages,
  LayoutDashboard,
  Lock,
  Megaphone,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ApiStatus } from "@/components/api-status";
import { ProductPreview } from "@/components/marketing/product-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getDictionary, getLocale } from "@/lib/i18n/dictionaries";
import { cn } from "@/lib/utils";

function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {subtitle && <p className="mt-3 text-lg text-muted-foreground text-balance">{subtitle}</p>}
    </div>
  );
}

function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("grid size-11 place-items-center rounded-xl bg-primary/10 text-primary", className)}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

function Section({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("scroll-mt-20 px-4 py-20 sm:px-6", className)}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

export default async function LandingPage() {
  const locale = await getLocale();
  const t = await getDictionary();
  const l = t.landing;
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  const features = [
    { icon: Sparkles, ...l.features.builder },
    { icon: Bot, ...l.features.marketplace },
    { icon: Workflow, ...l.features.automation },
    { icon: LayoutDashboard, ...l.features.workspace },
  ];
  const steps = [l.how.step1, l.how.step2, l.how.step3];
  const agents = [
    { icon: Megaphone, ...l.agents.marketing },
    { icon: BarChart3, ...l.agents.sales },
    { icon: Headset, ...l.agents.support },
    { icon: Search, ...l.agents.research },
    { icon: Briefcase, ...l.agents.assistant },
  ];
  const trust = [
    { icon: ShieldCheck, ...l.trust.approvals },
    { icon: Languages, ...l.trust.arabic },
    { icon: Lock, ...l.trust.security },
  ];
  const plans = [
    { key: "free", ...l.pricing.free, highlight: false },
    { key: "pro", ...l.pricing.pro, highlight: true },
    { key: "business", ...l.pricing.business, highlight: false },
    { key: "enterprise", ...l.pricing.enterprise, highlight: false },
  ];
  const faqs = [l.faq.q1, l.faq.q2, l.faq.q3, l.faq.q4, l.faq.q5];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden px-4 pb-20 pt-16 sm:px-6 lg:pt-24">
        <div
          className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[36rem] max-w-5xl rounded-full bg-gradient-to-br from-electric/25 via-violet/15 to-transparent blur-3xl"
          aria-hidden
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
          <div className="space-y-6 text-center lg:text-start">
            <Badge variant="accent" className="px-3 py-1 text-sm">
              {l.hero.badge}
            </Badge>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-balance sm:text-5xl lg:text-6xl">
              {l.hero.title}
            </h1>
            <p className="text-lg text-muted-foreground text-balance lg:max-w-xl">{l.hero.subtitle}</p>
            <div className="flex flex-wrap justify-center gap-3 lg:justify-start">
              <Button asChild variant="gradient" size="lg">
                <Link href={`/${locale}/signup`}>
                  {l.hero.primaryCta}
                  <Arrow aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#agents">{l.hero.secondaryCta}</a>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">{l.hero.note}</p>
          </div>
          <ProductPreview t={t} />
        </div>
      </section>

      {/* Features */}
      <Section id="features" className="bg-muted/40">
        <SectionHeading title={l.features.title} subtitle={l.features.subtitle} />
        <div className="grid gap-6 sm:grid-cols-2">
          {features.map((f) => (
            <Card key={f.title} className="space-y-4 p-6">
              <IconTile icon={f.icon} />
              <h3 className="text-lg font-semibold">{f.title}</h3>
              <p className="text-muted-foreground">{f.body}</p>
            </Card>
          ))}
        </div>
      </Section>

      {/* How it works */}
      <Section>
        <SectionHeading title={l.how.title} />
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step.title} className="relative rounded-xl border p-6">
              <span className="mb-4 grid size-10 place-items-center rounded-full bg-gradient-to-br from-electric to-violet font-bold text-white">
                {new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US").format(i + 1)}
              </span>
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Agents */}
      <Section id="agents" className="bg-muted/40">
        <SectionHeading title={l.agents.title} subtitle={l.agents.subtitle} />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((a) => (
            <Card key={a.title} className="flex gap-4 p-6 transition-shadow hover:shadow-md">
              <IconTile icon={a.icon} className="shrink-0" />
              <div>
                <h3 className="font-semibold">{a.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
              </div>
            </Card>
          ))}
          <Card className="flex items-center gap-4 border-dashed bg-transparent p-6 shadow-none">
            <IconTile icon={Blocks} className="shrink-0 bg-accent/10 text-accent" />
            <p className="text-sm text-muted-foreground">{l.features.marketplace.body}</p>
          </Card>
        </div>
      </Section>

      {/* Trust */}
      <Section>
        <SectionHeading title={l.trust.title} />
        <div className="grid gap-8 md:grid-cols-3">
          {trust.map((item) => (
            <div key={item.title} className="space-y-3 text-center">
              <IconTile icon={item.icon} className="mx-auto" />
              <h3 className="text-lg font-semibold">{item.title}</h3>
              <p className="text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Pricing */}
      <Section id="pricing" className="bg-muted/40">
        <SectionHeading title={l.pricing.title} subtitle={l.pricing.subtitle} />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <Card
              key={plan.key}
              className={cn(
                "relative flex flex-col gap-5 p-6",
                plan.highlight && "border-primary shadow-lg shadow-primary/10 ring-1 ring-primary",
              )}
            >
              {plan.highlight && (
                <Badge className="absolute -top-3 start-6 bg-primary text-primary-foreground">
                  {l.pricing.popular}
                </Badge>
              )}
              <div>
                <h3 className="font-semibold">{plan.name}</h3>
                <p className="text-sm text-muted-foreground">{plan.desc}</p>
              </div>
              <p className="text-2xl font-bold">{plan.price}</p>
              <ul className="flex-1 space-y-2 text-sm">
                {[plan.f1, plan.f2, plan.f3].map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              {plan.key === "free" ? (
                <Button asChild variant="gradient" className="w-full">
                  <Link href={`/${locale}/signup`}>{plan.cta}</Link>
                </Button>
              ) : (
                <Button variant={plan.highlight ? "primary" : "outline"} className="w-full" disabled>
                  {plan.cta}
                </Button>
              )}
            </Card>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq">
        <SectionHeading title={l.faq.title} />
        <div className="mx-auto max-w-3xl divide-y rounded-xl border">
          {faqs.map((item) => (
            <details key={item.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {item.q}
                <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="mt-3 text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* Final CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl bg-navy px-6 py-14 text-center text-white">
          <h2 className="text-3xl font-bold text-balance">{l.cta.title}</h2>
          <p className="mt-3 text-white/75">{l.cta.subtitle}</p>
          <Button asChild variant="gradient" size="lg" className="mt-8">
            <Link href={`/${locale}/signup`}>
              {l.cta.button}
              <Arrow aria-hidden />
            </Link>
          </Button>
          <div className="mt-6 [&_p]:text-white/60">
            <ApiStatus />
          </div>
        </div>
      </section>
    </>
  );
}
