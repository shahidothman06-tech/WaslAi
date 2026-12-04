import {
  BarChart3,
  Blocks,
  BookOpen,
  Bot,
  Compass,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";

export type NavKey = keyof Dictionary["nav"];

export const NAV_ICONS: Record<NavKey, LucideIcon> = {
  overview: LayoutDashboard,
  explore: Compass,
  myAgents: Bot,
  builder: Sparkles,
  playground: MessageSquareText,
  automations: Workflow,
  knowledge: BookOpen,
  integrations: Blocks,
  analytics: BarChart3,
  settings: Settings,
};

export const NAV_ITEMS: { key: NavKey; href: string }[] = [
  { key: "overview", href: "/dashboard" },
  { key: "explore", href: "/dashboard/explore" },
  { key: "myAgents", href: "/dashboard/agents" },
  { key: "builder", href: "/dashboard/builder" },
  { key: "playground", href: "/dashboard/playground" },
  { key: "automations", href: "/dashboard/automations" },
  { key: "knowledge", href: "/dashboard/knowledge" },
  { key: "integrations", href: "/dashboard/integrations" },
  { key: "analytics", href: "/dashboard/analytics" },
  { key: "settings", href: "/dashboard/settings" },
];
