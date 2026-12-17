"use server";

import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser } from "@/lib/account";
import {
  DEFAULT_COMPANY_TRIAL_TAX_PIN,
  getCompanyMembership,
} from "@/lib/company";
import { assignDefaultAccessRole } from "@/lib/access-control";
import { isValidEmail, normalizeEmail } from "@/lib/email-otp";
import { sendResendEmail } from "@/lib/resend-email";
import { hasPremiumSubscriptionAccess } from "@/lib/billing";
import { parseProductionHrOptionList } from "@/lib/production-hr-data";
import {
  isValidProductionJobSheetSeriesPrefix,
  MAX_PRODUCTION_JOB_SHEET_SERIES_PREFIX_LENGTH,
  PRODUCTION_ARTWORK_VERSION_FORMATS,
} from "@/lib/production-data";
import { MAX_WAREHOUSE_PACKING_SIZE } from "@/lib/production-warehouse-data";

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

function readCompanyMemberTitle(
  formData: FormData,
  allowedTitles: string[],
  currentTitle = "",
) {
  const value = formData.get("title");
  if (typeof value !== "string") {
    throw new Error("Choose a company member title.");
  }
  const title = value.trim();
  if (
    title.length > 80 ||
    (title && !allowedTitles.includes(title) && title !== currentTitle)
  ) {
    throw new Error("Choose a title configured for this company.");
  }
  return title;
}

function redirectCompanyMemberNotice(
  notice:
    | "already-member"
    | "other-company"
    | "invite-url-missing"
    | "already-pending",
): never {
  redirect(`/production/admin?view=company&inviteNotice=${notice}`);
}

function redirectCompanyInvitationCreated(): never {
  redirect("/production/admin?view=company&invited=1");
}

function redirectCompanyMembershipRevoked(): never {
  redirect("/production/admin?view=company&membershipRevoked=1");
}

function finishCompanyDeliverySetup(formData: FormData): never {
  revalidatePath("/company");
  revalidatePath("/production/admin");
  if (formData.get("embeddedDashboard") === "true") {
    redirect("/production/admin?view=company&deliverySetupUpdated=1");
  }
  redirect("/company?deliverySetupUpdated=1");
}

async function requireCompanyOwnerForDeliverySetup() {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can manage delivery records.");
  }
  return membership;
}

