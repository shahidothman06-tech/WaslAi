import { cn } from "@/lib/utils";

export function Logo({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-electric to-violet text-sm font-bold text-white shadow-sm"
        aria-hidden
      >
        و
      </span>
      <span className="text-lg font-semibold tracking-tight">{name}</span>
    </span>
  );
}
