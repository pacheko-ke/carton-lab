import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { MACHINE_VIEWER_PIN_SESSION_MAX_AGE } from "@/lib/production-machine-viewer-shared";

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function getSigningSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be configured for machine viewer PIN sessions.");
  return secret;
}

export function hashMachineViewerPin(pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("Machine viewer PIN must be six digits.");
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 64, SCRYPT_OPTIONS).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyMachineViewerPin(pin: string, encodedHash: string) {
  const [algorithm, salt, expectedHex, extra] = encodedHash.split("$");
  if (
    algorithm !== "scrypt" ||
    extra !== undefined ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(expectedHex) ||
    !/^\d{6}$/.test(pin)
  ) {
    return false;
  }
  const expected = Buffer.from(expectedHex, "hex");
  const candidate = scryptSync(pin, salt, 64, SCRYPT_OPTIONS);
  return timingSafeEqual(expected, candidate);
}

export function createMachineViewerSessionToken(
  machineId: string,
  userId: string,
  pinHash: string,
  now = Date.now(),
) {
  const pinFingerprint = createHash("sha256").update(pinHash).digest("hex");
  const payload = Buffer.from(
    `${machineId}|${userId}|${now + MACHINE_VIEWER_PIN_SESSION_MAX_AGE * 1000}|${pinFingerprint}`,
  ).toString("base64url");
  const signature = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function isValidMachineViewerSessionToken(
  token: string | undefined,
  machineId: string,
  userId: string,
  pinHash: string,
  now = Date.now(),
) {
  if (!token) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  const expectedSignature = createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest();
  const suppliedSignature = Buffer.from(signature, "base64url");
  if (
    expectedSignature.length !== suppliedSignature.length ||
    !timingSafeEqual(expectedSignature, suppliedSignature)
  ) {
    return false;
  }

  const [tokenMachineId, tokenUserId, expiresAtValue, tokenPinFingerprint, extraField] =
    Buffer.from(payload, "base64url").toString("utf8").split("|");
  const expiresAt = Number(expiresAtValue);
  const currentPinFingerprint = createHash("sha256").update(pinHash).digest("hex");
  return tokenMachineId === machineId &&
    tokenUserId === userId &&
    Number.isSafeInteger(expiresAt) &&
    expiresAt > now &&
    tokenPinFingerprint === currentPinFingerprint &&
    extraField === undefined;
}