function companyFields(
  formData: FormData,
  currentLogoUrl: string | null = null,
  currentPlateCostPerSquareInch = 0,
) {
  const name = readText(formData, "name", 120);
  const country = readText(formData, "country", 100);
  const contactEmail = normalizeEmail(readText(formData, "contactEmail", 254));
  const contactPhone = readText(formData, "contactPhone", 40);
  const address = readText(formData, "address", 300);
  const timezone = readText(formData, "timezone", 100);
  const currency = readText(formData, "currency", 3).toUpperCase();
  const plateCostValue = formData.get("plateCostPerSquareInch");
  const plateCostPerSquareInch = typeof plateCostValue === "string" && plateCostValue.trim()
    ? Number(plateCostValue)
    : currentPlateCostPerSquareInch;
  const logoValue = formData.get("logoUrl");
  if (logoValue !== null && typeof logoValue !== "string") {
    throw new Error("Company logo must be text.");
  }
  const logoUrl = typeof logoValue === "string" ? logoValue.trim() : currentLogoUrl ?? "";
  const taxPinValue = formData.get("taxPin");
  if (taxPinValue !== null && typeof taxPinValue !== "string") {
    throw new Error("Company tax PIN must be text.");
  }
  const taxPin = (taxPinValue ?? DEFAULT_COMPANY_TRIAL_TAX_PIN)
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

  if (!name || !country || !isValidEmail(contactEmail) || !taxPin || taxPin.length > 40) {
    throw new Error("Company name, country, contact email, and a tax PIN of 40 characters or fewer are required.");
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Currency must be a three-letter ISO currency code.");
  }
  if (!Number.isFinite(plateCostPerSquareInch) || plateCostPerSquareInch < 0 || plateCostPerSquareInch > 1_000_000_000) {
    throw new Error("Plate cost per square inch must be a valid non-negative amount.");
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    throw new Error("Choose a valid timezone.");
  }
  if (logoUrl && !logoUrl.startsWith("company/")) {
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
    plateCostPerSquareInch,
    logoUrl: logoUrl || null,
    taxPin,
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
  title,
  createdByUserId,
}: {
  companyId: string;
  companyName: string;
  email: string;
  role: string;
  title: string;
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
      title,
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

  const details = companyFields(
    formData,
    membership.company.logoUrl,
    Number(membership.company.plateCostPerSquareInch),
  );
  if (
    hasPremiumSubscriptionAccess(membership.company.subscriptions) &&
    details.taxPin === DEFAULT_COMPANY_TRIAL_TAX_PIN
  ) {
    if (formData.get("embeddedDashboard") === "true") {
      redirect("/production/admin?view=company&taxPinRequired=1");
    }
    redirect("/company?taxPinRequired=1");
  }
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

export async function updateCompanyProductionSettings(formData: FormData) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can update production settings.");
  }

  const artworkVersionFormat = formData.get("artworkVersionFormat");
  const jobSheetSeriesPrefix = readText(
    formData,
    "jobSheetSeriesPrefix",
    MAX_PRODUCTION_JOB_SHEET_SERIES_PREFIX_LENGTH,
  ).toUpperCase();
  const warehouseUnitsPerBundleValue = formData.get("warehouseUnitsPerBundle");
  const warehouseBundlesPerPalletValue = formData.get("warehouseBundlesPerPallet");
  const warehouseUnitsPerBundle =
    typeof warehouseUnitsPerBundleValue === "string" &&
      /^[1-9]\d*$/.test(warehouseUnitsPerBundleValue)
      ? Number(warehouseUnitsPerBundleValue)
      : Number.NaN;
  const warehouseBundlesPerPallet =
    typeof warehouseBundlesPerPalletValue === "string" &&
      /^[1-9]\d*$/.test(warehouseBundlesPerPalletValue)
      ? Number(warehouseBundlesPerPalletValue)
      : Number.NaN;
  if (
    typeof artworkVersionFormat !== "string" ||
    !PRODUCTION_ARTWORK_VERSION_FORMATS.some(
      (format) => format.value === artworkVersionFormat,
    ) ||
    !isValidProductionJobSheetSeriesPrefix(jobSheetSeriesPrefix) ||
    !Number.isSafeInteger(warehouseUnitsPerBundle) ||
    warehouseUnitsPerBundle > MAX_WAREHOUSE_PACKING_SIZE ||
    !Number.isSafeInteger(warehouseBundlesPerPallet) ||
    warehouseBundlesPerPallet > MAX_WAREHOUSE_PACKING_SIZE
  ) {
    throw new Error("Choose a supported artwork format, a valid job sheet prefix, and packing values from 1 to 100,000.");
  }

  await updateCompanyForOwner(user.id, membership.companyId, {
    artworkVersionFormat,
    jobSheetSeriesPrefix,
    warehouseUnitsPerBundle,
    warehouseBundlesPerPallet,
  });

  revalidatePath("/company");
  revalidatePath("/production/admin");
  if (formData.get("embeddedDashboard") === "true") {
    redirect("/production/admin?view=company&productionSettingsUpdated=1");
  }
  redirect("/company?production-settings-updated=1");
}

export async function createCompanyDeliveryRoute(formData: FormData) {
  const membership = await requireCompanyOwnerForDeliverySetup();
  const name = readText(formData, "routeName", 100);
  const destination = readText(formData, "routeDestination", 200);
  if (!name || !destination) {
    throw new Error("A route name and destination or area are required.");
  }
  const existing = await prisma.productionDeliveryRoute.findFirst({
    where: { workspaceId: membership.companyId, name, destination },
    select: { id: true },
  });
  if (existing) throw new Error("This delivery route is already registered.");

  await prisma.productionDeliveryRoute.create({
    data: { workspaceId: membership.companyId, name, destination },
  });
  finishCompanyDeliverySetup(formData);
}

