"use client";

import { LogOut } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppSidebar, MobileNav } from "@/components/layout/app-sidebar";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { SessionProvider, useSession } from "@/lib/auth/session";
import { useI18n } from "@/lib/i18n/provider";

function VerifyBanner() {
  const { t } = useI18n();
  const [sent, setSent] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent/20 bg-accent/10 px-4 py-2 text-sm sm:px-6">
      <span>{t.auth.banner.unverified}</span>
      {sent ? (
        <span className="text-success">{t.auth.banner.resent}</span>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void api("/auth/resend-verification", { method: "POST" }).then(() => setSent(true))
          }
        >
          {t.auth.banner.resend}
        </Button>
      )}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const loggingOut = useRef(false);

  useEffect(() => {
    if (session.status === "unauthenticated") {
      // After an explicit logout, don't send the user back here once they log in again.
      const next = loggingOut.current ? "" : `?next=${encodeURIComponent(pathname)}`;
      router.replace(`/${locale}/login${next}`);
    }
  }, [session.status, router, locale, pathname]);

  if (session.status !== "authenticated") {
    return (
      <div className="flex flex-1 items-center justify-center p-8" aria-busy="true">
        <span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const { user, workspaces } = session.me;
  return (
    <div className="flex min-h-full flex-1">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <MobileNav />
            <span className="truncate font-medium">{workspaces[0]?.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden sm:inline-flex" />
            <LocaleSwitcher />
            <span className="hidden text-sm text-muted-foreground lg:inline" data-testid="user-name">
              {user.full_name}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.auth.logout}
              title={t.auth.logout}
              onClick={() => {
                loggingOut.current = true;
                void session.logout();
              }}
            >
              <LogOut className="rtl:-scale-x-100" />
            </Button>
          </div>
        </header>
        {!user.email_verified && <VerifyBanner />}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <Shell>{children}</Shell>
    </SessionProvider>
  );
}
