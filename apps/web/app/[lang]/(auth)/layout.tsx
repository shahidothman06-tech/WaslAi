import Link from "next/link";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/marketing/logo";
import { getDictionary, getLocale } from "@/lib/i18n/dictionaries";

export default async function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  const t = await getDictionary();
  return (
    <div className="relative flex flex-1 flex-col">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-80 max-w-3xl rounded-full bg-gradient-to-br from-electric/20 via-violet/10 to-transparent blur-3xl"
        aria-hidden
      />
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href={`/${locale}`}>
          <Logo name={t.common.appName} />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-8 sm:items-center sm:pt-0">
        {children}
      </main>
    </div>
  );
}
