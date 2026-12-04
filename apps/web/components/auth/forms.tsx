"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api, ApiError, type Me } from "@/lib/api";
import { useI18n } from "@/lib/i18n/provider";
import { errorMessage, Notice } from "./form-error";

/** Only allow redirects to our own pages, never to another site. */
export function safeNext(next: string | null, locale: string): string {
  const fallback = `/${locale}/dashboard`;
  if (!next || !next.startsWith(`/${locale}/`) || next.startsWith("//")) return fallback;
  return next;
}

function useSubmit() {
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string[]>([]);

  async function run(fn: () => Promise<void>) {
    setPending(true);
    setError(null);
    setInvalid([]);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(t, err));
      if (err instanceof ApiError) setInvalid(err.fields);
    } finally {
      setPending(false);
    }
  }
  return { pending, error, invalid, run };
}

function Field({
  id,
  label,
  invalid,
  hint,
  ...props
}: React.ComponentProps<"input"> & { id: string; label: string; invalid?: boolean; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        aria-invalid={invalid || undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        required
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
      {pending ? t.auth.submitting : children}
    </Button>
  );
}

function formValue(form: HTMLFormElement, name: string): string {
  return String(new FormData(form).get(name) ?? "");
}

export function LoginForm() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const { pending, error, invalid, run } = useSubmit();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      await api<Me>("/auth/login", {
        method: "POST",
        json: { email: formValue(form, "email"), password: formValue(form, "password") },
      });
      // Full navigation: drops any client-cached redirect from when the user was logged out.
      window.location.assign(safeNext(params.get("next"), locale));
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" type="email" label={t.auth.email} autoComplete="email" dir="ltr" invalid={invalid.includes("email")} />
      <Field id="password" type="password" label={t.auth.password} autoComplete="current-password" invalid={invalid.includes("password")} />
      <div className="text-end text-sm">
        <Link href={`/${locale}/forgot-password`} className="text-primary hover:underline">
          {t.auth.login.forgot}
        </Link>
      </div>
      <SubmitButton pending={pending}>{t.auth.login.submit}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t.auth.login.noAccount}{" "}
        <Link href={`/${locale}/signup`} className="font-medium text-primary hover:underline">
          {t.auth.login.signupLink}
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const { t, locale } = useI18n();
  const { pending, error, invalid, run } = useSubmit();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      await api<Me>("/auth/register", {
        method: "POST",
        json: {
          full_name: formValue(form, "full_name"),
          email: formValue(form, "email"),
          password: formValue(form, "password"),
          locale,
        },
      });
      // Full navigation so the dashboard starts from a fresh session state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional full reload
      window.location.assign(`/${locale}/dashboard`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="full_name" label={t.auth.fullName} autoComplete="name" maxLength={120} invalid={invalid.includes("full_name")} />
      <Field id="email" type="email" label={t.auth.email} autoComplete="email" dir="ltr" invalid={invalid.includes("email")} />
      <Field
        id="password"
        type="password"
        label={t.auth.password}
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint={t.auth.passwordHint}
        invalid={invalid.includes("password")}
      />
      <SubmitButton pending={pending}>{t.auth.signup.submit}</SubmitButton>
      <p className="text-center text-xs text-muted-foreground">{t.auth.signup.terms}</p>
      <p className="text-center text-sm text-muted-foreground">
        {t.auth.signup.haveAccount}{" "}
        <Link href={`/${locale}/login`} className="font-medium text-primary hover:underline">
          {t.auth.signup.loginLink}
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { t, locale } = useI18n();
  const { pending, error, run } = useSubmit();
  const [sent, setSent] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      await api("/auth/forgot-password", { method: "POST", json: { email: formValue(form, "email") } });
      setSent(true);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      {sent ? (
        <Notice kind="success">{t.auth.forgot.sent}</Notice>
      ) : (
        <>
          <Field id="email" type="email" label={t.auth.email} autoComplete="email" dir="ltr" />
          <SubmitButton pending={pending}>{t.auth.forgot.submit}</SubmitButton>
        </>
      )}
      <p className="text-center text-sm">
        <Link href={`/${locale}/login`} className="text-primary hover:underline">
          {t.auth.forgot.back}
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const { t, locale } = useI18n();
  const token = useSearchParams().get("token");
  const { pending, error, invalid, run } = useSubmit();
  const [done, setDone] = useState(false);

  if (!token) return <Notice kind="error">{t.auth.reset.missingToken}</Notice>;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      await api("/auth/reset-password", {
        method: "POST",
        json: { token, password: formValue(form, "password") },
      });
      setDone(true);
    });
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Notice kind="success">{t.auth.reset.done}</Notice>
        <Button asChild className="w-full">
          <Link href={`/${locale}/login`}>{t.auth.login.submit}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      <Field
        id="password"
        type="password"
        label={t.auth.newPassword}
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint={t.auth.passwordHint}
        invalid={invalid.includes("password")}
      />
      <SubmitButton pending={pending}>{t.auth.reset.submit}</SubmitButton>
    </form>
  );
}

export function VerifyEmail() {
  const { t, locale } = useI18n();
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"verifying" | "done" | "error">("verifying");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // tokens are single-use: never post twice (React strict mode)
    api("/auth/verify-email", { method: "POST", json: { token } })
      .then(() => setState("done"))
      .catch((err: unknown) => {
        setError(errorMessage(t, err));
        setState("error");
      });
  }, [token, t]);

  if (!token) return <Notice kind="error">{t.auth.verify.missingToken}</Notice>;
  if (state === "verifying") return <p className="text-center text-muted-foreground">{t.auth.verify.verifying}</p>;
  if (state === "error") return <Notice kind="error">{error}</Notice>;
  return (
    <div className="space-y-4">
      <Notice kind="success">{t.auth.verify.done}</Notice>
      <Button asChild className="w-full">
        <Link href={`/${locale}/dashboard`}>{t.auth.verify.continue}</Link>
      </Button>
    </div>
  );
}
