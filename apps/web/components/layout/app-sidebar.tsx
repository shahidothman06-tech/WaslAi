"use client";

import {
  BarChart3,
  Blocks,
  BookOpen,
  Bot,
  Compass,
  LayoutDashboard,
  Menu,
  Settings,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

type NavKey = keyof Dictionary["nav"];

export const NAV_ITEMS: { key: NavKey; href: string; icon: LucideIcon }[] = [
  { key: "overview", href: "/dashboard", icon: LayoutDashboard },
  { key: "explore", href: "/dashboard/explore", icon: Compass },
  { key: "myAgents", href: "/dashboard/agents", icon: Bot },
  { key: "builder", href: "/dashboard/builder", icon: Sparkles },
  { key: "automations", href: "/dashboard/automations", icon: Workflow },
  { key: "knowledge", href: "/dashboard/knowledge", icon: BookOpen },
  { key: "integrations", href: "/dashboard/integrations", icon: Blocks },
  { key: "analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { key: "settings", href: "/dashboard/settings", icon: Settings },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();

  return (
    <nav aria-label={t.common.appName}>
      <ul className="space-y-1">
        {NAV_ITEMS.map(({ key, href, icon: Icon }) => {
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
