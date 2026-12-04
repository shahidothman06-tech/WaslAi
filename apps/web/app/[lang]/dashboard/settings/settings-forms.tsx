"use client";

import { useTheme } from "next-themes";
import { useState, type FormEvent, type ReactNode } from "react";
import { errorMessage, Notice } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { api, type Me } from "@/lib/api";
import { useSession } from "@/lib/auth/session";
import { switchLocalePath, type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";

function Section({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-6 md:grid-cols-3">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
      <div className="md:col-span-2">{children}</div>
    </Card>
  );
}

const selectClass =
  "flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ProfileForm() {
  const { t, locale } = useI18n();
  const { me, setMe } = useSession();
  const { setTheme } = useTheme();
  const [status, setStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  if (!me) return null;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nextLocale = String(form.get("locale")) as Locale;
    const theme = String(form.get("theme")) as Me["user"]["theme"];
    setPending(true);
    setStatus(null);
    try {
      const updated = await api<Me>("/auth/me", {
        method: "PATCH",
        json: { full_name: String(form.get("full_name")), locale: nextLocale, theme },
      });
      setMe(updated);
      setTheme(theme);
      document.cookie = `wasl_locale=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
      if (nextLocale !== locale) {
        window.location.assign(switchLocalePath(window.location.pathname, nextLocale));
        return;
      }
      setStatus({ kind: "success", text: t.settings.saved });
    } catch (err) {
      setStatus({ kind: "error", text: errorMessage(t, err) });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {status && <Notice kind={status.kind}>{status.text}</Notice>}
      <div className="space-y-2">
        <Label htmlFor="full_name">{t.auth.fullName}</Label>
        <Input id="full_name" name="full_name" defaultValue={me.user.full_name} required maxLength={120} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{t.auth.email}</Label>
        <Input id="email" value={me.user.email} disabled dir="ltr" readOnly />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="locale">{t.settings.language}</Label>
          <select id="locale" name="locale" defaultValue={locale} className={selectClass}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="theme">{t.settings.theme}</Label>
          <select id="theme" name="theme" defaultValue={me.user.theme} className={selectClass}>
            <option value="system">{t.theme.system}</option>
            <option value="light">{t.theme.light}</option>
            <option value="dark">{t.theme.dark}</option>
          </select>
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t.auth.submitting : t.settings.save}
      </Button>
    </form>
  );
}

function PasswordForm() {
  const { t } = useI18n();
  const [status, setStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setPending(true);
    setStatus(null);
    try {
      await api("/auth/change-password", {
        method: "POST",
        json: {
          current_password: String(form.get("current_password")),
          new_password: String(form.get("new_password")),
        },
      });
      formEl.reset();
      setStatus({ kind: "success", text: t.settings.passwordChanged });
    } catch (err) {
      setStatus({ kind: "error", text: errorMessage(t, err) });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {status && <Notice kind={status.kind}>{status.text}</Notice>}
      <div className="space-y-2">
        <Label htmlFor="current_password">{t.settings.currentPassword}</Label>
        <Input id="current_password" name="current_password" type="password" autoComplete="current-password" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new_password">{t.auth.newPassword}</Label>
        <Input
          id="new_password"
          name="new_password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          aria-describedby="new_password-hint"
        />
        <p id="new_password-hint" className="text-xs text-muted-foreground">
          {t.auth.passwordHint}
        </p>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? t.auth.submitting : t.settings.changePassword}
      </Button>
    </form>
  );
}

function SessionsSection() {
  const { t, locale } = useI18n();
  return (
    <Button
      variant="destructive"
      onClick={() =>
        void api("/auth/logout-all", { method: "POST" }).finally(() =>
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears session state
          window.location.assign(`/${locale}/login`),
        )
      }
    >
      {t.settings.signOutEverywhere}
    </Button>
  );
}

export function SettingsForms() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t.settings.title}</h1>
      <Section title={t.settings.profile} body={t.settings.profileBody}>
        <ProfileForm />
      </Section>
      <Section title={t.settings.security} body={t.settings.securityBody}>
        <PasswordForm />
      </Section>
      <Section title={t.settings.sessions} body={t.settings.sessionsBody}>
        <SessionsSection />
      </Section>
    </div>
  );
}
