import { get, put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireVerifiedUser } from "@/lib/account";
import { getCompanyMembership } from "@/lib/company";
import { isPrivateBlobStorageConfigured } from "@/lib/blob-storage";
import { prisma } from "@/lib/prisma";

const MAX_LOGO_BYTES = 250 * 1024;
const CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(request: Request) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    return NextResponse.json({ error: "Only the company owner can upload a logo." }, { status: 403 });
  }
  if (!isPrivateBlobStorageConfigured()) {
    return NextResponse.json({ error: "Blob storage is not configured." }, { status: 503 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File) || !CONTENT_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Choose a PNG, JPEG or WebP image." }, { status: 400 });
  }
  if (!file.size || file.size > MAX_LOGO_BYTES) {
    return NextResponse.json({ error: "Logo files must be 250 KB or smaller." }, { status: 413 });
  }

  try {
    const blob = await put(`company/${membership.companyId}/logo`, file, {
      access: "private",
      addRandomSuffix: true,
      contentType: file.type,
      allowOverwrite: false,
    });
    const updated = await prisma.company.updateMany({
      where: {
        id: membership.companyId,
        memberships: { some: { userId: user.id, role: "OWNER" } },
      },
      data: { logoUrl: blob.pathname },
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: "Company logo could not be saved." }, { status: 409 });
    }
    revalidatePath("/app");
    revalidatePath("/company");
    revalidatePath("/production/admin");
    return NextResponse.json({ url: "/api/company/logo" }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Company logo upload failed:", error);
    return NextResponse.json(
      { error: "The logo could not be uploaded or saved. Check Blob storage access and try again." },
      { status: 500 },
    );
  }
}

export async function GET() {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership) {
    return NextResponse.json({ error: "Company membership required." }, { status: 403 });
  }
  const pathname = membership.company.logoUrl;
  if (!pathname?.startsWith(`company/${membership.companyId}/logo`)) {
    return NextResponse.json({ error: "Company logo not found." }, { status: 404 });
  }
  const blob = await get(pathname, { access: "private" });
  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    return NextResponse.json({ error: "Company logo not found." }, { status: 404 });
  }
  return new NextResponse(blob.stream, {
    headers: {
      "Cache-Control": "private, max-age=300",
      "Content-Type": blob.blob.contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
