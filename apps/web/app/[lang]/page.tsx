import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { ApiStatus } from "@/components/api-status";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { getDictionary, getLocale } from "@/lib/i18n/dictionaries";

// Placeholder home. The full landing page arrives in Milestone 1.3.
export default async function Home() {
  const locale = await getLocale();
  const t = await getDictionary();
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-lg font-semibold">{t.common.appName}</span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-16 text-center">
        <p className="bg-gradient-to-r from-electric to-violet bg-clip-text text-sm font-semibold text-transparent">
          {t.common.tagline}
        </p>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          {t.home.title}
        </h1>
        <p className="max-w-xl text-lg text-muted-foreground text-balance">{t.home.subtitle}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="gradient" size="lg">
            {t.home.primaryCta}
            <Arrow aria-hidden />
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href={`/${locale}/ui`}>{t.home.secondaryCta}</Link>
          </Button>
        </div>
        <ApiStatus />
      </main>
    </div>
  );
}