export async function createCompanyDeliveryDriver(formData: FormData) {
  const membership = await requireCompanyOwnerForDeliverySetup();
  const name = readText(formData, "driverName", 120);
  const phone = readText(formData, "driverPhone", 40);
  const licenseNumber = readText(formData, "driverLicenseNumber", 60).toUpperCase();
  if (!name || !phone || !licenseNumber) {
    throw new Error("Driver name, phone, and license number are required.");
  }
  const existing = await prisma.productionDeliveryDriver.findFirst({
    where: { workspaceId: membership.companyId, licenseNumber },
    select: { id: true },
  });
  if (existing) throw new Error("This driver license is already registered.");

  await prisma.productionDeliveryDriver.create({
    data: { workspaceId: membership.companyId, name, phone, licenseNumber },
  });
  finishCompanyDeliverySetup(formData);
}

export async function createCompanyDeliveryVehicle(formData: FormData) {
  const membership = await requireCompanyOwnerForDeliverySetup();
  const registration = readText(formData, "vehicleRegistration", 40).toUpperCase();
  const makeModel = readText(formData, "vehicleMakeModel", 100);
  const capacity = readText(formData, "vehicleCapacity", 80);
  if (!registration || !makeModel || !capacity) {
    throw new Error("Vehicle registration, make/model, and capacity are required.");
  }
  const existing = await prisma.productionDeliveryVehicle.findFirst({
    where: { workspaceId: membership.companyId, registration },
    select: { id: true },
  });
  if (existing) throw new Error("This vehicle registration is already registered.");

  await prisma.productionDeliveryVehicle.create({
    data: { workspaceId: membership.companyId, registration, makeModel, capacity },
  });
  finishCompanyDeliverySetup(formData);
}

export async function inviteCompanyMember(formData: FormData) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    throw new Error("Only the company owner can invite members.");
  }

  const email = normalizeEmail(readText(formData, "email", 254));
  const role = readText(formData, "role", 10);
  const title = readCompanyMemberTitle(formData, membership.company.hrJobTitles);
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
    title,
    createdByUserId: user.id,
  });

  revalidatePath("/company");
  revalidatePath("/production/admin");
  if (!emailSent) {
    redirectCompanyMemberNotice("invite-url-missing");
  }
  redirectCompanyInvitationCreated();
}

export async function updateCompanyMemberTitle(formData: FormData) {
  const user = await requireVerifiedUser();
  const ownerMembership = await getCompanyMembership(user.id);
  if (!ownerMembership || ownerMembership.role !== "OWNER") {
    throw new Error("Only the company owner can update member titles.");
  }

  const membershipId = readText(formData, "membershipId", 100);
  if (!membershipId) throw new Error("A company membership is required.");
  const currentMembership = await prisma.companyMembership.findFirst({
    where: { id: membershipId, companyId: ownerMembership.companyId },
    select: { title: true },
  });
  if (!currentMembership) {
    throw new Error("The selected membership does not belong to your company.");
  }
  const title = readCompanyMemberTitle(
    formData,
    ownerMembership.company.hrJobTitles,
    currentMembership.title,
  );
  const updated = await prisma.companyMembership.updateMany({
    where: { id: membershipId, companyId: ownerMembership.companyId },
    data: { title },
  });
  if (updated.count !== 1) {
    throw new Error("The company member title could not be updated.");
  }

  revalidatePath("/company");
  revalidatePath("/production/admin");
  redirect("/production/admin?view=company&memberTitleUpdated=1");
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
        title: invitation.title,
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
      title: true,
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
        title: invitation.title,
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
