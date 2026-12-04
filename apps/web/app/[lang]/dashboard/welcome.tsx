"use client";

import { Card } from "@/components/ui/card";
import { useSession } from "@/lib/auth/session";
import { useI18n } from "@/lib/i18n/provider";

export function Welcome() {
  const { t } = useI18n();
  const { me } = useSession();
  if (!me) return null;
  const ws = me.workspaces[0];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" data-testid="welcome">
          {t.dashboard.welcome.replace("{name}", me.user.full_name)}
        </h1>
        <p className="mt-1 text-muted-foreground">{t.dashboard.intro}</p>
      </div>
      {ws && (
        <Card className="grid max-w-xl gap-4 p-5 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">{t.dashboard.workspace}</p>
            <p className="font-medium">{ws.name}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.dashboard.plan}</p>
            <p className="font-medium">{t.dashboard.plans[ws.plan_id as keyof typeof t.dashboard.plans] ?? ws.plan_id}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.dashboard.role}</p>
            <p className="font-medium">{t.dashboard.roles[ws.role as keyof typeof t.dashboard.roles] ?? ws.role}</p>
          </div>
        </Card>
      )}
    </div>
  );
}
