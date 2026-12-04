import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Logo } from "./logo";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = 2026;
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <Logo name={t.common.appName} />
          <p className="max-w-xs text-sm text-muted-foreground">{t.common.tagline}</p>
          <p className="text-sm text-muted-foreground">{t.landing.footer.madeIn}</p>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-semibold">{t.landing.footer.product}</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><a href="#features" className="hover:text-foreground">{t.landing.nav.features}</a></li>
            <li><a href="#agents" className="hover:text-foreground">{t.landing.nav.agents}</a></li>
            <li><a href="#pricing" className="hover:text-foreground">{t.landing.nav.pricing}</a></li>
          </ul>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-semibold">{t.landing.footer.company}</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><a href="#faq" className="hover:text-foreground">{t.landing.nav.faq}</a></li>
            <li><span>{t.landing.footer.privacy}</span></li>
            <li><span>{t.landing.footer.terms}</span></li>
          </ul>
        </div>
      </div>
      <p className="border-t py-6 text-center text-xs text-muted-foreground">
        © {year} {t.common.appName}. {t.landing.footer.rights}
      </p>
    </footer>
  );
}
