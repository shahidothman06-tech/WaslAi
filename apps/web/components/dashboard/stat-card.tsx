import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: number;
  icon: LucideIcon;
  locale: string;
  /** Percentage change vs. the previous period, e.g. 12.5 or -3. */
  change?: number;
  changeLabel?: string;
};

export function StatCard({ label, value, icon: Icon, locale, change, changeLabel }: StatCardProps) {
  const number = new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US");
  const percent = new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  return (
    <Card className="flex items-start justify-between gap-4 p-5">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-3xl font-semibold tabular-nums">{number.format(value)}</p>
        {change !== undefined && (
          <p className="text-xs text-muted-foreground">
            <span className={cn("font-medium", change >= 0 ? "text-success" : "text-destructive")}>
              {percent.format(change / 100)}
            </span>{" "}
            {changeLabel}
          </p>
        )}
      </div>
      <span className="rounded-lg bg-primary/10 p-2.5 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
    </Card>
  );
}
