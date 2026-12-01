export const DEFAULT_MACHINE_VIEWER_PIN = "123465";
export const MACHINE_VIEWER_PIN_COOKIE_PREFIX = "packstudio-machine-viewer-";
export const MACHINE_VIEWER_PIN_SESSION_MAX_AGE = 8 * 60 * 60;

export function normalizeProductionMachineSlug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function machineViewerPinCookieName(machineId: string) {
  return `${MACHINE_VIEWER_PIN_COOKIE_PREFIX}${machineId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}
