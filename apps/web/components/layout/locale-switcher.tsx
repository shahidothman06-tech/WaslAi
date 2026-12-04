"use client";

import { Languages } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { LOCALE_COOKIE, switchLocalePath, type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const target: Locale = locale === "ar" ? "en" : "ar";

  return (
    <Link
      href={switchLocalePath(pathname, target)}
      hrefLang={target}
      lang={target}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
      }}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), className)}
      aria-label={`${t.locale.label}: ${t.locale.switchTo}`}
    >
      <Languages aria-hidden />
      {t.locale.switchTo}
    </Link>
  );
}
