"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NAV_ICONS, NAV_ITEMS } from "./nav-items";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();

  return (
    <nav aria-label={t.common.appName}>
      <ul className="space-y-1">
        {NAV_ITEMS.map(({ key, href }) => {
          const Icon = NAV_ICONS[key];
          const fullHref = `/${locale}${href}`;
          const active =
            href === "/dashboard" ? pathname === fullHref : pathname.startsWith(fullHref);
          return (
            <li key={key}>
              <Link
                href={fullHref}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-active hover:text-white",
                  active && "bg-sidebar-active font-medium text-white",
                )}
              >
                <Icon className={cn("size-4", active && "text-electric")} aria-hidden />
                {t.nav[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Brand() {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2 px-3 py-4">
      <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-electric to-violet text-sm font-bold text-white">
        و
      </span>
      <span className="text-lg font-semibold text-white">{t.common.appName}</span>
    </div>
  );
}

/** Desktop: fixed sidebar. Mobile: menu button that opens the same nav in a sheet. */
export function AppSidebar({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        "hidden w-64 shrink-0 flex-col gap-2 bg-sidebar p-3 text-sidebar-foreground md:flex",
        className,
      )}
    >
      <Brand />
      <NavList />
    </aside>
  );
}

export function MobileNav() {
  const { t } = useI18n();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label={t.common.openMenu}>
          <Menu />
        </Button>
      </DialogTrigger>
      <DialogContent
        closeLabel={t.common.closeMenu}
        className="start-0 top-0 h-full max-w-xs content-start translate-x-0 translate-y-0 rounded-none border-0 bg-sidebar p-3 text-sidebar-foreground ltr:translate-x-0 rtl:translate-x-0"
      >
        <DialogTitle className="sr-only">{t.common.appName}</DialogTitle>
        <Brand />
        <NavList />
      </DialogContent>
    </Dialog>
  );
}
