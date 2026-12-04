import type { Metadata } from "next";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata: Metadata = { robots: { index: false } };

export default function DashboardLayout({ children }: LayoutProps<"/[lang]/dashboard">) {
  return <DashboardShell>{children}</DashboardShell>;
}
