import { Headset, ShieldCheck } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";

/** Illustration of an agent conversation with an approval request (not interactive). */
export function ProductPreview({ t }: { t: Dictionary }) {
  const p = t.landing.preview;
  return (
    <div
      className="relative mx-auto w-full max-w-md rounded-2xl border bg-card p-4 shadow-2xl shadow-electric/10"
      aria-hidden
    >
      <div className="flex items-center gap-3 border-b pb-3">
        <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary">
          <Headset className="size-5" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-semibold">{p.agentName}</p>
          <p className="flex items-center gap-1.5 text-xs text-success">
            <span className="size-1.5 rounded-full bg-success" />
            {p.status}
          </p>
        </div>
      </div>
      <div className="space-y-3 py-4 text-sm">
        <p className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-se-sm bg-primary px-3 py-2 text-primary-foreground">
          {p.userMessage}
        </p>
        <p className="w-fit max-w-[85%] rounded-2xl rounded-ss-sm bg-muted px-3 py-2">
          {p.agentMessage}
        </p>
      </div>
      <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4 text-accent" />
          {p.approvalTitle}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{p.approvalBody}</p>
        <div className="mt-3 flex gap-2">
          <span className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
            {p.approve}
          </span>
          <span className="rounded-md border px-3 py-1.5 text-xs font-medium">{p.reject}</span>
        </div>
      </div>
    </div>
  );
}
