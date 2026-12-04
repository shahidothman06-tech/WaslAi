import Link from "next/link";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { Logo } from "./logo";

export function SiteHeader({ locale, t }: { locale: Locale; t: Dictionary }) {
  const links = [
    { href: "#features", label: t.landing.nav.features },
    { href: "#agents", label: t.landing.nav.agents },
    { href: "#pricing", label: t.landing.nav.pricing },
    { href: "#faq", label: t.landing.nav.faq },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={`/${locale}`} className="shrink-0">
          <Logo name={t.common.appName} />
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle className="hidden sm:inline-flex" />
          <LocaleSwitcher />
          <Button asChild size="sm" variant="ghost" className="hidden sm:inline-flex">
            <Link href={`/${locale}/login`}>{t.landing.nav.login}</Link>
          </Button>
          <Button asChild size="sm" variant="gradient">
            <Link href={`/${locale}/signup`}>{t.landing.nav.signup}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
