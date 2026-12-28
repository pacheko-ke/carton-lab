import type { Metadata } from "next";
import { Suspense } from "react";
import { NO_INDEX_ROBOTS } from "@/lib/site";
import AuthForm, { AuthLoading } from "../auth-form";

export const metadata: Metadata = {
  title: "Log in",
  robots: NO_INDEX_ROBOTS,
};

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[];
  }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;
  return <AuthForm mode="login" error={error} />;
}
