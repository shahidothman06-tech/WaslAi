import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/forms";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.auth.signup.title, robots: { index: false } };
}

export default async function Page() {
  const t = await getDictionary();
  return (
    <AuthCard title={t.auth.signup.title} subtitle={t.auth.signup.subtitle}>
      <SignupForm />
    </AuthCard>
  );
}
