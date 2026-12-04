import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forms";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.auth.forgot.title, robots: { index: false } };
}

export default async function Page() {
  const t = await getDictionary();
  return (
    <AuthCard title={t.auth.forgot.title} subtitle={t.auth.forgot.subtitle}>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
