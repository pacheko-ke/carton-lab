import { Suspense } from "react";
import ProductionAdminPage from "@/app/production/admin/page";

export default function StationPage({
  params,
}: {
  params: Promise<{ machine: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="grid h-dvh place-items-center bg-slate-950 text-slate-100">
          Loading machine station...
        </main>
      }
    >
      <StationPageContent params={params} />
    </Suspense>
  );
}

async function StationPageContent({
  params,
}: {
  params: Promise<{ machine: string }>;
}) {
  const { machine } = await params;

  return (
    <ProductionAdminPage
      searchParams={Promise.resolve({ view: "stations", machine })}
    />
  );
}
