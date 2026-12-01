import { NextResponse } from "next/server";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import { canViewProductionPlanning } from "@/lib/production-data";
import {
  DEFAULT_MACHINE_VIEWER_PIN,
  MACHINE_VIEWER_PIN_SESSION_MAX_AGE,
  machineViewerPinCookieName,
} from "@/lib/production-machine-viewer-shared";
import {
  createMachineViewerSessionToken,
  hashMachineViewerPin,
  verifyMachineViewerPin,
} from "@/lib/production-machine-viewer-security";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ workspaceId: string; machineId: string }>;
};

async function getViewerMachine(workspaceId: string, machineId: string) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Verified account required" }, { status: 401 }) };
  }
  const admin = isProductionAdmin(user);
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, admin);
  if (!membership || (!admin && !canViewProductionPlanning(membership.role))) {
    return { response: NextResponse.json({ error: "Machine viewer access denied" }, { status: 403 }) };
  }
  const machine = await prisma.productionMachine.findFirst({
    where: { id: machineId, workspaceId },
    select: { id: true, name: true, machineNo: true, viewerPinHash: true },
  });
  if (!machine) {
    return { response: NextResponse.json({ error: "Machine not found" }, { status: 404 }) };
  }
  return { machine, user };
}

export async function POST(request: Request, { params }: RouteContext) {
  const { workspaceId, machineId } = await params;
  const access = await getViewerMachine(workspaceId, machineId);
  if (access.response) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("pin" in body) ||
    typeof body.pin !== "string" ||
    !/^\d{6}$/.test(body.pin)
  ) {
    return NextResponse.json({ error: "Enter a six-digit machine PIN." }, { status: 400 });
  }
  if (!verifyMachineViewerPin(body.pin, access.machine.viewerPinHash)) {
    return NextResponse.json({ error: "Incorrect machine PIN." }, { status: 401 });
  }

  const response = NextResponse.json(
    { verified: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  response.cookies.set(
    machineViewerPinCookieName(machineId),
    createMachineViewerSessionToken(
      machineId,
      access.user.id,
      access.machine.viewerPinHash,
    ),
    {
      httpOnly: true,
      maxAge: MACHINE_VIEWER_PIN_SESSION_MAX_AGE,
      path: "/",
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    },
  );
  return response;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return NextResponse.json({ error: "Verified account required" }, { status: 401 });
  }
  if (!isProductionAdmin(user)) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  }
  const { workspaceId, machineId } = await params;
  const machine = await prisma.productionMachine.findFirst({
    where: { id: machineId, workspaceId },
    select: { id: true },
  });
  if (!machine) {
    return NextResponse.json({ error: "Machine not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid machine PIN update." }, { status: 400 });
  }
  const isReset = "reset" in body && body.reset === true;
  if (isReset && "pin" in body) {
    return NextResponse.json({ error: "Provide either a PIN or reset the default." }, { status: 400 });
  }
  const pin = isReset
    ? DEFAULT_MACHINE_VIEWER_PIN
    : "pin" in body && typeof body.pin === "string"
      ? body.pin
      : "";
  if (!/^\d{6}$/.test(pin)) {
    return NextResponse.json({ error: "Machine PIN must be six digits." }, { status: 400 });
  }

  await prisma.productionMachine.update({
    where: { id: machine.id },
    data: { viewerPinHash: hashMachineViewerPin(pin) },
  });
  return NextResponse.json(
    { updated: true, reset: isReset },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
