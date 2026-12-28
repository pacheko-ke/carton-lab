import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NO_INDEX_ROBOTS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Production",
  robots: NO_INDEX_ROBOTS,
};

export default function ProductionLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
