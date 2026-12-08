import { Suspense } from "react";
import { redirect } from "next/navigation";

type AccountPageProps = {
  searchParams: Promise<{
    billing?: string | string[];
    marketing?: string | string[];
  }>;
};

export default function AccountPage({ searchParams }: AccountPageProps) {
  return (
    <Suspense fallback={null}>
      <AccountRedirect searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountRedirect({ searchParams }: AccountPageProps) {
  const params = await searchParams;
  const dashboardParams = new URLSearchParams({ view: "account" });
  if (typeof params.billing === "string") {
    dashboardParams.set("billing", params.billing);
  }
  if (typeof params.marketing === "string") {
    dashboardParams.set("marketing", params.marketing);
  }
  return redirect(`/production/admin?${dashboardParams.toString()}`);
}
