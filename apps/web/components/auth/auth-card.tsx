import { Suspense, type ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** Card wrapper for auth pages. Forms read the URL, so they render inside Suspense. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <Card className="w-full max-w-md p-6 shadow-lg sm:p-8">
      <div className="mb-6 space-y-1.5 text-center">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <Suspense>{children}</Suspense>
    </Card>
  );
}
