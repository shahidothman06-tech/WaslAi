import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { VerifyEmail } from "@/components/auth/forms";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.auth.verify.title, robots: { index: false } };
}

export default async function Page() {
  const t = await getDictionary();
  return (
    <AuthCard title={t.auth.verify.title}>
      <VerifyEmail />
    </AuthCard>
  );
}
