"use server";

import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser } from "@/lib/account";
import { getCompanyMembership } from "@/lib/company";
import { assignDefaultAccessRole } from "@/lib/access-control";
import { isValidEmail, normalizeEmail } from "@/lib/email-otp";
import { sendResendEmail } from "@/lib/resend-email";
import { parseProductionHrOptionList } from "@/lib/production-hr-data";

function readText(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key);
  if (typeof value !== "string") {
    throw new Error(`Missing ${key} value.`);
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length > maxLength) {
    throw new Error(`${key} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

function redirectCompanyMemberNotice(
  notice:
    | "already-member"
    | "other-company"
    | "invite-url-missing"
    | "already-pending",
): never {
  redirect(`/production/admin?view=access-control&inviteNotice=${notice}`);
}

function redirectCompanyInvitationCreated(): never {
  redirect("/production/admin?view=access-control&invited=1");
}

function redirectCompanyMembershipRevoked(): never {
  redirect("/production/admin?view=access-control&membershipRevoked=1");
}

function companyFields(formData: FormData) {
  const name = readText(formData, "name", 120);
  const country = readText(formData, "country", 100);
  const contactEmail = normalizeEmail(readText(formData, "contactEmail", 254));
  const contactPhone = readText(formData, "contactPhone", 40);
  const address = readText(formData, "address", 300);
  const timezone = readText(formData, "timezone", 100);
  const currency = readText(formData, "currency", 3).toUpperCase();
  const logoUrl = readText(formData, "logoUrl", 2048);

  if (!name || !country || !isValidEmail(contactEmail)) {
    throw new Error("Company name, country, and a valid contact email are required.");
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Currency must be a three-letter ISO currency code.");
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    throw new Error("Choose a valid timezone.");
  }
  if (logoUrl) {
    let parsedLogoUrl: URL;
    try {
      parsedLogoUrl = new URL(logoUrl);
    } catch {
      throw new Error("Company logo must be a valid HTTPS URL.");
    }
    if (parsedLogoUrl.protocol !== "https:") {
      throw new Error("Company logo must be a valid HTTPS URL.");
    }
  }

  return {
    name,
    country,
    contactEmail,
    contactPhone,
    address,
    timezone,
    currency,
    logoUrl: logoUrl || null,
  };
}

async function assignCompanyAccessRoles(
  transaction: Prisma.TransactionClient,
  userId: string,
) {
  await assignDefaultAccessRole(transaction, userId);
}

async function updateCompanyForOwner(
  userId: string,
  companyId: string,
  data: Prisma.CompanyUpdateManyMutationInput,
) {
  const result = await prisma.company.updateMany({
    where: {
      id: companyId,
      memberships: { some: { userId, role: "OWNER" } },
    },
    data,
  });
  if (result.count !== 1) {
    throw new Error("Only the company owner can update company details.");
  }
}

async function createCompanyInvitation({
  companyId,
  companyName,
  email,
  role,
  createdByUserId,
}: {
  companyId: string;
  companyName: string;
  email: string;
  role: string;
  createdByUserId: string;
}) {
  const baseUrl = process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const invitation = await prisma.companyInvitation.create({
    data: {
      companyId,
      email,
      role,
      tokenHash,
      createdByUserId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  });

  if (!baseUrl) return false;

  try {
    await sendResendEmail({
      to: email,
      subject: `Join ${companyName} on PackStudio`,
      heading: "You have been invited",
      message: `You have been invited to join ${companyName} as a ${role.toLowerCase()}. This invitation expires in seven days.`,
      action: {
        label: "Accept invitation",
        href: new URL(`/company/invites/${token}`, baseUrl).toString(),
      },
    });
  } catch (error) {
    await prisma.companyInvitation.delete({ where: { id: invitation.id } });
    console.error("Could not send company invitation:", error);
    throw new Error("The invitation could not be emailed. Check the email configuration and try again.");
  }

  return true;
}

export async function createCompany(formData: FormData) {
  const user = await requireVerifiedUser();
  if (await getCompanyMembership(user.id)) {
    redirect("/company?companyExists=1");
  }

  const details = companyFields(formData);
  await prisma.$transaction(async (transaction) => {
    const company = await transaction.company.create({
      data: {
        ...details,
        premiumAccessGranted: user.premiumAccessGranted,
        trialEndsAt: user.trialEndsAt,
      },
    });
    await transaction.companyMembership.create({
      data: { companyId: company.id, userId: user.id, role: "OWNER" },
    });
    await assignCompanyAccessRoles(transaction, user.id);
    await transaction.subscription.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: company.id },
    });
    await transaction.billingCheckout.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: company.id },
    });
    await transaction.billingPayment.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: company.id },
    });
    await transaction.keylineBookmark.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: company.id },
    });
    await transaction.user.update({
      where: { id: user.id },
      data: { companyName: company.name },
    });
  }, {
    maxWait: 10_000,
    timeout: 15_000,
  });

  revalidatePath("/app");
  revalidatePath("/company");
  revalidatePath("/production/admin");
  redirect("/production/admin?view=account");
}

export async function updateCompanyDetails(formData: FormData) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can update company details.");
  }

  const details = companyFields(formData);
  await updateCompanyForOwner(user.id, membership.companyId, details);
  await prisma.user.updateMany({
    where: { companyMembership: { is: { companyId: membership.companyId } } },
    data: { companyName: details.name },
  });

  revalidatePath("/company");
  revalidatePath("/app");
  revalidatePath("/production/admin");
  if (formData.get("embeddedDashboard") === "true") {
    redirect("/production/admin?view=company&updated=1");
  }
  redirect("/company?updated=1");
}

export async function updateCompanyHrSettings(formData: FormData) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can update company HR settings.");
  }

  const employeeNumberNextValue = formData.get("employeeNumberNext");
  const employeeNumberNext = typeof employeeNumberNextValue === "string" &&
      /^[1-9]\d*$/.test(employeeNumberNextValue)
    ? Number(employeeNumberNextValue)
    : Number.NaN;
  const hrDepartments = parseProductionHrOptionList(formData.get("hrDepartments"));
  const hrJobTitles = parseProductionHrOptionList(formData.get("hrJobTitles"));
  const hrWorkAreas = parseProductionHrOptionList(formData.get("hrWorkAreas"));
  if (
    !Number.isSafeInteger(employeeNumberNext) ||
    employeeNumberNext > 2_147_483_646 ||
    hrDepartments === null ||
    hrJobTitles === null ||
    hrWorkAreas === null
  ) {
    throw new Error("Check the next employee number and HR option lists. Lists allow up to 100 unique items of 80 characters each.");
  }

  await updateCompanyForOwner(user.id, membership.companyId, {
    employeeNumberNext,
    hrDepartments,
    hrJobTitles,
    hrWorkAreas,
  });

  revalidatePath("/company");
  revalidatePath("/production/admin");
  if (formData.get("embeddedDashboard") === "true") {
    redirect("/production/admin?view=company&hrSettingsUpdated=1");
  }
  redirect("/company?hr-settings-updated=1");
}

export async function inviteCompanyMember(formData: FormData) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can invite members.");
  }

  const email = normalizeEmail(readText(formData, "email", 254));
  const role = readText(formData, "role", 10);
  if (!isValidEmail(email)) throw new Error("Enter a valid email address.");
  if (role !== "OWNER" && role !== "ADMIN" && role !== "MEMBER") {
    throw new Error("Choose a valid company role.");
  }

  const invitedUser = await prisma.user.findUnique({
    where: { email },
    select: { companyMembership: { select: { companyId: true } } },
  });
  if (invitedUser?.companyMembership) {
    redirectCompanyMemberNotice(
      invitedUser.companyMembership.companyId === membership.companyId
        ? "already-member"
        : "other-company",
    );
  }
  const pendingInvite = await prisma.companyInvitation.findFirst({
    where: {
      companyId: membership.companyId,
      email,
      acceptedAt: null,
      declinedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  if (pendingInvite) {
    redirectCompanyMemberNotice("already-pending");
  }

  const emailSent = await createCompanyInvitation({
    companyId: membership.companyId,
    companyName: membership.company.name,
    email,
    role,
    createdByUserId: user.id,
  });

  revalidatePath("/company");
  revalidatePath("/production/admin");
  if (!emailSent) {
    redirectCompanyMemberNotice("invite-url-missing");
  }
  redirectCompanyInvitationCreated();
}

export async function revokeCompanyMember(formData: FormData) {
  const user = await requireVerifiedUser();
  const membershipId = readText(formData, "membershipId", 100);
  if (!membershipId) throw new Error("A company membership is required.");

  await prisma.$transaction(async (transaction) => {
    const ownerMembership = await transaction.companyMembership.findUnique({
      where: { userId: user.id },
      select: {
        companyId: true,
        role: true,
        company: { select: { name: true } },
      },
    });
    if (!ownerMembership || ownerMembership.role !== "OWNER") {
      throw new Error("Only the company owner can revoke memberships.");
    }

    const targetMembership = await transaction.companyMembership.findFirst({
      where: {
        id: membershipId,
        companyId: ownerMembership.companyId,
      },
      select: { id: true, userId: true },
    });
    if (!targetMembership) {
      throw new Error("The selected membership does not belong to your company.");
    }
    if (targetMembership.userId === user.id) {
      throw new Error("You cannot revoke your own company membership.");
    }

    const deleted = await transaction.companyMembership.deleteMany({
      where: {
        id: targetMembership.id,
        companyId: ownerMembership.companyId,
      },
    });
    if (deleted.count !== 1) {
      throw new Error("The company membership could not be revoked.");
    }

    await transaction.user.updateMany({
      where: {
        id: targetMembership.userId,
        companyName: ownerMembership.company.name,
      },
      data: { companyName: null },
    });
  });

  revalidatePath("/app");
  revalidatePath("/company");
  revalidatePath("/production/admin");
  redirectCompanyMembershipRevoked();
}

export async function acceptCompanyInvitation(token: string) {
  const user = await requireVerifiedUser();
  if (!user.email) throw new Error("A verified email address is required to accept an invitation.");
  if (await getCompanyMembership(user.id)) {
    throw new Error("This account already belongs to a company.");
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const invitation = await prisma.companyInvitation.findUnique({
    where: { tokenHash },
    include: { company: { select: { id: true, name: true } } },
  });
  if (
    !invitation ||
    invitation.acceptedAt ||
    invitation.declinedAt ||
    invitation.expiresAt <= new Date() ||
    normalizeEmail(user.email) !== invitation.email
  ) {
    throw new Error("This invitation is invalid, expired, or addressed to another email.");
  }

  await prisma.$transaction(async (transaction) => {
    const claim = await transaction.companyInvitation.updateMany({
      where: {
        id: invitation.id,
        acceptedAt: null,
        declinedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { acceptedAt: new Date() },
    });
    if (claim.count !== 1) throw new Error("This invitation has already been accepted or expired.");

    await transaction.companyMembership.create({
      data: {
        companyId: invitation.company.id,
        userId: user.id,
        role: invitation.role,
      },
    });
    await assignCompanyAccessRoles(transaction, user.id);
    await transaction.keylineBookmark.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: invitation.company.id },
    });
    await transaction.user.update({
      where: { id: user.id },
      data: { companyName: invitation.company.name },
    });
  });

  revalidatePath("/app");
  revalidatePath("/company");
  revalidatePath("/production/admin");
  redirect("/production/admin?view=account&companyInvitation=accepted");
}

export async function respondToCompanyInvitation(formData: FormData) {
  const user = await requireVerifiedUser();
  if (!user.email) throw new Error("A verified email address is required to respond to an invitation.");

  const invitationId = readText(formData, "invitationId", 100);
  const decision = readText(formData, "decision", 10);
  if (decision !== "accept" && decision !== "decline") {
    throw new Error("Choose whether to accept or decline the invitation.");
  }
  if (decision === "accept" && await getCompanyMembership(user.id)) {
    throw new Error("This account already belongs to a company.");
  }

  const email = normalizeEmail(user.email);
  const activeInvitationWhere = {
    id: invitationId,
    email,
    acceptedAt: null,
    declinedAt: null,
    expiresAt: { gt: new Date() },
  };
  const invitation = await prisma.companyInvitation.findFirst({
    where: activeInvitationWhere,
    select: {
      id: true,
      companyId: true,
      role: true,
      company: { select: { name: true } },
    },
  });
  if (!invitation) {
    throw new Error("This invitation is invalid, expired, or addressed to another email.");
  }

  if (decision === "decline") {
    const declined = await prisma.companyInvitation.updateMany({
      where: activeInvitationWhere,
      data: { declinedAt: new Date() },
    });
    if (declined.count !== 1) {
      throw new Error("This invitation has already been accepted or expired.");
    }
    revalidatePath("/production/admin");
    redirect("/production/admin?view=account&companyInvitation=declined");
  }

  await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.companyInvitation.updateMany({
      where: activeInvitationWhere,
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new Error("This invitation has already been accepted or expired.");
    }
    await transaction.companyMembership.create({
      data: {
        companyId: invitation.companyId,
        userId: user.id,
        role: invitation.role,
      },
    });
    await assignCompanyAccessRoles(transaction, user.id);
    await transaction.keylineBookmark.updateMany({
      where: { userId: user.id, companyId: null },
      data: { companyId: invitation.companyId },
    });
    await transaction.user.update({
      where: { id: user.id },
      data: { companyName: invitation.company.name },
    });
  });

  revalidatePath("/app");
  revalidatePath("/company");
  revalidatePath("/production/admin");
  redirect("/production/admin?view=account&companyInvitation=accepted");
}
