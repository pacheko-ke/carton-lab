import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

export async function requireVerifiedUser() {
  const session = await auth();
  if (!session?.user.id) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      companyName: true,
      role: true,
      contact: true,
      address: true,
      email: true,
      emailVerified: true,
      premiumAccessGranted: true,
      trialEndsAt: true,
      marketingEmailsEnabled: true,
      subscriptions: true,
      companyMembership: {
        select: {
          role: true,
          company: {
            select: {
              id: true,
              name: true,
              country: true,
              contactEmail: true,
              contactPhone: true,
              address: true,
              timezone: true,
              currency: true,
              logoUrl: true,
              artworkVersionFormat: true,
              jobSheetSeriesPrefix: true,
              warehouseUnitsPerBundle: true,
              warehouseBundlesPerPallet: true,
              premiumAccessGranted: true,
              trialEndsAt: true,
              subscriptions: true,
            },
          },
        },
      },
    },
  });

  if (!user?.emailVerified) {
    redirect("/login?error=UnverifiedEmail");
  }

  return user;
}
