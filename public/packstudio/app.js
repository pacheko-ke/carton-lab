"use strict";

const $ = (id) => document.getElementById(id);
const editableSelector = "input, textarea, select, [contenteditable='true']";

document.addEventListener("contextmenu", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest(editableSelector)) {
    event.preventDefault();
  }
}, true);
document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  const modifier = event.ctrlKey || event.metaKey;
  const devToolsShortcut =
    event.key === "F12" ||
    (modifier && event.shiftKey && ["i", "j", "c", "k"].includes(key)) ||
    (modifier && key === "u") ||
    (event.metaKey && event.altKey && ["i", "j", "c"].includes(key));

  if (devToolsShortcut) event.preventDefault();
}, true);
const FIELDS = ["boxType", "L", "W", "H", "unit", "ply", "crease", "bwadd", "glue", "slot", "showDetails", "dims", "prec", "color"];
const BOOKMARK_FIELD_IDS = new Set([...FIELDS, "date", "job"]);
const NUMERIC = ["L", "W", "H", "crease", "bwadd", "glue", "slot"];
const STORE_KEY = "rscKeyline.v4"; // bumped so new defaults (e.g. brown carton colour) replace old saved values
const RSC_DEFAULTS_MM = { L: 300, W: 200, H: 150 };
const DESIGNER_TOUR_KEY = "packstudio.designer-tour.dismissed.v1";
const OFFLINE_STORAGE_PREFIX = "packstudio.studio.offline.v1";
const OFFLINE_ACCOUNT_KEY = "packstudio.studio.last-account.v1";
const LEGACY_DESIGNER_TOUR_KEY = "cartonlab.designer-tour.dismissed.v1";
const THEME_STORAGE_KEY = "packstudio.theme.v1";
const LEGACY_OFFLINE_STORAGE_PREFIX = "cartonlab.studio.offline.v1.";
const LEGACY_OFFLINE_ACCOUNT_KEY = "cartonlab.studio.last-account.v1";
const DESIGNER_TOUR_STEPS = [
  {
    targets: ['[data-tour="box-type"]'],
    title: "Choose a box",
    description: "Choose a keyline category, then select a box style. The artboard updates to the selected design.",
  },
  {
    targets: ['[data-tour="job"]'],
    title: "Name the job",
    description: "Add an optional job name. Leave it blank to use the default title.",
  },
  {
    targets: ['[data-tour="box-size"]'],
    title: "Set outside dimensions",
    description: "Enter the outside length (L), width (W) and height (H), then choose mm or inches. The keyline preview updates as you change the values.",
  },
  {
    targets: ['[data-tour="board-settings"]', '[data-tour="keyline-settings"]'],
    title: "Adjust board and keyline settings",
    description: "Choose 3- or 5-ply and set the job date. Adjust board allowances and keyline-specific inputs, such as glue flap and slot width. Premium unlocks the details table and QR code, dimension marks, carton colour and marking precision.",
  },
  {
    targets: ['[data-tour="preview"]'],
    title: "Work on the preview",
    description: "Review solid cut lines and dashed crease lines. Drag dimension labels to reposition them, or open 3D view to inspect the carton.",
  },
  {
    targets: ['[data-tour="bookmark"]'],
    title: "Bookmark this keyline",
    description: "Select the bookmark icon beside 3D view to save this keyline and its settings. Reopen or remove saved keylines from Bookmarks in the sidebar.",
  },
  {
    targets: ['[data-tour="canvas-tools"]', '[data-tour="zoom-tools"]'],
    title: "Navigate and edit",
    description: "Use Grid and Step at the upper left to toggle the grid and set its spacing. The lower-right controls zoom in or out, fit the drawing, or show it at actual size (1:1).",
  },
  {
    targets: ['[data-tour="exports"]'],
    title: "Export your keyline",
    description: "Download a PDF, SVG or DXF, print a copy, or share the current design.",
  },
  {
    targets: ['[data-tour="bulk-workspace-tab"]'],
    workspace: "bulk",
    title: "Generate a batch",
    description: "Premium bulk generation accepts Excel, CSV or TXT files with up to 500 rows. Download the sample to see the required columns, then choose one combined PDF or separate PDFs in a ZIP.",
  },
  {
    targets: ["#barcodeTab"],
    workspace: "barcode",
    title: "Create barcodes",
    description: "Encode up to 50 values, one per line, then preview and download barcodes as SVG or PNG.",
  },
  {
    targets: ["#qrTab"],
    workspace: "qr",
    title: "Create QR codes",
    description: "Create QR codes for websites, text or social profiles, then preview and download them as SVG or PNG.",
  },
];
const PLY_DEFAULTS_MM = { 3: { crease: 2, bwadd: 4 }, 5: { crease: 3, bwadd: 6 } };
const MAX_BARCODE_BATCH_SIZE = 50;
const BARCODE_REQUEST_CONCURRENCY = 4;

let premiumFeaturesEnabled = false;
let barcodeFormats = [];
let barcodeCatalogRequest = null;
let barcodeRenderTimer = null;
let barcodeRequestId = 0;
let barcodeRequestController = null;
let barcodePreviewUrls = [];
let barcodePreviewItems = [];
let qrRenderTimer = null;
let qrRequestId = 0;
let qrRequestController = null;
let qrPreviewUrl = null;
let qrPreviewData = "";
let lastUnit = "mm";
let current = null; // { model }
let creatorProfile = {
  createdBy: "",
  companyName: "",
  role: "",
  contact: "",
  address: "",
  qrCode: [],
};
let accountId = null;
let offlineState = { catalog: null, bookmarks: [], pending: [], profile: null };
let syncRunning = false;
let offlineShell = false;
let usingOfflineCatalog = false;
let sessionCheckRunning = false;
let authenticationRequired = false;
let resolveProfile;
const profileReady = window.parent === window
  ? Promise.resolve()
  : new Promise((resolve) => { resolveProfile = resolve; });
function offlineStorageKey(id) {
  return `${OFFLINE_STORAGE_PREFIX}.${encodeURIComponent(id)}`;
}

function migrateLegacyStorage() {
  try {
    const migrateKey = (legacyKey, currentKey) => {
      const value = localStorage.getItem(legacyKey);
      if (value === null) return;
      if (localStorage.getItem(currentKey) === null) {
        localStorage.setItem(currentKey, value);
      }
      localStorage.removeItem(legacyKey);
    };

    migrateKey(LEGACY_DESIGNER_TOUR_KEY, DESIGNER_TOUR_KEY);
    migrateKey(LEGACY_OFFLINE_ACCOUNT_KEY, OFFLINE_ACCOUNT_KEY);

    const legacyKeys = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(LEGACY_OFFLINE_STORAGE_PREFIX)) {
        legacyKeys.push(key);
      }
    }

    for (const legacyKey of legacyKeys) {
      const currentKey = `${OFFLINE_STORAGE_PREFIX}.${legacyKey.slice(LEGACY_OFFLINE_STORAGE_PREFIX.length)}`;
      migrateKey(legacyKey, currentKey);
    }
  } catch (error) {
    console.error("Could not migrate PackStudio browser data:", error);
  }
}

function isProfile(value) {
  return value && typeof value === "object" &&
    typeof value.createdBy === "string" &&
    typeof value.companyName === "string" &&
    typeof value.role === "string" &&
    typeof value.contact === "string" &&
    typeof value.address === "string";
}

function setOfflineAccount(id, profile) {
  if (typeof id !== "string" || !id) return;
  accountId = id;
  offlineState = { catalog: null, bookmarks: [], pending: [], profile: null };
  try {
    localStorage.setItem(OFFLINE_ACCOUNT_KEY, id);
    const stored = JSON.parse(localStorage.getItem(offlineStorageKey(id)) || "null");
    offlineState = {
      catalog: stored?.catalog || null,
      bookmarks: Array.isArray(stored?.bookmarks) ? stored.bookmarks : [],
      pending: Array.isArray(stored?.pending) ? stored.pending : [],
      profile: isProfile(profile) ? profile : isProfile(stored?.profile) ? stored.profile : null,
    };
    if (offlineState.profile) {
      creatorProfile = { ...creatorProfile, ...offlineState.profile };
      if (Array.isArray(stored?.qrCode)) creatorProfile.qrCode = stored.qrCode;
    }
    if (isProfile(profile)) {
      offlineState.profile = profile;
      offlineState.qrCode = creatorProfile.qrCode;
      saveOfflineState();
    }
  } catch (error) {
    console.error("Could not load Studio offline data:", error);
  }
}

function saveOfflineState() {
  if (!accountId) return false;
  try {
    localStorage.setItem(offlineStorageKey(accountId), JSON.stringify({
      ...offlineState,
      qrCode: creatorProfile.qrCode,
    }));
    return true;
  } catch (error) {
    console.error("Could not save Studio offline data:", error);
    const status = $("offlineStatus");
    if (status) status.textContent = "Offline save failed; browser storage is unavailable.";
    return false;
  }
}

function restoreOfflineAccount() {
  try {
    const id = localStorage.getItem(OFFLINE_ACCOUNT_KEY);
    if (id) setOfflineAccount(id);
  } catch (error) {
    console.error("Could not restore Studio offline account:", error);
  }
}

function clearOfflineAccount() {
  if (!accountId) return;
  try {
    localStorage.removeItem(offlineStorageKey(accountId));
    localStorage.removeItem(OFFLINE_ACCOUNT_KEY);
  } catch (error) {
    console.error("Could not clear Studio offline data:", error);
  }
  accountId = null;
  offlineState = { catalog: null, bookmarks: [], pending: [], profile: null };
}

async function checkAccountSession() {
  if (
    !accountId ||
    !navigator.onLine ||
    sessionCheckRunning ||
    authenticationRequired
  ) {
    return;
  }

  sessionCheckRunning = true;
  try {
    const response = await fetch("/api/auth/session", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) return;

    const session = await response.json();
    if (session && session.user && session.user.id === accountId) return;

    authenticationRequired = true;
    if (window.parent === window) {
      window.location.replace("/login");
    } else {
      window.parent.postMessage(
        { type: "packstudio:auth-required" },
        window.location.origin,
      );
    }
  } catch (error) {
    if (navigator.onLine) {
      console.warn("Could not check the Studio sign-in status; will retry.", error);
    }
  } finally {
    sessionCheckRunning = false;
  }
}

migrateLegacyStorage();
restoreOfflineAccount();
if (window.parent !== window) {
  offlineShell = !navigator.onLine;
  try {
    offlineShell = offlineShell || window.parent.location.pathname === "/offline.html";
  } catch (_) { /* cross-origin parent */ }
  if (offlineShell) resolveProfile();
}
window.addEventListener("message", (event) => {
  if (
    window.parent === window ||
    event.origin !== window.location.origin ||
    event.source !== window.parent ||
    !event.data ||
    event.data.type !== "packstudio:profile" ||
    typeof event.data.accountId !== "string" ||
    !event.data.profile ||
    typeof event.data.profile.createdBy !== "string" ||
    typeof event.data.profile.companyName !== "string" ||
    typeof event.data.profile.role !== "string" ||
    typeof event.data.profile.contact !== "string" ||
    typeof event.data.profile.address !== "string" ||
    !Array.isArray(event.data.qrCode) ||
    event.data.qrCode.length < 21 ||
    event.data.qrCode.length > 177 ||
    event.data.qrCode.length % 4 !== 1 ||
    event.data.qrCode.some((row) =>
      !Array.isArray(row) ||
      row.length !== event.data.qrCode.length ||
      row.some((cell) => typeof cell !== "boolean"),
    )
  ) {
    return;
  }

  creatorProfile = {
    createdBy: event.data.profile.createdBy.slice(0, 100),
    companyName: event.data.profile.companyName.slice(0, 100),
    role: event.data.profile.role.slice(0, 100),
    contact: event.data.profile.contact.slice(0, 120),
    address: event.data.profile.address.slice(0, 120),
    qrCode: event.data.qrCode,
  };
  setOfflineAccount(event.data.accountId, creatorProfile);
  resolveProfile();
});
// Values of the keyline-specific inputs (such as "Notch size"), as typed, in the unit in use:
// { keylineId: { inputId: "text" } }
let kvals = {};
let savedBookmarks = [];
let bookmarkDataReady = false;
let bookmarkSaving = false;

function todayISO() {
  const d = new Date();
  const p = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function saveInputs() {
  try {
    const o = {};
    FIELDS.forEach((f) => (o[f] = $(f).type === "checkbox" ? $(f).checked : $(f).value));
    o.kin = kvals;
    localStorage.setItem(STORE_KEY, JSON.stringify(o));
  } catch (_) { /* storage unavailable */ }
}

function loadInputs() {
  try {
    const o = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (!o) return false;
    if (o.kin && typeof o.kin === "object") kvals = o.kin;
    FIELDS.forEach((f) => {
      if (o[f] === undefined) return;
      if ($(f).type === "checkbox") $(f).checked = !!o[f];
      else $(f).value = o[f];
    });
    return Object.prototype.hasOwnProperty.call(o, "dims");
  } catch (_) {
    return false;
  }
}

function readParams() {
  const num = (id) => parseFloat($(id).value);
  return {
    L: num("L"), W: num("W"), H: num("H"),
    unit: $("unit").value,
    ply: parseInt($("ply").value, 10),
    crease: num("crease"), bwadd: num("bwadd"),
    glue: num("glue"), slot: num("slot"),
    date: $("date").value,
    job: $("job").value,
    showDetails: !premiumFeaturesEnabled || $("showDetails").checked,
    dims: premiumFeaturesEnabled && $("dims").checked,
    prec: premiumFeaturesEnabled ? parseInt($("prec").value, 10) : 1,
    color: premiumFeaturesEnabled ? $("color").value : "brown",
    type: $("boxType").value,
    inputs: keylineInputValues($("boxType").value),
  };
}

function applyPremiumFeatureAccess() {
  $("showDetails").disabled = !premiumFeaturesEnabled;
  $("dims").disabled = !premiumFeaturesEnabled;
  $("color").disabled = !premiumFeaturesEnabled;
  $("prec").disabled = !premiumFeaturesEnabled;
  $("premiumFeaturesNotice").hidden = premiumFeaturesEnabled;
  $("bulkControls").hidden = !premiumFeaturesEnabled;
  if (!premiumFeaturesEnabled) {
    $("showDetails").checked = true;
    $("dims").checked = false;
    $("color").value = "brown";
  }
}

/* ---- keyline-specific inputs: each JSON keyline may declare "inputs" (id, label, default in mm) ---- */
function keylineInputDefault(inp, unit) {
  return String(+(inp.default * (unit === "in" ? 1 / 25.4 : 1)).toFixed(unit === "in" ? 3 : 1));
}

function applyKeylineDefaults(type, resetRsc = false) {
  const unit = $("unit").value;
  const precision = unit === "in" ? 3 : 1;
  if (type === "rsc") {
    if (resetRsc) {
      Object.entries(RSC_DEFAULTS_MM).forEach(([field, value]) => {
        const converted = unit === "mm" ? value : value / 25.4;
        $(field).value = +converted.toFixed(precision);
      });
    }
    return;
  }

  const def = KEYLINES[type];
  if (!def) return;
  ["L", "W", "H"].forEach((field) => {
    const ref = def.params && def.params["ref" + field];
    const value = typeof ref === "number" ? ref : Number(ref);
    if (!Number.isFinite(value)) return;
    const converted = def.units === "any" || unit === "mm" ? value : value / 25.4;
    $(field).value = +converted.toFixed(precision);
  });
  if (Array.isArray(def.inputs)) {
    kvals[def.id] = {};
    def.inputs.forEach((inp) => { kvals[def.id][inp.id] = keylineInputDefault(inp, unit); });
  }
}

function keylineInputValues(type) {
  const def = KEYLINES[type];
  if (!def || !def.inputs) return {};
  const saved = kvals[type] || {};
  const out = {};
  def.inputs.forEach((inp) => { out[inp.id] = saved[inp.id] === undefined ? undefined : parseFloat(saved[inp.id]); });
  return out;
}

function bookmarkSettings() {
  const fields = {};
  [...FIELDS, "date", "job"].forEach((id) => {
    fields[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value;
  });
  return { fields, kin: JSON.parse(JSON.stringify(kvals)) };
}

function applyBookmark(bookmark) {
  if (!KEYLINES[bookmark.keylineId] && bookmark.keylineId !== "rsc") {
    $("bookmarkStatus").textContent = "This bookmarked keyline is no longer available.";
    return;
  }

  $("boxType").value = bookmark.keylineId;
  $("boxType").dispatchEvent(new Event("change", { bubbles: true }));
  Object.entries(bookmark.settings.fields).forEach(([id, value]) => {
    if (!BOOKMARK_FIELD_IDS.has(id)) return;
    if ($(id).type === "checkbox") $(id).checked = value === true;
    else $(id).value = value;
  });
  kvals = bookmark.settings.kin;
  applyPremiumFeatureAccess();
  buildKeylineInputs();
  render(true);
  $("bookmarkStatus").textContent = `Opened "${bookmark.name}".`;
}

function renderBookmarks(bookmarks) {
  savedBookmarks = bookmarks;
  updateBookmarkButton();
  const list = $("bookmarkList");
  list.replaceChildren();
  if (!bookmarks.length) {
    const empty = document.createElement("p");
    empty.className = "text-xs text-slate-500 dark:text-slate-400";
    empty.textContent = "Your saved keylines will appear here.";
    list.appendChild(empty);
    return;
  }

  bookmarks.forEach((bookmark) => {
    const row = document.createElement("div");
    row.className = "flex items-center gap-2";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "btn btn-secondary min-w-0 flex-1";
    open.textContent = bookmark.name;
    open.title = `Open ${bookmark.name}`;
    open.addEventListener("click", () => applyBookmark(bookmark));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-secondary shrink-0";
    remove.setAttribute("aria-label", `Remove ${bookmark.name} from bookmarks`);
    remove.title = "Remove bookmark";
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "16");
    icon.setAttribute("height", "16");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "2");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 5v6m4-6v6");
    icon.appendChild(shape);
    remove.appendChild(icon);
    remove.addEventListener("click", () => removeBookmark(bookmark.id));
    row.append(open, remove);
    list.appendChild(row);
  });
}

function updateBookmarkButton() {
  const keylineId = $("boxType").value;
  const alreadyBookmarked = savedBookmarks.some((bookmark) => bookmark.keylineId === keylineId);
  $("addBookmark").disabled = !bookmarkDataReady || bookmarkSaving || alreadyBookmarked;
  $("addBookmark").title = alreadyBookmarked ? "Keyline already bookmarked" : "Bookmark current keyline";
  $("addBookmark").setAttribute(
    "aria-label",
    alreadyBookmarked ? "Keyline already bookmarked" : "Bookmark current keyline",
  );
}

function applyPendingBookmarkChanges(bookmarks) {
  let visible = [...bookmarks];
  offlineState.pending.forEach((change) => {
    if (change.type === "delete") {
      visible = visible.filter((bookmark) => bookmark.id !== change.id);
    } else if (change.type === "add") {
      visible = visible.filter((bookmark) => bookmark.keylineId !== change.bookmark.keylineId);
      visible.unshift(change.bookmark);
    }
  });
  return visible;
}

function updateOfflineStatus(message) {
  const status = $("offlineStatus");
  if (!status) return;
  status.textContent = message;
  status.dataset.offline = String(!navigator.onLine);
}

function queueBookmarkAdd(name, type, settings) {
  const bookmark = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    keylineId: type,
    settings,
    createdAt: new Date().toISOString(),
  };
  offlineState.pending.push({ type: "add", bookmark });
  offlineState.bookmarks = applyPendingBookmarkChanges(offlineState.bookmarks);
  if (!saveOfflineState()) {
    offlineState.pending.pop();
    offlineState.bookmarks = offlineState.bookmarks.filter((item) => item.id !== bookmark.id);
    renderBookmarks(offlineState.bookmarks);
    $("bookmarkStatus").textContent = "Could not save this bookmark offline; browser storage is unavailable.";
    return;
  }
  renderBookmarks(offlineState.bookmarks);
  $("bookmarkStatus").textContent = `"${name}" saved on this device. It will sync when you’re online.`;
  updateOfflineStatus("Offline changes waiting to sync.");
}

async function loadBookmarks() {
  const response = await fetch("/api/keylines/bookmarks");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load bookmarks.");
  offlineState.bookmarks = result.bookmarks;
  offlineState.bookmarks = applyPendingBookmarkChanges(offlineState.bookmarks);
  saveOfflineState();
  renderBookmarks(offlineState.bookmarks);
  $("bookmarkStatus").textContent = offlineState.pending.length
    ? `${offlineState.pending.length} offline change${offlineState.pending.length === 1 ? "" : "s"} waiting to sync.`
    : "";
}

async function addBookmark() {
  const type = $("boxType").value;
  if (savedBookmarks.some((bookmark) => bookmark.keylineId === type)) return;
  const name = $("job").value.trim() || (type === "rsc" ? "RSC 0201" : KEYLINES[type]?.name || type);
  const settings = bookmarkSettings();
  bookmarkSaving = true;
  updateBookmarkButton();
  $("bookmarkStatus").textContent = "Saving bookmark…";
  try {
    if (!navigator.onLine) {
      queueBookmarkAdd(name, type, settings);
      return;
    }
    const response = await fetch("/api/keylines/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, keylineId: type, settings }),
    });
    const result = await response.json();
    if (response.status === 409) {
      await loadBookmarks();
      throw new Error("This keyline is already bookmarked.");
    }
    if (!response.ok) throw new Error(result.error || "Could not save bookmark.");
    savedBookmarks.unshift(result.bookmark);
    offlineState.bookmarks = savedBookmarks;
    saveOfflineState();
    renderBookmarks(savedBookmarks);
    $("bookmarkStatus").textContent = `"${name}" added to bookmarks.`;
  } catch (error) {
    if (error instanceof TypeError && accountId) {
      queueBookmarkAdd(name, type, settings);
      return;
    }
    console.error("Could not save keyline bookmark:", error);
    $("bookmarkStatus").textContent = error.message || "Could not save bookmark.";
  } finally {
    bookmarkSaving = false;
    updateBookmarkButton();
  }
}

async function removeBookmark(id) {
  try {
    if (!navigator.onLine) {
      const previousBookmarks = [...offlineState.bookmarks];
      const previousPending = [...offlineState.pending];
      const localAdd = offlineState.pending.find(
        (change) => change.type === "add" && change.bookmark.id === id,
      );
      if (localAdd) {
        offlineState.pending = offlineState.pending.filter((change) => change !== localAdd);
      } else if (!offlineState.pending.some((change) => change.type === "delete" && change.id === id)) {
        offlineState.pending.push({ type: "delete", id });
      }
      offlineState.bookmarks = offlineState.bookmarks.filter((bookmark) => bookmark.id !== id);
      if (!saveOfflineState()) {
        offlineState.bookmarks = previousBookmarks;
        offlineState.pending = previousPending;
        renderBookmarks(offlineState.bookmarks);
        $("bookmarkStatus").textContent = "Could not save this removal offline; browser storage is unavailable.";
        return;
      }
      renderBookmarks(offlineState.bookmarks);
      $("bookmarkStatus").textContent = "Bookmark removed on this device. The change will sync when you’re online.";
      updateOfflineStatus("Offline changes waiting to sync.");
      return;
    }
    const response = await fetch(`/api/keylines/bookmarks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not remove bookmark.");
    savedBookmarks = savedBookmarks.filter((bookmark) => bookmark.id !== id);
    offlineState.bookmarks = savedBookmarks;
    saveOfflineState();
    renderBookmarks(savedBookmarks);
    $("bookmarkStatus").textContent = "Bookmark removed.";
  } catch (error) {
    if (error instanceof TypeError && accountId) {
      const previousBookmarks = [...offlineState.bookmarks];
      const previousPending = [...offlineState.pending];
      if (!offlineState.pending.some((change) => change.type === "delete" && change.id === id)) {
        offlineState.pending.push({ type: "delete", id });
      }
      offlineState.bookmarks = offlineState.bookmarks.filter((bookmark) => bookmark.id !== id);
      if (!saveOfflineState()) {
        offlineState.bookmarks = previousBookmarks;
        offlineState.pending = previousPending;
        renderBookmarks(offlineState.bookmarks);
        $("bookmarkStatus").textContent = "Could not save this removal offline; browser storage is unavailable.";
        return;
      }
      renderBookmarks(offlineState.bookmarks);
      $("bookmarkStatus").textContent = "Bookmark removed on this device. The change will sync when you’re online.";
      updateOfflineStatus("Offline changes waiting to sync.");
      return;
    }
    console.error("Could not remove keyline bookmark:", error);
    $("bookmarkStatus").textContent = error.message || "Could not remove bookmark.";
  }
}

function restoreOfflineCatalog() {
  const catalog = offlineState.catalog;
  if (
    !catalog ||
    !Array.isArray(catalog.definitions) ||
    !Array.isArray(catalog.locked) ||
    (catalog.plan !== "free" && catalog.plan !== "premium") ||
    typeof catalog.trialActive !== "boolean"
  ) {
    return false;
  }

  const trialExpired =
    catalog.trialActive &&
    typeof catalog.trialEndsAt === "string" &&
    Date.parse(catalog.trialEndsAt) <= Date.now();
  const lockedIds = new Set(catalog.locked.map((definition) => definition.id));
  const definitions = trialExpired
    ? catalog.definitions.filter((definition) => !lockedIds.has(definition.id))
    : catalog.definitions;

  window.PACKSTUDIO_PLAN = trialExpired ? "free" : catalog.plan;
  window.PACKSTUDIO_TRIAL_ACTIVE = !trialExpired && catalog.trialActive;
  window.PACKSTUDIO_TRIAL_ENDS_AT = catalog.trialEndsAt;
  window.PACKSTUDIO_LOCKED_KEYLINES = catalog.locked;
  definitions.forEach((definition) => registerKeyline(definition));
  return true;
}

function cacheOnlineCatalog() {
  offlineState.catalog = {
    plan: window.PACKSTUDIO_PLAN,
    trialActive: window.PACKSTUDIO_TRIAL_ACTIVE,
    trialEndsAt: window.PACKSTUDIO_TRIAL_ENDS_AT,
    definitions: Object.values(KEYLINES),
    locked: window.PACKSTUDIO_LOCKED_KEYLINES || [],
  };
  saveOfflineState();
}

async function syncPendingChanges() {
  if (syncRunning || !navigator.onLine || !accountId || !offlineState.pending.length) return;
  syncRunning = true;
  updateOfflineStatus(`Syncing ${offlineState.pending.length} offline change${offlineState.pending.length === 1 ? "" : "s"}…`);
  try {
    while (offlineState.pending.length && navigator.onLine) {
      const change = offlineState.pending[0];
      if (change.type === "add") {
        const response = await fetch("/api/keylines/bookmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: change.bookmark.name,
            keylineId: change.bookmark.keylineId,
            settings: change.bookmark.settings,
          }),
        });
        if (response.status === 409) {
          offlineState.pending.shift();
        } else {
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Could not sync saved keyline.");
          offlineState.pending.shift();
        }
      } else {
        const response = await fetch(`/api/keylines/bookmarks/${encodeURIComponent(change.id)}`, {
          method: "DELETE",
        });
        if (!response.ok && response.status !== 404) {
          const result = await response.json();
          throw new Error(result.error || "Could not sync removed keyline.");
        }
        offlineState.pending.shift();
      }
      saveOfflineState();
    }
    await loadBookmarks();
    updateOfflineStatus(
      offlineState.pending.length
        ? `${offlineState.pending.length} offline change${offlineState.pending.length === 1 ? "" : "s"} waiting to sync.`
        : "All changes synced.",
    );
  } catch (error) {
    console.error("Could not sync Studio changes:", error);
    $("bookmarkStatus").textContent = error.message || "Could not sync Studio changes.";
    updateOfflineStatus("Sync paused; pending changes are saved on this device.");
  } finally {
    syncRunning = false;
  }
}

function buildKeylineInputs() {
  const box = $("kInputs");
  box.replaceChildren(); // leaves the container empty (and hidden) when the keyline has no inputs
  const def = KEYLINES[$("boxType").value];
  if (!def || !def.inputs) return;
  const unit = $("unit").value;
  const saved = kvals[def.id] || (kvals[def.id] = {});
  def.inputs.forEach((inp) => {
    if (saved[inp.id] === undefined) saved[inp.id] = keylineInputDefault(inp, unit);
    const label = document.createElement("label");
    label.className = "field";
    label.appendChild(document.createTextNode(inp.label || inp.id));
    const input = document.createElement("input");
    input.type = "number";
    input.step = "any";
    input.min = "0";
    input.className = "input";
    input.value = saved[inp.id];
    input.addEventListener("input", () => { saved[inp.id] = input.value; redrawSoon(); });
    label.appendChild(input);
    box.appendChild(label);
  });
}

function applyPlyDefaults() {
  const d = PLY_DEFAULTS_MM[$("ply").value];
  const inch = $("unit").value === "in";
  $("crease").value = inch ? +(d.crease / 25.4).toFixed(3) : d.crease;
  $("bwadd").value = inch ? +(d.bwadd / 25.4).toFixed(3) : d.bwadd;
}

function applyTypeVisibility(type) {
  const rsc = type === "rsc";
  // RSC-only controls: glue flap, slot width, creasing / board width allowances
  document.querySelectorAll(".rsc-only").forEach((el) => { el.hidden = !rsc; });
}

const KEYLINE_CATEGORY_ORDER = ["RSC", "Pizza", "Chicken Box", "Slotted Boxes", "Telescopic Boxes", "Flower", "Tray", "Apparel", "Envelopes", "Other"];
const FREE_KEYLINE_CATEGORIES = new Set(["RSC", "Pizza", "Chicken Box"]);
const LOCKED_KEYLINES = {};
const keylineThumbnailCache = new Map();
let keylinePickerGeneration = 0;
let activeKeylineCategory = "RSC";

function createPremiumBadge() {
  const badge = document.createElement("span");
  badge.className = "keyline-premium-badge";
  badge.setAttribute("role", "img");
  badge.setAttribute("aria-label", "Premium");

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2 5.5 5.3 8 8 3.5 10.7 8 14 5.5l-1.2 7H3.2L2 5.5ZM3.2 14h9.6");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-width", "1.5");
  icon.appendChild(path);
  badge.append(icon);
  return badge;
}

function keylineCategoryFor(id) {
  if (id === "rsc") return "RSC";
  const def = KEYLINES[id] || LOCKED_KEYLINES[id] || {};
  if (typeof def.category === "string" && def.category.trim().toLowerCase() === "telescopic boxes") {
    return "Telescopic Boxes";
  }
  if (/fefco/.test(`${id} ${String(def.name || "")}`.toLowerCase())) return "Slotted Boxes";
  if (typeof def.category === "string" && def.category.trim()) {
    const custom = def.category.trim();
    if (["flower box", "sea flow", "sea freight"].includes(custom.toLowerCase())) {
      return "Flower";
    }
    if (custom.toLowerCase() === "epz") return "Apparel";
    const known = KEYLINE_CATEGORY_ORDER.find((name) => name.toLowerCase() === custom.toLowerCase());
    return known || custom;
  }
  const key = String(id || "").toLowerCase();
  const text = `${key} ${String(def.name || "").toLowerCase()}`;
  if (/pizza/.test(text)) return "Pizza";
  if (/flower|pf1|f1|f2|zim|seafreight|sea freight|freight|seaflow|sea flow/.test(text)) {
    return "Flower";
  }
  if (/tray/.test(text)) return "Tray";
  if (/hanger/.test(text)) return "Apparel";
  return "Other";
}

function keylineCategoryLabel(category) {
  return category === "RSC" ? "RSC 0201" : category;
}

function keylineGroups() {
  const groups = new Map([["RSC", ["rsc"]]]);
  [...Object.keys(KEYLINES), ...Object.keys(LOCKED_KEYLINES)].forEach((id) => {
    const category = keylineCategoryFor(id);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(id);
  });
  const extra = [...groups.keys()].filter((name) => !KEYLINE_CATEGORY_ORDER.includes(name)).sort((a, b) => a.localeCompare(b));
  const order = [...KEYLINE_CATEGORY_ORDER.filter((name) => groups.has(name)), ...extra];
  return { groups, order };
}

function selectKeyline(id) {
  if (LOCKED_KEYLINES[id]) {
    requestPremiumUpgrade();
    return;
  }
  activeKeylineCategory = keylineCategoryFor(id);
  if ($("boxType").value !== id) {
    $("boxType").value = id;
    $("boxType").dispatchEvent(new Event("change", { bubbles: true }));
  } else {
    renderKeylinePicker();
  }
}

function requestPremiumUpgrade() {
  window.parent.postMessage(
    { type: "packstudio:upgrade" },
    window.location.origin,
  );
}

function keylineChoiceLabel(def, id) {
  const name = typeof def.name === "string" ? def.name : id;
  return name.match(/^(FEFCO\s+\d{4}(?:-\d+)?)/i)?.[1] || name;
}

function keylineThumbnailSvg(id, def) {
  if (keylineThumbnailCache.has(id)) return keylineThumbnailCache.get(id);

  const refValue = (field, fallback) => {
    const value = Number(def?.params?.[`ref${field}`]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  const params = {
    L: id === "rsc" ? RSC_DEFAULTS_MM.L : refValue("L", 300),
    W: id === "rsc" ? RSC_DEFAULTS_MM.W : refValue("W", 200),
    H: id === "rsc" ? RSC_DEFAULTS_MM.H : refValue("H", 150),
    unit: "mm",
    ply: 3,
    crease: 2,
    bwadd: 4,
    glue: 40,
    slot: 10,
    date: "",
    job: "",
    dims: false,
    prec: 1,
    color: "brown",
    type: id,
    inputs: {},
  };

  let model;
  const options = { dims: false, prec: 1, color: "brown", profile: null };
  if (id === "rsc") {
    const geometry = compute(params);
    if (geometry.error) throw new Error(geometry.error);
    model = buildModel(geometry, options);
  } else {
    model = buildKeylineModel(def, params, options);
  }

  const drawingItems = model.items.filter((item) =>
    ["FILL", "CUT", "CREASE"].includes(item.layer),
  );
  const thumbnailModel = finalizeModel(
    drawingItems,
    model.unit,
    model.size,
    model.th,
    model.artH,
    model.strokeScale,
  );
  thumbnailModel.size *= 6;
  const svg = toSVG(thumbnailModel, "preview");
  keylineThumbnailCache.set(id, svg);
  return svg;
}

function createLockedKeylinePreview() {
  const preview = document.createElement("span");
  preview.className = "keyline-choice-preview keyline-choice-preview-locked";
  preview.setAttribute("aria-hidden", "true");

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 120 72");
  icon.setAttribute("focusable", "false");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("d", "M34 19 60 8l26 11v35L60 65 34 54V19Zm0 0 26 12 26-12M60 31v34");
  shape.setAttribute("fill", "none");
  shape.setAttribute("stroke", "currentColor");
  shape.setAttribute("stroke-width", "2");
  icon.appendChild(shape);
  preview.append(icon);

  const label = document.createElement("span");
  label.className = "keyline-choice-preview-label";
  label.textContent = "Premium preview";
  preview.appendChild(label);
  return preview;
}

function createKeylinePreview(id, def, locked) {
  if (locked) return createLockedKeylinePreview();

  const preview = document.createElement("span");
  preview.className = "keyline-choice-preview keyline-choice-preview-pending";
  preview.setAttribute("aria-hidden", "true");
  const skeleton = document.createElement("span");
  skeleton.className = "keyline-preview-skeleton";
  preview.appendChild(skeleton);
  return preview;
}

function renderKeylinePreview(preview, id, def) {
  if (!preview.isConnected) return;

  const image = document.createElement("img");
  image.className = "keyline-choice-thumbnail";
  image.alt = "";
  image.width = 160;
  image.height = 96;
  image.loading = "lazy";

  try {
    const svg = keylineThumbnailSvg(id, def);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    preview.classList.remove("keyline-choice-preview-pending");
    preview.replaceChildren(image);
  } catch (error) {
    console.error(`Could not render a preview for keyline "${id}":`, error);
    preview.classList.add("keyline-choice-preview-unavailable");
    preview.classList.remove("keyline-choice-preview-pending");
    preview.textContent = "Preview unavailable";
  }
}

function scheduleKeylinePreviews(tasks, generation) {
  let index = 0;
  const finish = () => {
    if (generation === keylinePickerGeneration) {
      $("keylineChoices").removeAttribute("aria-busy");
    }
  };
  const renderNext = () => {
    if (generation !== keylinePickerGeneration) return;
    if (index >= tasks.length) {
      finish();
      return;
    }
    renderKeylinePreview(...tasks[index]);
    index += 1;
    if (index < tasks.length) {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(renderNext, { timeout: 200 });
      } else {
        window.setTimeout(renderNext, 32);
      }
    } else {
      finish();
    }
  };

  if (!tasks.length) {
    finish();
    return;
  }
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(renderNext, { timeout: 200 });
  } else {
    window.setTimeout(renderNext, 32);
  }
}

function renderKeylinePicker() {
  const tabs = $("keylineTabs");
  const choices = $("keylineChoices");
  if (!tabs || !choices) return;
  const generation = ++keylinePickerGeneration;

  const { groups, order } = keylineGroups();
  const selectedType = $("boxType").value || "rsc";
  if (!groups.has(activeKeylineCategory)) activeKeylineCategory = keylineCategoryFor(selectedType);
  if (!groups.has(activeKeylineCategory)) activeKeylineCategory = "RSC";
  choices.classList.toggle("keyline-choices-flower", activeKeylineCategory === "Flower");
  choices.classList.toggle("keyline-choices-slotted", activeKeylineCategory === "Slotted Boxes");
  choices.setAttribute("aria-busy", "true");

  tabs.replaceChildren();
  const tabButtons = [];
  order.forEach((category, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `keyline-tab-${index}`;
    button.className = "keyline-tab";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", "keylineChoices");
    button.setAttribute("aria-selected", String(category === activeKeylineCategory));
    button.tabIndex = category === activeKeylineCategory ? 0 : -1;
    if (FREE_KEYLINE_CATEGORIES.has(category)) {
      button.textContent = keylineCategoryLabel(category);
    } else {
      const label = document.createElement("span");
      label.className = "keyline-tab-label";
      label.textContent = keylineCategoryLabel(category);
      button.append(label, createPremiumBadge());
    }
    button.addEventListener("click", () => {
      activeKeylineCategory = category;
      renderKeylinePicker();
      $("keyline-tab-" + order.indexOf(category))?.focus();
    });
    button.addEventListener("keydown", (event) => {
      let next = -1;
      if (event.key === "ArrowRight") next = (index + 1) % order.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + order.length) % order.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = order.length - 1;
      if (next < 0) return;
      event.preventDefault();
      tabButtons[next].focus();
      tabButtons[next].click();
    });
    tabButtons.push(button);
    tabs.appendChild(button);
  });

  choices.replaceChildren();
  choices.setAttribute("aria-labelledby", `keyline-tab-${order.indexOf(activeKeylineCategory)}`);
  const ids = groups.get(activeKeylineCategory) || [];

  const heading = document.createElement("p");
  heading.className = "keyline-choice-heading";
  heading.textContent = `${keylineCategoryLabel(activeKeylineCategory)} keylines`;
  choices.appendChild(heading);
  const previewTasks = [];
  ids.forEach((id) => {
    const def = id === "rsc"
      ? { id, name: "RSC" }
      : KEYLINES[id] || LOCKED_KEYLINES[id];
    if (!def) return;
    const locked = Boolean(LOCKED_KEYLINES[id]);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "keyline-choice";
    button.setAttribute("aria-pressed", String(id === selectedType));
    if (locked) {
      button.classList.add("keyline-choice-locked");
      button.setAttribute("aria-label", `${def.name || id}, Premium keyline`);
    }

    const preview = createKeylinePreview(id, def, locked);
    button.appendChild(preview);
    if (!locked) previewTasks.push([preview, id, def]);
    const label = document.createElement("span");
    label.className = "keyline-choice-label";
    const name = document.createElement("span");
    name.className = "keyline-choice-name";
    name.textContent = keylineChoiceLabel(def, id);
    label.appendChild(name);
    if (locked) label.appendChild(createPremiumBadge());
    button.appendChild(label);
    button.addEventListener("click", () => selectKeyline(id));
    choices.appendChild(button);
  });
  previewTasks.sort(
    ([, leftId], [, rightId]) =>
      Number(rightId === selectedType) - Number(leftId === selectedType),
  );
  scheduleKeylinePreviews(previewTasks, generation);
  hideKeylineLoading();
}

function hideKeylineLoading() {
  const loader = $("keylineLoading");
  if (loader) loader.remove();
}

function hideEngineLoading() {
  hideKeylineLoading();
  const loader = $("previewLoading");
  if (loader) loader.remove();
  $("preview").removeAttribute("aria-busy");
}

function showError(msg) {
  hideEngineLoading();
  const err = $("error");
  err.textContent = msg;
  err.hidden = false;
  err.style.display = "block";
  $("preview").innerHTML = "";
  const carton3DViewer = $("carton3dViewer");
  if (carton3DViewer) carton3DViewer.hidden = true;
  cancelCarton3DFoldAnimation();
  const carton3DOpen = $("carton3dOpen");
  if (carton3DOpen) {
    carton3DOpen.hidden = false;
    carton3DOpen.disabled = true;
    carton3DOpen.setAttribute("aria-expanded", "false");
  }
  current = null;
}

// Size fields (L, W, H, glue flap, slot width, keyline inputs such as the notch) redraw the preview
// after a pause in typing. Waiting ~0.35 s means typing "1040" redraws once, not four times,
// and half-typed values like "1" or "10" are never drawn.
/* ---------- Preview viewport: zoom, move, fit ----------
   The preview is a window onto the drawing. We change the SVG's viewBox (so it stays sharp at any zoom)
   and tell the CSS the current scale (--s, screen pixels per drawing unit) so line widths stay constant on screen.
   "auto" means: re-fit to the window whenever the drawing is redrawn. Once you zoom or move it, your view is kept
   while you edit numbers; Fit, double-click, a new box type or a unit change go back to auto. Downloads always
   contain the whole drawing, whatever the view. */
const view = { auto: true, s: 1, cx: 0, cy: 0 };
const MAX_ZOOM_OVER_FIT = 120;
const carton3DView = { yaw: -0.7, pitch: 0.55, zoom: 1, progress: 1, drag: null, animationFrame: null, keylineType: null };
const GRID_NS = "http://www.w3.org/2000/svg";

// the drawing area is the inside of the preview box (without its border)
function stage() {
  const el = $("preview");
  const r = el.getBoundingClientRect();
  return { w: el.clientWidth, h: el.clientHeight, left: r.left + el.clientLeft, top: r.top + el.clientTop };
}
function fitScale() {
  const { w, h } = stage();
  const b = current.model.box;
  return 0.97 * Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
}
function actualScale() { return $("unit").value === "in" ? 96 : 96 / 25.4; } // CSS px per drawing unit at 100%
function fitView() {
  const b = current.model.box;
  view.s = fitScale();
  view.cx = (b.minX + b.maxX) / 2;
  view.cy = (b.minY + b.maxY) / 2;
  view.auto = true;
}
function applyView() {
  const svg = $("preview").querySelector("svg");
  if (!svg || !current) return;
  const { w, h } = stage();
  if (w < 2 || h < 2) return;
  if (view.auto) fitView();
  const vw = w / view.s, vh = h / view.s;
  svg.setAttribute("viewBox", `${view.cx - vw / 2} ${view.cy - vh / 2} ${vw} ${vh}`);
  svg.style.setProperty("--s", String(view.s));
  updateGrid(svg, vw, vh);
  $("zoomPct").textContent = Math.round((view.s / actualScale()) * 100) + "%";
}
function adjustCarton3DZoom(factor) {
  carton3DView.zoom = Math.max(0.5, Math.min(3, carton3DView.zoom * factor));
  renderCarton3D();
}
function cancelCarton3DFoldAnimation() {
  if (carton3DView.animationFrame !== null) {
    cancelAnimationFrame(carton3DView.animationFrame);
    carton3DView.animationFrame = null;
  }
}
function animateCartonFold() {
  cancelCarton3DFoldAnimation();
  carton3DView.keylineType = readParams().type;
  carton3DView.progress = 0;
  renderCarton3D();
  if ($("carton3dReplay").disabled) return;
  const startedAt = performance.now();
  const duration = 2200;
  const step = (now) => {
    carton3DView.progress = Math.min(1, (now - startedAt) / duration);
    renderCarton3D();
    if (carton3DView.progress < 1) carton3DView.animationFrame = requestAnimationFrame(step);
    else carton3DView.animationFrame = null;
  };
  carton3DView.animationFrame = requestAnimationFrame(step);
}
function foldValue(expression, env, unitFactor, label) {
  const value = typeof expression === "number" ? expression : evalExpr(expression, env);
  if (!Number.isFinite(value)) throw new Error(`Invalid ${label} in fold metadata.`);
  return value * unitFactor;
}
function foldingEnvironment(params, definition, unitFactor) {
  const env = {
    L: params.L / unitFactor,
    W: params.W / unitFactor,
    H: params.H / unitFactor,
    pi: Math.PI,
  };
  (definition.inputs || []).forEach((input) => {
    const raw = params.inputs && params.inputs[input.id] !== undefined
      ? params.inputs[input.id]
      : input.default * unitFactor;
    env[input.id] = raw / unitFactor;
  });
  Object.keys(definition.params || {}).forEach((name) => {
    const expression = definition.params[name];
    env[name] = typeof expression === "number" ? expression : evalExpr(expression, env);
  });
  return env;
}
function hasCartonFoldRule(type) {
  if (type === "rsc") return true;
  const definition = KEYLINES[type];
  return !!definition && !!definition.folding &&
    ["slotted-box", "panel-network"].includes(definition.folding.type);
}
function cartonPanelNetworkPanels(folding, env, unitFactor) {
  const definitions = folding.panels;
  if (!Array.isArray(definitions) || definitions.length < 2) {
    throw new Error("Panel-network fold metadata needs at least two panels.");
  }
  const byId = new Map();
  definitions.forEach((definition) => {
    if (!definition || typeof definition.id !== "string" || !definition.id || byId.has(definition.id)) {
      throw new Error("Panel-network fold metadata has a missing or duplicate panel id.");
    }
    byId.set(definition.id, definition);
  });
  if (typeof folding.basePanel !== "string" || !byId.has(folding.basePanel)) {
    throw new Error("Panel-network fold metadata must identify an existing base panel.");
  }

  const panels = definitions.map((definition, index) => {
    if (!Array.isArray(definition.points) || definition.points.length < 3) {
      throw new Error(`Fold panel "${definition.id}" needs at least three points.`);
    }
    const points = definition.points.map((point, pointIndex) => {
      if (!Array.isArray(point) || point.length !== 2) {
        throw new Error(`Fold panel "${definition.id}" has an invalid point ${pointIndex + 1}.`);
      }
      return [
        foldValue(point[0], env, unitFactor, `panel "${definition.id}" x coordinate`),
        0,
        -foldValue(point[1], env, unitFactor, `panel "${definition.id}" y coordinate`),
      ];
    });
    const isBase = definition.id === folding.basePanel;
    const parentId = definition.parent;
    if (isBase ? parentId !== undefined && parentId !== null : typeof parentId !== "string" || !byId.has(parentId)) {
      throw new Error(`Fold panel "${definition.id}" has an invalid parent.`);
    }
    const hingeDefinition = definition.hinge;
    if (isBase ? hingeDefinition !== undefined : !Array.isArray(hingeDefinition) || hingeDefinition.length !== 2) {
      throw new Error(`Fold panel "${definition.id}" has an invalid hinge.`);
    }
    const hinge = isBase ? null : hingeDefinition.map((point, pointIndex) => {
      if (!Array.isArray(point) || point.length !== 2) {
        throw new Error(`Fold panel "${definition.id}" has an invalid hinge point ${pointIndex + 1}.`);
      }
      return [
        foldValue(point[0], env, unitFactor, `panel "${definition.id}" hinge x coordinate`),
        0,
        -foldValue(point[1], env, unitFactor, `panel "${definition.id}" hinge y coordinate`),
      ];
    });
    if (hinge && Math.hypot(
      hinge[1][0] - hinge[0][0],
      hinge[1][1] - hinge[0][1],
      hinge[1][2] - hinge[0][2],
    ) < 1e-8) {
      throw new Error(`Fold panel "${definition.id}" has a zero-length hinge.`);
    }
    const order = isBase
      ? 0
      : foldValue(definition.order === undefined ? index : definition.order, env, 1, `panel "${definition.id}" fold order`);
    if (!isBase && typeof definition.angle !== "number" && typeof definition.angle !== "string") {
      throw new Error(`Fold panel "${definition.id}" needs an angle.`);
    }
    const angle = isBase
      ? 0
      : foldValue(definition.angle, env, 1, `panel "${definition.id}" fold angle`);
    const foldDepth = !isBase && ["top-flap", "bottom-flap"].includes(definition.kind)
      ? definition.foldDepth === undefined
        ? Math.max(...points.map((point) => Math.abs(
          (hinge[1][2] - hinge[0][2]) * (point[0] - hinge[0][0]) -
          (hinge[1][0] - hinge[0][0]) * (point[2] - hinge[0][2]),
        ))) / Math.hypot(hinge[1][0] - hinge[0][0], hinge[1][2] - hinge[0][2])
        : foldValue(definition.foldDepth, env, unitFactor, `panel "${definition.id}" fold depth`)
      : 0;
    if (!Number.isFinite(order) || order < 0 || (!isBase && (!Number.isFinite(angle) || angle === 0))) {
      throw new Error(`Fold panel "${definition.id}" needs a non-negative order and non-zero angle.`);
    }
    if (!Number.isFinite(foldDepth) || foldDepth < 0) {
      throw new Error(`Fold panel "${definition.id}" has an invalid fold depth.`);
    }
    return {
      id: definition.id,
      kind: definition.kind || "panel",
      index,
      points,
      parentId: isBase ? null : parentId,
      hinge,
      angle,
      order,
      foldDepth,
      start: 0,
      end: 1,
    };
  });
  const panelById = new Map(panels.map((panel) => [panel.id, panel]));
  const base = panelById.get(folding.basePanel);
  if (base.parentId !== null) throw new Error("The base fold panel cannot have a parent.");
  const visiting = new Set();
  const visited = new Set();
  const visit = (panel) => {
    if (visiting.has(panel.id)) throw new Error(`Fold panel hierarchy contains a cycle at "${panel.id}".`);
    if (visited.has(panel.id)) return;
    visiting.add(panel.id);
    if (panel.parentId !== null) {
      const parent = panelById.get(panel.parentId);
      visit(parent);
    }
    visiting.delete(panel.id);
    visited.add(panel.id);
  };
  panels.forEach(visit);
  if (visited.size !== panels.length) throw new Error("Every fold panel must connect to the base panel.");
  panels.forEach((panel) => {
    panel.parent = panel.parentId === null ? null : panelById.get(panel.parentId);
    delete panel.parentId;
  });

  const foldable = panels.filter((panel) => panel.hinge);
  if (foldable.length === 0) throw new Error("Panel-network fold metadata has no fold hinges.");
  const flapKind = (panel) => ["top-flap", "bottom-flap"].includes(panel.kind);
  foldable.sort((a, b) =>
    Number(flapKind(a)) - Number(flapKind(b)) ||
    (flapKind(a) ? a.foldDepth - b.foldDepth : a.order - b.order) ||
    a.order - b.order ||
    a.index - b.index);
  const stageGroups = [];
  foldable.forEach((panel) => {
    const previous = stageGroups[stageGroups.length - 1];
    const sameStage = previous &&
      flapKind(previous[0]) === flapKind(panel) &&
      (flapKind(panel)
        ? Math.abs(previous[0].foldDepth - panel.foldDepth) < 1e-8
        : previous[0].order === panel.order);
    if (sameStage) previous.push(panel);
    else stageGroups.push([panel]);
  });
  const stageForPanel = new Map();
  stageGroups.forEach((group, stageIndex) => {
    group.forEach((panel) => stageForPanel.set(panel.id, stageIndex));
  });
  foldable.forEach((panel) => {
    if (panel.parent && panel.parent.hinge && stageForPanel.get(panel.parent.id) >= stageForPanel.get(panel.id)) {
      throw new Error(`Fold panel "${panel.id}" must fold after its parent.`);
    }
  });
  const step = 0.95 / stageGroups.length;
  stageGroups.forEach((group, stageIndex) => {
    group.forEach((panel) => {
      panel.start = 0.04 + step * stageIndex;
      panel.end = panel.start + step;
    });
  });
  return panels;
}
function cartonFoldConfig(params) {
  if (params.type === "rsc") {
    const geometry = compute(params);
    if (geometry.error) return null;
    return {
      wallWidths: [geometry.L, geometry.W, geometry.L, geometry.W],
      wallHeight: geometry.H,
      topFlapDepths: [geometry.F, geometry.F, geometry.F, geometry.F],
      bottomFlapDepths: [geometry.F, geometry.F, geometry.F, geometry.F],
      glueFlapWidth: geometry.G,
      glueTrim: Math.max(0, geometry.cut[0][1] - geometry.F),
      slotGap: geometry.s,
    };
  }

  const definition = KEYLINES[params.type];
  if (!definition) return null;
  const folding = definition && definition.folding;
  if (!folding) return null;

  const unitFactor = definition.units === "any" ? 1 : params.unit === "in" ? 1 / 25.4 : 1;
  const env = foldingEnvironment(params, definition, unitFactor);
  if (folding.type === "panel-network") {
    return { panels: cartonPanelNetworkPanels(folding, env, unitFactor) };
  }
  if (folding.type !== "slotted-box") return null;

  const wallWidths = (folding.wallWidths || []).map((value, index) =>
    foldValue(value, env, unitFactor, `wall ${index + 1} width`));
  const topFlapDepths = (folding.topFlapDepths || []).map((value, index) =>
    foldValue(value, env, unitFactor, `top flap ${index + 1} depth`));
  const bottomFlapDepths = (folding.bottomFlapDepths || []).map((value, index) =>
    foldValue(value, env, unitFactor, `bottom flap ${index + 1} depth`));
  const wallHeight = foldValue(folding.wallHeight, env, unitFactor, "wall height");
  const glueFlapWidth = folding.glueFlapWidth === undefined
    ? 0
    : foldValue(folding.glueFlapWidth, env, unitFactor, "glue flap width");
  const slotGap = folding.slotGap === undefined
    ? 0
    : foldValue(folding.slotGap, env, unitFactor, "slot gap");
  if (
    wallWidths.length !== 4 ||
    topFlapDepths.length !== wallWidths.length ||
    bottomFlapDepths.length !== wallWidths.length ||
    ![...wallWidths, wallHeight, ...topFlapDepths, ...bottomFlapDepths].every((value) => value > 0) ||
    glueFlapWidth < 0 ||
    slotGap < 0
  ) {
    throw new Error(`Keyline "${params.type}" has incomplete fold metadata.`);
  }
  return { wallWidths, wallHeight, topFlapDepths, bottomFlapDepths, glueFlapWidth, slotGap };
}
function cartonFoldPanels(params) {
  const config = cartonFoldConfig(params);
  if (!config) return null;
  if (Array.isArray(config.panels)) return config;
  const panels = [];
  const flapPanels = [];
  const height = config.wallHeight;
  const netPoint = (x, y) => [x, 0, height - y];
  const assignFoldWindows = (sequence, start, end) => {
    const step = (end - start) / sequence.length;
    sequence.forEach((panel, index) => {
      panel.start = start + step * index;
      panel.end = start + step * (index + 1);
    });
  };
  const addPanel = (panel) => {
    panels.push(panel);
    return panel;
  };

  const walls = [];
  let x = 0;
  config.wallWidths.forEach((width, index) => {
    const xEnd = x + width;
    const wall = addPanel({
      id: `wall-${index + 1}`,
      kind: "wall",
      index,
      creasePosition: x,
      points: [
        netPoint(x, 0),
        netPoint(xEnd, 0),
        netPoint(xEnd, height),
        netPoint(x, height),
      ],
      parent: index === 0 ? null : walls[index - 1],
      hinge: index === 0 ? null : [netPoint(x, height), netPoint(x, 0)],
      angle: index === 0 ? 0 : Math.PI / 2,
      start: 0,
      end: 1,
    });
    walls.push(wall);

    const inset = config.slotGap / 2;
    const flapStart = x + (index === 0 ? 0 : inset);
    const flapEnd = xEnd - (index === config.wallWidths.length - 1 ? 0 : inset);
    if (flapEnd <= flapStart) throw new Error("Fold metadata leaves no room for a flap.");
    const topDepth = config.topFlapDepths[index];
    const bottomDepth = config.bottomFlapDepths[index];
    flapPanels.push(addPanel({
      id: `top-flap-${index + 1}`,
      kind: "top-flap",
      index,
      creasePosition: (flapStart + flapEnd) / 2,
      foldDepth: topDepth,
      points: [
        netPoint(flapStart, 0),
        netPoint(flapEnd, 0),
        netPoint(flapEnd, -topDepth),
        netPoint(flapStart, -topDepth),
      ],
      parent: wall,
      hinge: [netPoint(flapStart, 0), netPoint(flapEnd, 0)],
      angle: -Math.PI / 2,
      start: 0,
      end: 1,
    }));
    flapPanels.push(addPanel({
      id: `bottom-flap-${index + 1}`,
      kind: "bottom-flap",
      index,
      creasePosition: (flapStart + flapEnd) / 2,
      foldDepth: bottomDepth,
      points: [
        netPoint(flapStart, height),
        netPoint(flapEnd, height),
        netPoint(flapEnd, height + bottomDepth),
        netPoint(flapStart, height + bottomDepth),
      ],
      parent: wall,
      hinge: [netPoint(flapStart, height), netPoint(flapEnd, height)],
      angle: Math.PI / 2,
      start: 0,
      end: 1,
    }));
    x = xEnd;
  });

  let glueFlap = null;
  if (config.glueFlapWidth > 0) {
    const trim = Math.min(config.glueTrim || 0, config.glueFlapWidth / 2, height / 4);
    glueFlap = addPanel({
      id: "glue-flap",
      kind: "glue-flap",
      index: 0,
      creasePosition: 0,
      points: [
        netPoint(-config.glueFlapWidth, trim),
        netPoint(-config.glueFlapWidth + trim, 0),
        netPoint(0, 0),
        netPoint(0, height),
        netPoint(-config.glueFlapWidth + trim, height),
        netPoint(-config.glueFlapWidth, height - trim),
      ],
      parent: walls[0],
      hinge: [netPoint(0, height), netPoint(0, 0)],
      angle: -Math.PI / 2,
      start: 0,
      end: 1,
    });
  }

  const netCenter = x / 2;
  const creaseOrder = (a, b) =>
    Math.abs(a.creasePosition - netCenter) - Math.abs(b.creasePosition - netCenter) ||
    a.creasePosition - b.creasePosition;
  const wallFolds = walls.filter((wall) => wall.hinge);
  if (glueFlap) wallFolds.push(glueFlap);
  wallFolds.sort((a, b) =>
    Number(a.kind === "glue-flap") - Number(b.kind === "glue-flap") ||
    a.index - b.index ||
    creaseOrder(a, b));
  assignFoldWindows(wallFolds, 0.04, 0.35);

  flapPanels.sort((a, b) =>
    a.foldDepth - b.foldDepth ||
    creaseOrder(a, b) ||
    a.index - b.index ||
    (a.kind === b.kind ? 0 : a.kind === "top-flap" ? -1 : 1));
  assignFoldWindows(flapPanels, 0.35, 0.99);
  return { config, panels };
}
function rotateAroundHinge(point, hinge, angle) {
  const [a, b] = hinge;
  const axis = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const axisLength = Math.hypot(axis[0], axis[1], axis[2]);
  if (axisLength < 1e-8 || Math.abs(angle) < 1e-8) return point;
  const u = axis.map((value) => value / axisLength);
  const v = [point[0] - a[0], point[1] - a[1], point[2] - a[2]];
  const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return [
    a[0] + v[0] * cosine + cross[0] * sine + u[0] * dot * (1 - cosine),
    a[1] + v[1] * cosine + cross[1] * sine + u[1] * dot * (1 - cosine),
    a[2] + v[2] * cosine + cross[2] * sine + u[2] * dot * (1 - cosine),
  ];
}
function transformFoldPoint(panel, point, progress) {
  let result = point;
  for (let currentPanel = panel; currentPanel; currentPanel = currentPanel.parent) {
    if (!currentPanel.hinge) continue;
    const t = Math.max(0, Math.min(1, (progress - currentPanel.start) / (currentPanel.end - currentPanel.start)));
    const eased = t * t * (3 - 2 * t);
    result = rotateAroundHinge(result, currentPanel.hinge, currentPanel.angle * eased);
  }
  return result;
}
function renderCarton3DMessage(message, controlsEnabled) {
  const svg = $("carton3dScene");
  const label = document.createElementNS(GRID_NS, "text");
  label.setAttribute("x", "140");
  label.setAttribute("y", "75");
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("fill", "#64748b");
  label.setAttribute("font-size", "11");
  label.textContent = message;
  svg.replaceChildren(label);
  ["carton3dReplay", "carton3dRotateLeft", "carton3dRotateRight", "carton3dZoomOut", "carton3dZoomIn"].forEach((id) => {
    $(id).disabled = !controlsEnabled;
  });
}
function renderCarton3D() {
  const viewer = $("carton3dViewer");
  if (!viewer || viewer.hidden || !current) return;

  const p = readParams();
  const modelChanged = carton3DView.keylineType !== p.type;
  carton3DView.keylineType = p.type;
  if (modelChanged) {
    animateCartonFold();
    return;
  }

  let scene;
  try {
    scene = cartonFoldPanels(p);
  } catch (error) {
    console.error("Could not build the 3D fold view:", error);
    renderCarton3DMessage(`Fold data error: ${error.message}`, false);
    return;
  }
  if (!scene) {
    $("carton3dScene").setAttribute("aria-label", `Fold animation is not configured for ${p.type}.`);
    $("carton3dDimensions").textContent = "Exact folding rules unavailable";
    renderCarton3DMessage("Exact folding rules are not configured for this keyline", false);
    return;
  }
  $("carton3dDimensions").textContent = `${fmt(p.L, p.unit)} × ${fmt(p.W, p.unit)} × ${fmt(p.H, p.unit)} ${p.unit}`;
  renderCarton3DMessage("", true);

  const cosYaw = Math.cos(carton3DView.yaw), sinYaw = Math.sin(carton3DView.yaw);
  const cosPitch = Math.cos(carton3DView.pitch), sinPitch = Math.sin(carton3DView.pitch);
  const project = ([x, y, z]) => {
    const rotatedX = x * cosYaw - y * sinYaw;
    const rotatedY = x * sinYaw + y * cosYaw;
    return {
      x: rotatedX,
      y: -(z * cosPitch + rotatedY * sinPitch),
      depth: -rotatedY * cosPitch + z * sinPitch,
    };
  };
  const flatPoints = scene.panels.flatMap((panel) => panel.points.map(project));
  const fitScale = (points) => {
    const minX = Math.min(...points.map((point) => point.x));
    const maxX = Math.max(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const maxY = Math.max(...points.map((point) => point.y));
    return Math.min(230 / Math.max(maxX - minX, 1), 112 / Math.max(maxY - minY, 1));
  };
  const flatScale = fitScale(flatPoints);
  const flapDepths = scene.panels
    .filter((panel) => Number.isFinite(panel.foldDepth))
    .map((panel) => panel.foldDepth);
  const shortestFlap = Math.min(...flapDepths);
  const flapDepthRange = Math.max(...flapDepths) - shortestFlap;
  const faces = scene.panels.map((panel) => {
    const foldT = Math.max(0, Math.min(1,
      (carton3DView.progress - panel.start) / (panel.end - panel.start)));
    const foldEase = foldT * foldT * (3 - 2 * foldT);
    const flapLayerOffset = Number.isFinite(panel.foldDepth) && flapDepthRange > 0
      ? ((panel.foldDepth - shortestFlap) / flapDepthRange) * 3 * foldEase
      : 0;
    const outwardDirection = panel.kind === "top-flap" ? 1 : panel.kind === "bottom-flap" ? -1 : 0;
    const projected = panel.points.map((point) => {
      const foldedPoint = [...transformFoldPoint(panel, point, carton3DView.progress)];
      foldedPoint[2] += flapLayerOffset * outwardDirection;
      return project(foldedPoint);
    });
    return {
      panel,
      points: projected,
      depth: projected.reduce((sum, point) => sum + point.depth, 0) / projected.length,
    };
  }).sort((a, b) => a.depth - b.depth);
  let orderedFaces = faces;
  if (carton3DView.progress >= 1) {
    const outerFlapKind = carton3DView.pitch >= 0 ? "top-flap" : "bottom-flap";
    const outerFlaps = faces
      .filter((face) => face.panel.kind === outerFlapKind)
      .sort((a, b) => a.panel.foldDepth - b.panel.foldDepth || a.depth - b.depth);
    if (outerFlaps.length) {
      orderedFaces = [
        ...faces.filter((face) => face.panel.kind !== outerFlapKind),
        ...outerFlaps,
      ];
    }
  }
  const finalPoints = scene.panels.flatMap((panel) =>
    panel.points.map((point) => project(transformFoldPoint(panel, point, 1))));
  const currentPoints = faces.flatMap((face) => face.points);
  const targetScale = flatScale + (fitScale(finalPoints) - flatScale) *
    carton3DView.progress * carton3DView.progress * (3 - 2 * carton3DView.progress);
  const scale = Math.min(fitScale(currentPoints), targetScale) * carton3DView.zoom;
  const palette = p.color === "white"
    ? { walls: ["#e2e8f0", "#cbd5e1", "#f1f5f9", "#dbe4ec"], top: "#f8fafc", bottom: "#cbd5e1", glue: "#dbe4ec", edge: "#64748b" }
    : { walls: ["#d5ad81", "#bc8e5e", "#d5ad81", "#bc8e5e"], top: "#f2d5b0", bottom: "#c29769", glue: "#c59462", edge: "#705139" };
  const minX = Math.min(...currentPoints.map((point) => point.x));
  const maxX = Math.max(...currentPoints.map((point) => point.x));
  const minY = Math.min(...currentPoints.map((point) => point.y));
  const maxY = Math.max(...currentPoints.map((point) => point.y));
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  const svg = $("carton3dScene");
  const polygons = orderedFaces.map((face) => {
    const element = document.createElementNS(GRID_NS, "polygon");
    element.setAttribute("data-fold-panel", face.panel.id);
    element.setAttribute("points", face.points.map((point) =>
      `${140 + (point.x - centerX) * scale},${75 + (point.y - centerY) * scale}`).join(" "));
    const color = face.panel.kind === "wall"
      ? palette.walls[face.panel.index % palette.walls.length]
      : face.panel.kind === "top-flap" ? palette.top
        : face.panel.kind === "bottom-flap" ? palette.bottom
          : face.panel.kind === "glue-flap" ? palette.glue
            : palette.top;
    element.setAttribute("fill", color);
    element.setAttribute("stroke", palette.edge);
    element.setAttribute("stroke-width", "1.1");
    element.setAttribute("stroke-linejoin", "round");
    return element;
  });
  svg.setAttribute("aria-label", `Animated ${p.type} carton, ${fmt(p.L, p.unit)} by ${fmt(p.W, p.unit)} by ${fmt(p.H, p.unit)} ${p.unit}. Drag to rotate; use the mouse wheel or controls to zoom.`);
  svg.replaceChildren(...polygons);
  $("carton3dZoomLevel").textContent = `${Math.round(carton3DView.zoom * 100)}%`;
}
function setPreview(markup) {
  $("preview").innerHTML = markup;
  const svg = $("preview").querySelector("svg");
  if (svg) {
    const defs = document.createElementNS(GRID_NS, "defs");
    const pattern = document.createElementNS(GRID_NS, "pattern");
    pattern.id = "keyline-grid-pattern";
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    const gridPath = document.createElementNS(GRID_NS, "path");
    gridPath.id = "keyline-grid-path";
    gridPath.setAttribute("fill", "none"); gridPath.setAttribute("stroke", "#94a3b8");
    gridPath.setAttribute("stroke-opacity", ".5"); pattern.appendChild(gridPath); defs.appendChild(pattern);
    svg.insertBefore(defs, svg.firstChild);
    const grid = document.createElementNS(GRID_NS, "rect");
    grid.id = "keyline-grid"; grid.setAttribute("pointer-events", "none");
    grid.setAttribute("fill", "url(#keyline-grid-pattern)"); svg.insertBefore(grid, defs.nextSibling);
  }
  applyView();
  renderCarton3D();
}
function gridStep() {
  const value = parseFloat($("gridSpacing").value);
  return Number.isFinite(value) && value >= 0.01 ? value : ($("unit").value === "in" ? 10 / 25.4 : 10);
}
function updateGrid(svg, width, height) {
  const grid = svg.querySelector("#keyline-grid"), pattern = svg.querySelector("#keyline-grid-pattern");
  const path = svg.querySelector("#keyline-grid-path");
  if (!grid || !pattern || !path) return;
  const step = gridStep(), sw = 0.65 / view.s;
  pattern.setAttribute("width", step); pattern.setAttribute("height", step);
  path.setAttribute("d", `M ${step} 0 H 0 V ${step}`); path.setAttribute("stroke-width", sw);
  grid.setAttribute("x", view.cx - width / 2); grid.setAttribute("y", view.cy - height / 2);
  grid.setAttribute("width", width); grid.setAttribute("height", height);
  grid.style.display = $("showGrid").checked ? "block" : "none";
}
function pointAt(e) {
  const svg = $("preview").querySelector("svg"), p = svg.createSVGPoint();
  p.x = e.clientX; p.y = e.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}
function translatedItem(source, target, dx, dy) {
  if (source.t === "line") { target.x1 = source.x1 + dx; target.y1 = source.y1 + dy; target.x2 = source.x2 + dx; target.y2 = source.y2 + dy; }
  else if (source.t === "text") { target.x = source.x + dx; target.y = source.y + dy; }
  else if (source.t === "poly") target.pts = source.pts.map(([x, y]) => [x + dx, y + dy]);
  else if (source.t === "path") target.segs = source.segs.map((seg) => seg[0] === "Z" ? seg.slice() : [seg[0], ...seg.slice(1).flatMap((v, i, a) => i % 2 === 0 ? [v + dx, a[i + 1] + dy] : [])]);
}
// zoom by `factor`, keeping the point under (px, py) (container pixels; default centre) where it is
function zoomAt(factor, px, py) {
  if (!current) return;
  const { w, h } = stage();
  if (px === undefined) { px = w / 2; py = h / 2; }
  const f = fitScale();
  const s2 = Math.min(Math.max(view.s * factor, f * 0.2), f * MAX_ZOOM_OVER_FIT);
  const wx = view.cx + (px - w / 2) / view.s, wy = view.cy + (py - h / 2) / view.s;
  view.s = s2;
  view.cx = wx - (px - w / 2) / s2;
  view.cy = wy - (py - h / 2) / s2;
  view.auto = false;
  applyView();
}
function panBy(dx, dy) {
  if (!current) return;
  view.cx -= dx / view.s;
  view.cy -= dy / view.s;
  view.auto = false;
  applyView();
}
function goFit() { if (current) { fitView(); applyView(); } }
function goActual() { if (current) { view.s = actualScale(); view.auto = false; applyView(); } }

const pv = $("preview");
const pointers = new Map();
let pinch = null;
let dimensionDrag = null;
pv.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  const target = e.target.closest?.("[data-item-index]");
  if (target && current) {
    const item = current.model.items[Number(target.getAttribute("data-item-index"))];
    if (item && item.layer === "DIM") {
      const group = item.dimGroup;
      const grouped = group === undefined ? [item] : current.model.items.filter((candidate) => candidate.dimGroup === group);
      const p = pointAt(e);
      dimensionDrag = { start: p,
        items: grouped.map((candidate) => ({ index: current.model.items.indexOf(candidate), source: JSON.parse(JSON.stringify(candidate)) })) };
      try { pv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
      pv.focus({ preventScroll: true });
      e.preventDefault();
      return;
    }
  }
  try { pv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = null;
  pv.focus({ preventScroll: true });
});
pv.addEventListener("pointermove", (e) => {
  if (dimensionDrag) {
    const p = pointAt(e);
    const dx = p.x - dimensionDrag.start.x, dy = p.y - dimensionDrag.start.y;
    dimensionDrag.items.forEach(({ index, source }) => translatedItem(source, current.model.items[index], dx, dy));
    const m = current.model;
    current.model = finalizeModel(m.items, m.unit, m.size, m.th, m.artH, m.strokeScale);
    view.auto = false;
    setPreview(toSVG(current.model, "preview"));
    return;
  }
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const cur = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, cur);
  if (pointers.size === 1) {
    panBy(cur.x - prev.x, cur.y - prev.y);
  } else if (pointers.size === 2) { // two fingers: pinch to zoom, drag to move
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (pinch) {
      const r = stage();
      zoomAt(d / pinch.d, mx - r.left, my - r.top);
      panBy(mx - pinch.x, my - pinch.y);
    }
    pinch = { d, x: mx, y: my };
  }
});
const endPointer = (e) => {
  pointers.delete(e.pointerId); pinch = null;
  dimensionDrag = null;
};
pv.addEventListener("pointerup", endPointer);
pv.addEventListener("pointercancel", endPointer);
pv.addEventListener("wheel", (e) => {
  e.preventDefault(); // zoom the drawing instead of scrolling the page
  const r = stage();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
pv.addEventListener("dblclick", goFit);
pv.addEventListener("keydown", (e) => {
  const step = 60;
  const keys = {
    "+": () => zoomAt(1.25), "=": () => zoomAt(1.25), "-": () => zoomAt(0.8), "_": () => zoomAt(0.8),
    "0": goFit, "1": goActual,
    ArrowLeft: () => panBy(step, 0), ArrowRight: () => panBy(-step, 0), ArrowUp: () => panBy(0, step), ArrowDown: () => panBy(0, -step),
  };
  if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
});
$("zoomIn").addEventListener("click", () => zoomAt(1.25));
$("zoomOut").addEventListener("click", () => zoomAt(0.8));
$("zoomFit").addEventListener("click", goFit);
$("zoomActual").addEventListener("click", goActual);
$("showGrid").addEventListener("change", () => applyView());
$("gridSpacing").addEventListener("input", () => applyView());
new ResizeObserver(() => applyView()).observe(pv);

let redrawTimer = null;
function redrawSoon() {
  saveInputs();
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => render(true), 350);
}

// animate === true plays the draw-on animation. Other fields redraw instantly.
function buildDrawingModel(p) {
  const options = {
    dims: p.dims,
    prec: p.prec,
    color: p.color,
    profile: creatorProfile,
    showDetails: p.showDetails,
  };
  if (p.type === "rsc") {
    const geometry = compute(p);
    if (geometry.error) throw new Error(geometry.error);
    return buildModel(geometry, options);
  }
  const definition = KEYLINES[p.type];
  if (!definition) throw new Error("This keyline is not available.");
  return buildKeylineModel(definition, p, options);
}

function render(animate) {
  clearTimeout(redrawTimer);
  saveInputs();
  const p = readParams();
  applyTypeVisibility(p.type);
  let model;
  try {
    model = buildDrawingModel(p);
  } catch (error) {
    return showError(error.message);
  }
  $("error").hidden = true;
  $("error").style.display = "none";
  const hasFoldRule = hasCartonFoldRule(p.type);
  $("carton3dOpen").disabled = !hasFoldRule;
  $("carton3dOpen").title = hasFoldRule
    ? "Open the 3D fold view"
    : "3D fold view is disabled until this keyline has exact folding rules";
  current = { model };
  setPreview(animate === true ? toAnimatedSVG(model) : toSVG(model, "preview"));
}

function download(name, data, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// File name: "<job name or box type> - <L>x<W>x<H>".
// Inches get an " in" suffix so a file is never mistaken for mm.
function baseName(p = readParams()) {
  const n = (v) => String(+Number(v).toFixed(3));
  const size = `${n(p.L)}x${n(p.W)}x${n(p.H)}${p.unit === "in" ? " in" : ""}`;
  const clean = (t) =>
    String(t)
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-") // characters Windows file names can't contain
      .replace(/\s+/g, " ")
      .replace(/^[\s.-]+|[\s.-]+$/g, "")
      .slice(0, 100);
  const typeName = p.type === "rsc" ? "RSC" : (KEYLINES[p.type] && KEYLINES[p.type].name) || p.type;
  const job = clean(p.job) || clean(typeName) || "RSC";
  return `${job} - ${size}`;
}

function bulkHeaderName(value) {
  const name = String(value || "").trim().toLowerCase().replace(/[()\s_-]+/g, "");
  if (name === "l" || name === "length") return "l";
  if (name === "w" || name === "width") return "w";
  if (name === "h" || name === "height") return "h";
  if (name === "job" || name === "jobname") return "job";
  return name;
}

function parseDelimitedTable(text) {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/).find((line) => line.trim()) || "";
  let commas = 0;
  let tabs = 0;
  let quoted = false;
  for (let index = 0; index < firstLine.length; index++) {
    const character = firstLine[index];
    if (character === '"') {
      if (quoted && firstLine[index + 1] === '"') index++;
      else quoted = !quoted;
    } else if (!quoted && character === ",") commas++;
    else if (!quoted && character === "\t") tabs++;
  }
  const delimiter = tabs > commas ? "\t" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  quoted = false;
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"' && cell.length === 0) quoted = true;
    else if (character === delimiter) {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      row.push(cell);
      if (row.some((value) => String(value).trim())) rows.push(row);
      row = [];
      cell = "";
      if (character === "\r" && source[index + 1] === "\n") index++;
    } else cell += character;
  }
  if (quoted) throw new Error("The text file has an unclosed quoted field.");
  row.push(cell);
  if (row.some((value) => String(value).trim())) rows.push(row);
  return rows;
}

async function readBulkTable(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error("The input file must be 5 MB or smaller.");
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "xlsx") {
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/keylines/bulk-parse", { method: "POST", body: formData });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Could not read the Excel parser response.");
    }
    if (!response.ok) throw new Error(result && result.error || "Could not read the Excel workbook.");
    if (!Array.isArray(result.rows)) throw new Error("The Excel parser returned an invalid worksheet.");
    return result.rows;
  }
  if (extension === "csv" || extension === "txt") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const decoder = bytes[0] === 0xff && bytes[1] === 0xfe
      ? new TextDecoder("utf-16le")
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? new TextDecoder("utf-16be")
        : new TextDecoder("utf-8", { fatal: true });
    return parseDelimitedTable(decoder.decode(bytes));
  }
  throw new Error("Choose an .xlsx, .csv, or .txt file.");
}

async function parseBulkRows(table, type, base) {
  const headerRow = table.findIndex((row) => row.some((value) => String(value ?? "").trim()));
  if (headerRow < 0) throw new Error("The input file is empty.");
  const headers = table[headerRow].map(bulkHeaderName);
  const definition = KEYLINES[type];
  const inputDefs = definition ? (definition.inputs || []) : [];
  const supported = new Set(["l", "w", "h", "job", "jobname", ...inputDefs.map((input) => bulkHeaderName(input.id))]);
  const columns = new Map();
  headers.forEach((header, index) => {
    if (!header) return;
    if (!supported.has(header)) {
      throw new Error(`Unsupported column "${table[headerRow][index]}". Use L, W, H, Job, or a keyline input ID.`);
    }
    if (columns.has(header)) throw new Error(`The "${table[headerRow][index]}" column appears more than once.`);
    columns.set(header, index);
  });
  ["l", "w", "h"].forEach((required) => {
    if (!columns.has(required)) throw new Error(`The input file must include an ${required.toUpperCase()} column.`);
  });
  const dataRows = table.slice(headerRow + 1)
    .map((values, index) => ({ values, rowNumber: headerRow + index + 2 }))
    .filter(({ values }) => values.some((value) => String(value ?? "").trim()));
  if (!dataRows.length) throw new Error("The input file has no keyline rows.");
  if (dataRows.length > 500) throw new Error("A bulk file can contain at most 500 keyline rows.");

  const parseNumber = (value, label, rowNumber) => {
    if (value === null || value === undefined || String(value).trim() === "") {
      throw new Error(`Row ${rowNumber}: enter a value for ${label}.`);
    }
    const number = typeof value === "number" ? value : Number(String(value).trim());
    if (!Number.isFinite(number)) throw new Error(`Row ${rowNumber}: ${label} must be a number.`);
    return number;
  };
  const savedInputs = kvals[type] || {};
  const unitFactor = base.unit === "in" ? 1 / 25.4 : 1;
  const generated = [];
  for (let index = 0; index < dataRows.length; index++) {
    const { values, rowNumber } = dataRows[index];
    const valueAt = (name) => {
      const columnIndex = columns.get(name);
      return columnIndex === undefined ? "" : values[columnIndex];
    };
    const job = String(valueAt("job") ?? "").trim();
    if (job.length > 80) throw new Error(`Row ${rowNumber}: Job must be 80 characters or fewer.`);
    const params = {
      ...base,
      type,
      L: parseNumber(valueAt("l"), "L", rowNumber),
      W: parseNumber(valueAt("w"), "W", rowNumber),
      H: parseNumber(valueAt("h"), "H", rowNumber),
      job: job || base.job,
      inputs: {},
    };
    inputDefs.forEach((input) => {
      const column = columns.get(bulkHeaderName(input.id));
      const rawValue = column === undefined ? "" : values[column];
      const saved = savedInputs[input.id];
      const fallback = saved === undefined
        ? parseFloat(keylineInputDefault(input, base.unit))
        : parseFloat(saved);
      params.inputs[input.id] = String(rawValue ?? "").trim()
        ? parseNumber(rawValue, input.label || input.id, rowNumber)
        : (Number.isFinite(fallback) ? fallback : input.default * unitFactor);
    });
    let model;
    try {
      model = buildDrawingModel(params);
    } catch (error) {
      throw new Error(`Row ${rowNumber}: ${error.message}`);
    }
    generated.push({ params, model });
    if ((index + 1) % 10 === 0 && index + 1 < dataRows.length) {
      setBulkStatus(`Building keylines (${index + 1} of ${dataRows.length})...`);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }
  return generated;
}

const zipCrcTable = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function zipCrc32(bytes) {
  let crc = 0xffffffff;
  bytes.forEach((value) => { crc = zipCrcTable[(crc ^ value) & 0xff] ^ (crc >>> 8); });
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  let centralSize = 0;
  files.forEach(({ name, content }) => {
    const filename = encoder.encode(name);
    const data = content instanceof Uint8Array ? content : encoder.encode(content);
    const crc = zipCrc32(data);
    const local = new Uint8Array(30 + filename.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0x21, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, filename.length, true);
    local.set(filename, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + filename.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x21, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, filename.length, true);
    centralView.setUint32(42, localOffset, true);
    central.set(filename, 46);
    centralParts.push(central);
    localOffset += local.length + data.length;
    centralSize += central.length;
  });
  if (files.length > 0xffff || localOffset > 0xffffffff || centralSize > 0xffffffff) {
    throw new Error("The ZIP archive is too large to create.");
  }
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);
  return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
}

function setBulkStatus(message, isError = false) {
  const status = $("bulkStatus");
  status.textContent = message;
  status.classList.toggle("text-red-600", isError);
}

function fillBulkKeylineOptions() {
  const select = $("bulkKeyline");
  const selected = $("boxType").value || "rsc";
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose a keyline";
  select.appendChild(placeholder);
  [["rsc", "RSC 0201"], ...Object.keys(KEYLINES).map((id) => [id, KEYLINES[id].name || id])].forEach(([id, name]) => {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = name;
    select.appendChild(option);
  });
  select.value = Array.from(select.options).some((option) => option.value === selected) ? selected : "";
}

function barcodeRequestBody(output, text = $("barcodeData").value) {
  return {
    bcid: $("barcodeFormat").value,
    text,
    scale: 2,
    includeText: true,
    textFont: $("barcodeTextFont").value,
    barColor: $("barcodeBarColor").value,
    backgroundColor: $("barcodeBackgroundColor").value,
    output,
  };
}

function friendlyBarcodeError(message, status = 0) {
  const value = typeof message === "string" ? message.trim() : "";
  if (/failed to fetch|networkerror|load failed/i.test(value)) {
    return "Couldn't connect to the barcode service. Check your connection and try again.";
  }
  if (status === 401) return "Please sign in to generate barcodes.";
  if (status === 403) return "Verify your email to generate barcodes.";
  if (status === 413) {
    return "This barcode is too large to export. Try reducing the scale or shortening the data.";
  }
  if (status >= 500) {
    return "The barcode service is temporarily unavailable. Please try again shortly.";
  }

  const bwippError = value.match(/^bwipp\.[^:]+:\s*(.*)$/i);
  if (bwippError) {
    return (
      bwippError[1].trim() ||
      "This value doesn't match the selected barcode format. Check it and try again."
    );
  }
  if (
    /^(?:TypeError|ReferenceError|RangeError):|Cannot read properties|is not defined|Unexpected (?:token|end)/i.test(
      value,
    )
  ) {
    return "The barcode service couldn't process this request. Check the data and try again.";
  }
  if (value) return value;
  if (status === 422) {
    return "This value doesn't match the selected barcode format. Check its requirements and try again.";
  }
  if (status === 404) {
    return "The barcode service could not be reached. Reload the page and try again.";
  }
  return "The barcode couldn't be generated. Check the data and try again.";
}

function setBarcodeError(message) {
  const error = $("barcodeError");
  error.textContent = message;
  error.hidden = !message;
}

function setBarcodePreviewStatus(message) {
  const status = $("barcodePreviewStatus");
  status.textContent = message;
  status.hidden = !message;
}

function setBarcodeDownloadsEnabled(enabled) {
  $("barcodeDownloadSvg").disabled = !enabled;
  $("barcodeDownloadPng").disabled = !enabled;
  const itemCount = barcodePreviewItems.length
    ? barcodePreviewItems.filter((item) => item.blob).length
    : getBarcodeDataLines().length;
  const isBatch = itemCount > 1;
  $("barcodeDownloadSvg").textContent = isBatch
    ? "Download SVGs (ZIP)"
    : "Download SVG";
  $("barcodeDownloadPng").textContent = isBatch
    ? "Download PNGs (ZIP)"
    : "Download PNG";
}

function clearBarcodePreview() {
  barcodePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
  barcodePreviewUrls = [];
  barcodePreviewItems = [];
  $("barcodePreviewGrid").replaceChildren();
  $("barcodePreviewGrid").hidden = true;
  setBarcodeDownloadsEnabled(false);
}

function getBarcodeDataLines() {
  return $("barcodeData").value
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
}

const BARCODE_INPUT_RULES = {
  ean2: { type: "digits", length: 2, pattern: "2 digits" },
  ean5: { type: "digits", length: 5, pattern: "5 digits" },
  ean8: { type: "gtin", length: 8, pattern: "8 digits with a valid check digit" },
  ean13: { type: "gtin", length: 13, pattern: "13 digits with a valid check digit" },
  upca: { type: "gtin", length: 12, pattern: "12 digits with a valid check digit" },
  upce: { type: "upce", length: 8, pattern: "8 digits; number system 0 or 1; valid check digit" },
  ean14: { type: "gtin", length: 14, pattern: "14 digits with a valid check digit" },
  itf14: { type: "gtin", length: 14, pattern: "14 digits with a valid check digit" },
  sscc18: { type: "gtin", length: 18, pattern: "18 digits with a valid check digit" },
  isbn: { type: "isbn", pattern: "ISBN-10 or ISBN-13 with a valid check digit" },
  issn: { type: "issn", pattern: "7 digits followed by a valid check digit (digit or X)" },
  ean8composite: { type: "gtin", length: 8, composite: true, pattern: "8-digit EAN-8, then | and composite data" },
  ean13composite: { type: "gtin", length: 13, composite: true, pattern: "13-digit EAN-13, then | and composite data" },
  upcacomposite: { type: "gtin", length: 12, composite: true, pattern: "12-digit UPC-A, then | and composite data" },
  upcecomposite: { type: "upce", length: 8, composite: true, pattern: "8-digit UPC-E, then | and composite data" },
};
const GS1_DATABAR_FORMATS = new Set([
  "databaromni",
  "databarstacked",
  "databarstackedomni",
  "databartruncated",
  "databarlimited",
  "databarexpanded",
  "databarexpandedstacked",
  "databaromnicomposite",
  "databarstackedcomposite",
  "databarstackedomnicomposite",
  "databartruncatedcomposite",
  "databarlimitedcomposite",
  "databarexpandedcomposite",
  "databarexpandedstackedcomposite",
]);

function calculateGtinCheckDigit(digits) {
  const sum = Array.from(digits).reverse().reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1),
    0,
  );
  return String((10 - (sum % 10)) % 10);
}

function getExpectedUpceCheckDigit(value) {
  const numberSystem = value[0];
  const body = value.slice(1, 7);
  const lastDigit = Number(body[5]);
  if (numberSystem !== "0" && numberSystem !== "1") return null;

  let upcBody;
  if (lastDigit <= 2) {
    upcBody = `${numberSystem}${body.slice(0, 2)}${body[5]}0000${body.slice(2, 5)}`;
  } else if (lastDigit === 3) {
    upcBody = `${numberSystem}${body.slice(0, 3)}00000${body.slice(3, 5)}`;
  } else if (lastDigit === 4) {
    upcBody = `${numberSystem}${body.slice(0, 4)}00000${body[4]}`;
  } else {
    upcBody = `${numberSystem}${body.slice(0, 5)}0000${body[5]}`;
  }
  return calculateGtinCheckDigit(upcBody);
}

function validateBarcodeInputLine(bcid, line) {
  const rule = BARCODE_INPUT_RULES[bcid] ||
    (GS1_DATABAR_FORMATS.has(bcid)
      ? {
          type: "gs1gtin",
          length: 14,
          pattern: "GS1 AI (01) followed by a 14-digit GTIN with a valid check digit",
          composite: bcid.endsWith("composite"),
        }
      : null);
  if (!rule) return null;

  let primary = line.trim();
  if (rule.composite) {
    const separator = primary.indexOf("|");
    if (separator < 0 || !primary.slice(separator + 1).trim()) {
      return "Add | and the composite data after the primary barcode value.";
    }
    primary = primary.slice(0, separator).trim();
  }

  let value;
  if (rule.type === "isbn" || rule.type === "issn") {
    value = primary.split(/\s+/, 1)[0].replace(/-/g, "").toUpperCase();
  } else if (rule.type === "gs1gtin") {
    const compact = primary.replace(/\s+/g, "");
    const match = compact.match(/^(?:\(01\)|01)(\d{14})/);
    if (!match) return `Expected ${rule.pattern}.`;
    value = match[1];
  } else {
    value = primary
      .replace(/^\((?:00|01)\)\s*/i, "")
      .replace(/[\s-]/g, "")
      .toUpperCase();
  }

  if (rule.type === "isbn") {
    if (/^\d{13}$/.test(value)) {
      const expected = calculateGtinCheckDigit(value.slice(0, 12));
      return value[12] === expected ? null : `The ISBN check digit should be ${expected}.`;
    }
    if (/^\d{9}[\dX]$/.test(value)) {
      const sum = Array.from(value.slice(0, 9)).reduce(
        (total, digit, index) => total + Number(digit) * (10 - index),
        0,
      );
      const remainder = (11 - (sum % 11)) % 11;
      const expected = remainder === 10 ? "X" : String(remainder);
      return value[9] === expected ? null : `The ISBN check digit should be ${expected}.`;
    }
    return "Enter a 10-character ISBN-10 or 13-digit ISBN-13 with a valid check digit.";
  }

  if (rule.type === "issn") {
    if (!/^\d{7}[\dX]$/.test(value)) {
      return "Enter 7 ISSN digits followed by a check digit from 0 to 9 or X.";
    }
    const sum = Array.from(value.slice(0, 7)).reduce(
      (total, digit, index) => total + Number(digit) * (8 - index),
      0,
    );
    const remainder = (11 - (sum % 11)) % 11;
    const expected = remainder === 10 ? "X" : String(remainder);
    return value[7] === expected ? null : `The ISSN check digit should be ${expected}.`;
  }

  if (!/^\d+$/.test(value)) return `Use digits only. Expected ${rule.pattern}.`;
  if (value.length !== rule.length) {
    return `Expected ${rule.pattern}; this value has ${value.length} digits.`;
  }
  if (rule.type === "digits") return null;
  if (rule.type === "upce") {
    const expected = getExpectedUpceCheckDigit(value);
    if (expected === null) return "UPC-E must start with number system 0 or 1.";
    return value[7] === expected ? null : `The UPC-E check digit should be ${expected}.`;
  }

  const expected = calculateGtinCheckDigit(value.slice(0, -1));
  return value[value.length - 1] === expected
    ? null
    : `The check digit should be ${expected}.`;
}

function updateBarcodeInputGuidance() {
  const guidance = $("barcodeInputGuidance");
  const bcid = $("barcodeFormat").value;
  const rule = BARCODE_INPUT_RULES[bcid] ||
    (GS1_DATABAR_FORMATS.has(bcid)
      ? {
          pattern: "GS1 AI (01) followed by a 14-digit GTIN with a valid check digit",
        }
      : null);
  if (!rule) {
    guidance.dataset.state = "neutral";
    guidance.textContent = "No fixed input pattern for this format. Use the example above; barcode errors will identify invalid data.";
    return;
  }

  const lines = getBarcodeDataLines();
  if (!lines.length) {
    guidance.dataset.state = "neutral";
    guidance.textContent = `Expected pattern: ${rule.pattern}.`;
    return;
  }

  const errors = lines
    .map((line, index) => ({
      index: index + 1,
      error: validateBarcodeInputLine(bcid, line),
    }))
    .filter((entry) => entry.error);
  if (errors.length) {
    guidance.dataset.state = "invalid";
    const details = errors
      .slice(0, 3)
      .map((entry) => `Value ${entry.index}: ${entry.error}`)
      .join(" ");
    guidance.textContent = errors.length > 3
      ? `${details} ${errors.length - 3} more value${errors.length === 4 ? "" : "s"} need attention.`
      : details;
    return;
  }

  guidance.dataset.state = "valid";
  guidance.textContent = `All ${lines.length} value${lines.length === 1 ? "" : "s"} match the expected pattern.`;
}

function formatBarcodeDisplayData(bcid, text) {
  const groups = {
    ean13: [1, 6, 6],
    ean8: [4, 4],
    upca: [1, 5, 5, 1],
    upce: [1, 6, 1],
    issn: [4, 4],
  }[bcid];
  if (!groups) return text;
  if (bcid === "issn" ? !/^\d{7}[\dX]$/i.test(text) : !/^\d+$/.test(text)) {
    return text;
  }
  if (groups.reduce((sum, size) => sum + size, 0) !== text.length) {
    return text;
  }

  let offset = 0;
  return groups
    .map((size) => {
      const group = text.slice(offset, offset + size);
      offset += size;
      return group;
    })
    .join("-");
}

function renderBarcodeFormatOptions() {
  const select = $("barcodeFormat");
  const selected = select.value;
  const groups = new Map();
  barcodeFormats.forEach((format) => {
    if (!groups.has(format.category)) groups.set(format.category, []);
    groups.get(format.category).push(format);
  });

  select.replaceChildren();
  if (!barcodeFormats.length) {
    select.disabled = true;
    return;
  }

  groups.forEach((formats, category) => {
    const group = document.createElement("optgroup");
    group.label = category;
    formats.forEach((format) => {
      group.appendChild(new Option(format.description, format.bcid));
    });
    select.appendChild(group);
  });
  select.disabled = false;
  select.value = barcodeFormats.some((format) => format.bcid === selected)
    ? selected
    : barcodeFormats[0].bcid;
}

function updateBarcodeFormatDefaults() {
  const format = barcodeFormats.find((entry) => entry.bcid === $("barcodeFormat").value);
  if (!format) return;
  $("barcodeFormatHint").textContent = `Example: ${format.example}`;
  updateBarcodeInputGuidance();
}

async function loadBarcodeCatalog() {
  if (barcodeFormats.length || barcodeCatalogRequest) return barcodeCatalogRequest;

  $("barcodeCatalogStatus").hidden = false;
  $("barcodeCatalogStatus").textContent = "Loading supported barcode formats…";
  barcodeCatalogRequest = (async () => {
    try {
      const response = await fetch("/api/barcodes", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(
          friendlyBarcodeError(result.error, response.status),
        );
      }
      if (!Array.isArray(result.formats) || result.formats.length === 0) {
        throw new Error("The barcode format list is empty.");
      }

      barcodeFormats = result.formats;
      renderBarcodeFormatOptions();
      const initialFormat =
        barcodeFormats.find((format) => format.bcid === "ean13") ||
        barcodeFormats[0];
      $("barcodeFormat").value = initialFormat.bcid;
      $("barcodeData").value = initialFormat.example;
      updateBarcodeFormatDefaults();
      $("barcodeCatalogStatus").textContent = "";
      $("barcodeCatalogStatus").hidden = true;
      queueBarcodePreview(0);
    } catch (error) {
      $("barcodeCatalogStatus").textContent =
        friendlyBarcodeError(error instanceof Error ? error.message : "");
      $("barcodeFormat").disabled = true;
    } finally {
      barcodeCatalogRequest = null;
    }
  })();
  return barcodeCatalogRequest;
}

function queueBarcodePreview(delay = 350) {
  clearTimeout(barcodeRenderTimer);
  if (barcodeRequestController) barcodeRequestController.abort();
  const requestId = ++barcodeRequestId;
  clearBarcodePreview();
  setBarcodeError("");

  const lines = getBarcodeDataLines();
  if (!lines.length) {
    setBarcodePreviewStatus("");
    return;
  }
  if (lines.length > MAX_BARCODE_BATCH_SIZE) {
    setBarcodeError(`Enter no more than ${MAX_BARCODE_BATCH_SIZE} barcode lines at once.`);
    setBarcodePreviewStatus("Too many barcodes to preview.");
    return;
  }
  setBarcodePreviewStatus(lines.length === 1
    ? "Updating preview…"
    : `Preparing ${lines.length} barcode previews…`);
  barcodeRenderTimer = window.setTimeout(
    () => void renderBarcodePreview(requestId),
    delay,
  );
}

async function barcodeResponseError(response) {
  let message = "";
  try {
    const result = await response.json();
    if (typeof result.error === "string") message = result.error;
  } catch (_) {
    message = "";
  }
  return friendlyBarcodeError(message, response.status);
}

async function mapBarcodeItems(items, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await mapper(items[index], index);
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(BARCODE_REQUEST_CONCURRENCY, items.length) },
      () => worker(),
    ),
  );
  return results;
}

function createBarcodePreviewItem(item, index) {
  const card = document.createElement("article");
  card.className = "barcode-preview-item";

  const label = document.createElement("span");
  label.className = "barcode-preview-item-label";
  label.textContent = `Barcode ${index + 1}`;
  card.appendChild(label);

  if (item.error) {
    const error = document.createElement("p");
    error.className = "barcode-preview-item-error";
    error.textContent = item.error;
    card.appendChild(error);
    return card;
  }

  const image = document.createElement("img");
  image.alt = `Generated barcode preview ${index + 1}`;
  const url = URL.createObjectURL(item.blob);
  barcodePreviewUrls.push(url);
  image.src = url;
  card.appendChild(image);

  const formattedData = document.createElement("p");
  formattedData.className = "barcode-formatted-data";
  formattedData.textContent = formatBarcodeDisplayData(
    $("barcodeFormat").value,
    item.text,
  );
  card.appendChild(formattedData);
  return card;
}

async function renderBarcodePreview(requestId) {
  if (requestId !== barcodeRequestId) return;
  const controller = new AbortController();
  barcodeRequestController = controller;
  $("barcodePreviewStage").setAttribute("aria-busy", "true");
  const lines = getBarcodeDataLines();
  const baseRequest = barcodeRequestBody("svg", "");
  let completed = 0;
  try {
    const results = await mapBarcodeItems(lines, async (text) => {
      let result;
      try {
        const response = await fetch("/api/barcodes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...baseRequest, text }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await barcodeResponseError(response));
        }
        result = { text, blob: await response.blob() };
      } catch (error) {
        if (controller.signal.aborted) {
          return { text, error: "" };
        }
        result = {
          text,
          error: friendlyBarcodeError(error instanceof Error ? error.message : ""),
        };
      }
      completed += 1;
      if (
        requestId === barcodeRequestId &&
        !controller.signal.aborted &&
        (completed % 5 === 0 || completed === lines.length)
      ) {
        setBarcodePreviewStatus(
          `Generating barcodes (${completed}/${lines.length})…`,
        );
      }
      return result;
    });
    if (requestId !== barcodeRequestId || controller.signal.aborted) return;

    barcodePreviewItems = results;
    const grid = $("barcodePreviewGrid");
    const fragment = document.createDocumentFragment();
    results.forEach((item, index) => {
      fragment.appendChild(createBarcodePreviewItem(item, index));
    });
    grid.replaceChildren(fragment);
    grid.hidden = false;

    const ready = results.filter((item) => item.blob).length;
    setBarcodePreviewStatus(
      ready === lines.length
        ? ""
        : `${ready} of ${lines.length} barcode${lines.length === 1 ? "" : "s"} ready`,
    );
    if (ready < lines.length) {
      const failed = lines.length - ready;
      setBarcodeError(
        `${failed} barcode${failed === 1 ? "" : "s"} could not be generated. See the preview cards for details.`,
      );
    } else {
      setBarcodeError("");
    }
    setBarcodeDownloadsEnabled(ready > 0);
  } catch (error) {
    if (requestId !== barcodeRequestId || controller.signal.aborted) return;
    clearBarcodePreview();
    setBarcodeError(
      friendlyBarcodeError(error instanceof Error ? error.message : ""),
    );
    setBarcodePreviewStatus("Barcode could not be generated.");
  } finally {
    if (requestId === barcodeRequestId) {
      $("barcodePreviewStage").removeAttribute("aria-busy");
      barcodeRequestController = null;
    }
  }
}

function barcodeDownloadFilename(text, extension, usedNames) {
  let base = text
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .trim()
    .replace(/[. ]+$/g, "");
  base = Array.from(base).slice(0, 120).join("").replace(/[. ]+$/g, "");
  if (!base) base = "barcode";
  if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) {
    base = `_${base}`;
  }

  let filename = `${base}.${extension}`;
  let duplicate = 2;
  while (usedNames.has(filename.toLowerCase())) {
    filename = `${base}-${duplicate}.${extension}`;
    duplicate += 1;
  }
  usedNames.add(filename.toLowerCase());
  return filename;
}

async function downloadBarcode(extension) {
  const items = barcodePreviewItems.filter((item) => item.blob);
  if (!items.length) return;

  const requestId = barcodeRequestId;
  setBarcodeDownloadsEnabled(false);
  try {
    const format = $("barcodeFormat").value;
    const baseRequest = barcodeRequestBody("png", "");
    const usedNames = new Set();
    const files = await mapBarcodeItems(items, async (item) => {
      const name = barcodeDownloadFilename(item.text, extension, usedNames);
      if (extension === "svg") {
        return { name, content: await item.blob.text() };
      }

      const response = await fetch("/api/barcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...baseRequest, text: item.text }),
      });
      if (!response.ok) throw new Error(await barcodeResponseError(response));
      return { name, content: new Uint8Array(await response.arrayBuffer()) };
    });
    if (requestId !== barcodeRequestId) return;

    if (files.length === 1) {
      download(
        files[0].name,
        files[0].content,
        extension === "svg" ? "image/svg+xml" : "image/png",
      );
    } else {
      download(
        `packstudio-${format}-${extension}-batch.zip`,
        createZip(files),
        "application/zip",
      );
    }
  } catch (error) {
    if (requestId === barcodeRequestId) {
      setBarcodeError(
        friendlyBarcodeError(error instanceof Error ? error.message : ""),
      );
    }
  } finally {
    if (requestId === barcodeRequestId) {
      setBarcodeDownloadsEnabled(
        barcodePreviewItems.some((item) => item.blob),
      );
    }
  }
}

function initializeBarcodeGenerator() {
  $("barcodeFormat").addEventListener("change", () => {
    updateBarcodeFormatDefaults();
    queueBarcodePreview();
  });
  $("barcodeData").addEventListener("input", () => {
    updateBarcodeInputGuidance();
    queueBarcodePreview();
  });
  ["barcodeBarColor", "barcodeBackgroundColor"].forEach(
    (id) => $(id).addEventListener("change", () => queueBarcodePreview()),
  );
  $("barcodeTextFont").addEventListener("change", () => queueBarcodePreview());
  $("barcodeDownloadSvg").addEventListener("click", () => {
    void downloadBarcode("svg");
  });
  $("barcodeDownloadPng").addEventListener("click", () => {
    void downloadBarcode("png");
  });
}

function setQrError(message) {
  const error = $("qrError");
  error.textContent = message;
  error.hidden = !message;
}

function setQrPreviewStatus(message) {
  const status = $("qrPreviewStatus");
  status.textContent = message;
  status.hidden = !message;
}

function setQrDownloadsEnabled(enabled) {
  $("qrDownloadSvg").disabled = !enabled;
  $("qrDownloadPng").disabled = !enabled;
}

function clearQrPreview() {
  if (qrPreviewUrl) URL.revokeObjectURL(qrPreviewUrl);
  qrPreviewUrl = null;
  qrPreviewData = "";
  const image = $("qrPreviewImage");
  image.hidden = true;
  image.removeAttribute("src");
  setQrDownloadsEnabled(false);
}

function getQrPayload() {
  const value = $("qrData").value;
  const trimmed = value.trim();
  const social = $("qrType").value;
  if (!trimmed) {
    return { text: "", social: social === "general" ? "" : social, error: "" };
  }
  if (social === "general") return { text: value, social: "", error: "" };
  if (/^https?:\/\//i.test(trimmed)) {
    return { text: trimmed, social, error: "" };
  }
  if (social === "whatsapp") {
    if (/^(?:www\.)?(?:wa\.me|whatsapp\.com)\//i.test(trimmed)) {
      return {
        text: `https://${trimmed.replace(/^www\./i, "")}`,
        social,
        error: "",
      };
    }
    const phone = trimmed.replace(/\D/g, "");
    if (!/^\d{8,15}$/.test(phone)) {
      return {
        text: "",
        social,
        error: "Enter an international phone number or a WhatsApp chat link.",
      };
    }
    return { text: `https://wa.me/${phone}`, social, error: "" };
  }

  const profiles = {
    x: {
      domain: "x.com",
      hosts: /^(?:www\.)?(?:x\.com|twitter\.com)(?:\/|$)/i,
      label: "X username or profile URL",
      hint: "Enter an X username or profile URL. The X mark is added to the center.",
    },
    instagram: {
      domain: "www.instagram.com",
      hosts: /^(?:www\.)?instagram\.com(?:\/|$)/i,
      label: "Instagram username or profile URL",
      hint: "Enter an Instagram username or profile URL. The Instagram mark is added to the center.",
    },
    facebook: {
      domain: "www.facebook.com",
      hosts: /^(?:www\.)?(?:facebook\.com|fb\.com)(?:\/|$)/i,
      label: "Facebook profile or page URL",
      hint: "Enter a Facebook name or profile/page URL. The Facebook mark is added to the center.",
    },
  };
  const profile = profiles[social];
  if (!profile) return { text: value, social: "", error: "" };
  if (profile.hosts.test(trimmed)) {
    return {
      text: `https://${trimmed.replace(/^www\./i, "")}`,
      social,
      error: "",
    };
  }
  const handle = trimmed.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  if (!handle || /[\s?#]/.test(handle)) {
    return {
      text: "",
      social,
      error: `Enter a valid ${profile.label.toLowerCase()}.`,
    };
  }
  const path = handle.split("/").map(encodeURIComponent).join("/");
  return { text: `https://${profile.domain}/${path}`, social, error: "" };
}

function qrPreviewKey(payload) {
  return JSON.stringify([
    payload.text,
    payload.social,
    $("qrCodeColor").value,
    $("qrBackgroundColor").value,
  ]);
}

function qrRequestBody(output, payload) {
  return {
    bcid: "qrcode",
    text: payload.text,
    scale: 4,
    barColor: $("qrCodeColor").value,
    backgroundColor: $("qrBackgroundColor").value,
    advancedOptions: payload.social ? "eclevel=H" : "",
    output,
  };
}

function friendlyQrError(message, status = 0) {
  const value = typeof message === "string" ? message.trim() : "";
  if (/failed to fetch|networkerror|load failed/i.test(value)) {
    return "Couldn't connect to the QR code service. Check your connection and try again.";
  }
  if (status === 401) return "Please sign in to generate QR codes.";
  if (status === 403) return "Verify your email to generate QR codes.";
  if (status === 413) return "This QR code is too large. Shorten the data and try again.";
  if (status >= 500) {
    return "The QR code service is temporarily unavailable. Please try again shortly.";
  }
  return value || "The QR code couldn't be generated. Check the data and try again.";
}

async function requestQrCode(output, payload, signal) {
  const response = await fetch("/api/barcodes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(qrRequestBody(output, payload)),
    signal,
  });
  if (!response.ok) {
    const result = await response.json();
    throw new Error(friendlyQrError(result.error, response.status));
  }
  return response.blob();
}

function updateQrInputDescription() {
  const type = $("qrType").value;
  const descriptions = {
    general: {
      label: "Data to encode",
      hint: "Enter text or a URL. The preview updates automatically.",
      placeholder: "Enter text or a URL",
    },
    x: {
      label: "X username or profile URL",
      hint: "Enter an X username or profile URL. The X mark is added to the center.",
      placeholder: "@username or https://x.com/username",
    },
    whatsapp: {
      label: "WhatsApp phone number or chat URL",
      hint: "Enter a phone number with country code or a WhatsApp chat link. The WhatsApp mark is added to the center.",
      placeholder: "+15551234567 or https://wa.me/15551234567",
    },
    instagram: {
      label: "Instagram username or profile URL",
      hint: "Enter an Instagram username or profile URL. The Instagram mark is added to the center.",
      placeholder: "@username or https://instagram.com/username",
    },
    facebook: {
      label: "Facebook profile or page name / URL",
      hint: "Enter a Facebook name or profile/page URL. The Facebook mark is added to the center.",
      placeholder: "Page name or https://facebook.com/page",
    },
  };
  const description = descriptions[type] || descriptions.general;
  $("qrDataLabel").textContent = description.label;
  $("qrInputHint").textContent = description.hint;
  $("qrData").placeholder = description.placeholder;
}

function qrSocialLogoMarkup(social, foreground) {
  const marks = {
    x: `<svg width="64" height="64" viewBox="0 0 512 512" aria-hidden="true"><path d="M389.2 48h70.6L305.6 224.2 487 464H345L233.7 318.6 106.5 464H35.8L200.7 275.5 26.8 48H172.4L272.9 180.9 389.2 48zM364.4 421.8h39.1L151.1 88h-42z" fill="${foreground}"/></svg>`,
    whatsapp: `<svg x="4" width="56" height="64" viewBox="0 0 448 512" aria-hidden="true"><path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" fill="${foreground}"/></svg>`,
    instagram: `<rect x="15" y="15" width="34" height="34" rx="10" fill="none" stroke="${foreground}" stroke-width="5"/><circle cx="32" cy="32" r="8" fill="none" stroke="${foreground}" stroke-width="5"/><circle cx="43" cy="21" r="2.8" fill="${foreground}"/>`,
    facebook: `<path d="M36 52V35h6l1-7h-7v-4c0-2 1-3 3-3h4v-7h-6c-7 0-11 4-11 11v3h-6v7h6v17z" fill="${foreground}"/>`,
  };
  return marks[social];
}

async function addQrSocialLogo(blob, payload) {
  if (!payload.social) return blob;
  const source = await blob.text();
  const viewBoxMatch = source.match(/viewBox=["']([^"']+)["']/i);
  const coordinates = viewBoxMatch
    ? viewBoxMatch[1].trim().split(/[,\s]+/).map(Number)
    : [];
  if (
    coordinates.length !== 4 ||
    coordinates.some((coordinate) => !Number.isFinite(coordinate)) ||
    coordinates[2] <= 0 ||
    coordinates[3] <= 0
  ) {
    throw new Error("The social logo could not be placed in this QR code.");
  }
  const [left, top, width, height] = coordinates;
  const size = Math.min(width, height) * 0.22;
  const x = left + (width - size) / 2;
  const y = top + (height - size) / 2;
  const foreground = $("qrCodeColor").value;
  const background = $("qrBackgroundColor").value;
  const mark = qrSocialLogoMarkup(payload.social, foreground);
  if (!mark) return blob;
  const logo = `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="13" fill="${background}"/>${mark}</svg>`;
  const svg = source.replace(/<\/svg>\s*$/i, `${logo}</svg>`);
  if (svg === source) {
    throw new Error("The social logo could not be placed in this QR code.");
  }
  return new Blob([svg], { type: "image/svg+xml" });
}

async function qrSvgToPng(blob) {
  const source = await blob.text();
  const viewBoxMatch = source.match(/viewBox=["']([^"']+)["']/i);
  const coordinates = viewBoxMatch
    ? viewBoxMatch[1].trim().split(/[,\s]+/).map(Number)
    : [];
  if (
    coordinates.length !== 4 ||
    coordinates.some((coordinate) => !Number.isFinite(coordinate)) ||
    coordinates[2] <= 0 ||
    coordinates[3] <= 0
  ) {
    throw new Error("The QR code image could not be prepared as a PNG.");
  }
  const [, , width, height] = coordinates;
  const sizedSvg = source.replace(/<svg\b([^>]*)>/i, (_tag, attributes) => {
    const dimensionsRemoved = attributes.replace(
      /\s(?:width|height)=["'][^"']*["']/gi,
      "",
    );
    return `<svg${dimensionsRemoved} width="${width}" height="${height}">`;
  });
  const svgUrl = URL.createObjectURL(
    new Blob([sizedSvg], { type: "image/svg+xml" }),
  );
  try {
    const image = new Image();
    image.src = svgUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PNG export is unavailable in this browser.");
    context.fillStyle = $("qrBackgroundColor").value;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((png) => {
        if (png) resolve(png);
        else reject(new Error("The QR code PNG could not be created."));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

async function renderQrCode(output, payload, signal) {
  if (!payload.social) return requestQrCode(output, payload, signal);
  const svg = await requestQrCode("svg", payload, signal);
  const brandedSvg = await addQrSocialLogo(svg, payload);
  return output === "svg" ? brandedSvg : qrSvgToPng(brandedSvg);
}

function queueQrPreview(delay = 300) {
  clearTimeout(qrRenderTimer);
  if (qrRequestController) qrRequestController.abort();
  const requestId = ++qrRequestId;
  clearQrPreview();
  setQrError("");
  const payload = getQrPayload();
  if (!payload.text.trim() && !payload.error) {
    setQrPreviewStatus("");
    return;
  }
  if (payload.error) {
    setQrPreviewStatus("");
    setQrError(payload.error);
    return;
  }
  const previewKey = qrPreviewKey(payload);

  setQrPreviewStatus("Generating QR code…");
  qrRenderTimer = window.setTimeout(async () => {
    const controller = new AbortController();
    qrRequestController = controller;
    try {
      const blob = await renderQrCode("svg", payload, controller.signal);
      if (requestId !== qrRequestId) return;
      qrPreviewUrl = URL.createObjectURL(blob);
      const image = $("qrPreviewImage");
      image.src = qrPreviewUrl;
      image.hidden = false;
      const socialNames = {
        x: "X",
        whatsapp: "WhatsApp",
        instagram: "Instagram",
        facebook: "Facebook",
      };
      const socialName = socialNames[payload.social] || "";
      image.alt = socialName
        ? `Generated ${socialName} QR code preview`
        : "Generated QR code preview";
      qrPreviewData = previewKey;
      setQrPreviewStatus("QR code ready");
      setQrDownloadsEnabled(true);
    } catch (error) {
      if (requestId !== qrRequestId || controller.signal.aborted) return;
      setQrPreviewStatus("");
      setQrError(friendlyQrError(error instanceof Error ? error.message : ""));
    } finally {
      if (requestId === qrRequestId) qrRequestController = null;
    }
  }, delay);
}

function qrDownloadFilename(text, extension) {
  const base = text
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
  return `${base || "qr-code"}.${extension}`;
}

async function downloadQrCode(output) {
  const payload = getQrPayload();
  if (payload.error) {
    setQrError(payload.error);
    return;
  }
  if (!payload.text.trim()) return;
  const previewKey = qrPreviewKey(payload);
  setQrDownloadsEnabled(false);
  setQrError("");
  setQrPreviewStatus("Preparing download…");
  try {
    const blob = await renderQrCode(output, payload);
    download(
      qrDownloadFilename(payload.text, output),
      blob,
      output === "svg" ? "image/svg+xml" : "image/png",
    );
    setQrPreviewStatus("QR code ready");
  } catch (error) {
    setQrError(friendlyQrError(error instanceof Error ? error.message : ""));
    setQrPreviewStatus("");
  } finally {
    setQrDownloadsEnabled(qrPreviewData === previewKey);
  }
}

function initializeQrGenerator() {
  updateQrInputDescription();
  $("qrType").addEventListener("change", () => {
    $("qrData").value = "";
    updateQrInputDescription();
    queueQrPreview();
  });
  $("qrData").addEventListener("input", () => queueQrPreview());
  ["qrCodeColor", "qrBackgroundColor"].forEach((id) =>
    $(id).addEventListener("input", () => queueQrPreview()),
  );
  $("qrDownloadSvg").addEventListener("click", () => {
    void downloadQrCode("svg");
  });
  $("qrDownloadPng").addEventListener("click", () => {
    void downloadQrCode("png");
  });
}

function selectWorkspaceTab(workspace, moveFocus = false) {
  const isDesigner = workspace === "designer";
  const isBulk = workspace === "bulk";
  const isBarcode = workspace === "barcode";
  const isQr = workspace === "qr";
  const isJobSheet = workspace === "job-sheet";
  const isGenerator = isBarcode || isQr;
  document.body.classList.toggle("generator-workspace-active", isGenerator);
  const designerTab = $("designerTab");
  const bulkTab = $("bulkTab");
  const barcodeTab = $("barcodeTab");
  const qrTab = $("qrTab");
  designerTab.setAttribute("aria-selected", String(isDesigner));
  bulkTab.setAttribute("aria-selected", String(isBulk));
  barcodeTab.setAttribute("aria-selected", String(isBarcode));
  qrTab.setAttribute("aria-selected", String(isQr));
  designerTab.tabIndex = isDesigner ? 0 : -1;
  bulkTab.tabIndex = isBulk ? 0 : -1;
  barcodeTab.tabIndex = isBarcode ? 0 : -1;
  qrTab.tabIndex = isQr ? 0 : -1;
  $("workspaceLayout").hidden = isJobSheet || isGenerator;
  $("workspaceLayout").style.display = isJobSheet || isGenerator ? "none" : "";
  $("jobSheetWorkspace").hidden = !isJobSheet;
  $("jobSheetWorkspace").style.display = isJobSheet ? "flex" : "none";
  $("studioSidebar").hidden = !isDesigner;
  $("studioSidebar").style.display = isDesigner ? "" : "none";
  $("bulkWorkspace").hidden = isDesigner || isJobSheet || isGenerator;
  $("bulkWorkspace").style.display =
    isDesigner || isJobSheet || isGenerator ? "none" : "";
  $("barcodeWorkspace").hidden = !isBarcode;
  $("barcodeWorkspace").style.display = isBarcode ? "" : "none";
  $("qrWorkspace").hidden = !isQr;
  $("qrWorkspace").style.display = isQr ? "" : "none";
  if (moveFocus) {
    (isBulk ? bulkTab : isBarcode ? barcodeTab : isQr ? qrTab : designerTab).focus();
  }
  if (isBarcode) void loadBarcodeCatalog();
  if (isQr) queueQrPreview(0);
}

function setStudioTheme(theme, persist = false) {
  document.documentElement.dataset.theme = theme;
  const nextTheme = theme === "dark" ? "light" : "dark";
  const toggle = $("themeToggle");
  $("themeIconSun").hidden = theme !== "dark";
  $("themeIconMoon").hidden = theme !== "light";
  toggle.setAttribute("aria-checked", String(theme === "light"));
  toggle.title = `Switch to ${nextTheme} mode`;

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.error("Could not save the Studio theme preference:", error);
    }
  }
}

function initializeTheme() {
  let theme = "dark";
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === "light" || savedTheme === "dark") theme = savedTheme;
  } catch (error) {
    console.error("Could not load the Studio theme preference:", error);
  }

  setStudioTheme(theme);
  $("themeToggle").addEventListener("click", () => {
    setStudioTheme(
      document.documentElement.dataset.theme === "dark" ? "light" : "dark",
      true,
    );
  });
}

function initializeWorkspaceTabs() {
  const isProductionDashboard =
    new URLSearchParams(window.location.search).get("workspace") === "production";
  $("studioWorkspaceMain").hidden = isProductionDashboard;
  $("studioWorkspaceMain").style.display = isProductionDashboard ? "none" : "";
  $("appTitle").textContent = isProductionDashboard ? "Production dashboard" : "";
  $("studioDashboardLink").hidden = !isProductionDashboard;
  $("studioDashboardLink").style.display = isProductionDashboard ? "inline-flex" : "none";
  $("designerHelp").hidden = isProductionDashboard;
  if (isProductionDashboard) document.title = "Production dashboard | PackStudio";

  initializeBarcodeGenerator();
  initializeQrGenerator();
  const tabWorkspaces = new Map([
    [$("designerTab"), "designer"],
    [$("bulkTab"), "bulk"],
    [$("barcodeTab"), "barcode"],
    [$("qrTab"), "qr"],
  ]);
  const tabs = Array.from(tabWorkspaces.keys());
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      selectWorkspaceTab(tabWorkspaces.get(tab));
    });
  });
  $("workspaceTabs").addEventListener("keydown", (event) => {
    const activeIndex = tabs.indexOf(document.activeElement);
    if (activeIndex < 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (activeIndex + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
      selectWorkspaceTab(tabWorkspaces.get(tabs[nextIndex]), true);
    }
  });
  selectWorkspaceTab(isProductionDashboard ? "job-sheet" : "designer");
}

function jobSheetStudioContext() {
  const params = readParams();
  const typeName = params.type === "rsc"
    ? "RSC 0201"
    : (KEYLINES[params.type] && KEYLINES[params.type].name) || params.type;
  let geometry = null;
  if (params.type === "rsc") {
    const result = compute(params);
    if (!result.error) geometry = result;
  }
  return {
    params,
    model: current && current.model,
    profile: creatorProfile,
    typeName,
    boardLength: geometry ? geometry.boardLen : undefined,
    boardWidth: geometry ? geometry.boardWid : undefined,
    creasing: geometry
      ? `${fmt(geometry.creaseFlap, params.unit)} - ${fmt(geometry.H, params.unit)} - ${fmt(geometry.creaseFlap, params.unit)}`
      : undefined,
  };
}

async function generateBulkKeylines() {
  if (!premiumFeaturesEnabled) {
    requestPremiumUpgrade();
    return;
  }
  const button = $("bulkGenerate");
  const file = $("bulkFile").files[0];
  const type = $("bulkKeyline").value;
  if (!file) {
    setBulkStatus("Choose an Excel, CSV, or TXT file.", true);
    return;
  }
  if (!type) {
    setBulkStatus("Choose the keyline to generate.", true);
    return;
  }

  button.disabled = true;
  setBulkStatus("Reading input file...");
  try {
    const table = await readBulkTable(file);
    const base = readParams();
    const generated = await parseBulkRows(table, type, base);
    const typeName = type === "rsc" ? "RSC 0201" : (KEYLINES[type]?.name || type);
    setBulkStatus(`Assembling ${generated.length} PDFs...`);
    if (document.querySelector('input[name="bulkOutput"]:checked').value === "combined") {
      const safeName = typeName.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim() || "keylines";
      download(`${safeName} - bulk (${generated.length}).pdf`, toPDF(generated.map((item) => item.model)), "application/pdf");
    } else {
      const usedNames = new Map();
      const files = [];
      for (let index = 0; index < generated.length; index++) {
        const { params, model } = generated[index];
        const baseFileName = baseName(params);
        const occurrence = (usedNames.get(baseFileName) || 0) + 1;
        usedNames.set(baseFileName, occurrence);
        const name = occurrence === 1 ? baseFileName : `${baseFileName} (${occurrence})`;
        files.push({ name: `${name}.pdf`, content: toPDF(model) });
        if ((index + 1) % 10 === 0 && index + 1 < generated.length) {
          setBulkStatus(`Preparing PDFs (${index + 1} of ${generated.length})...`);
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
      }
      download(`${typeName.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim() || "keylines"} - bulk.zip`, createZip(files), "application/zip");
    }
    setBulkStatus(`Generated ${generated.length} keyline PDFs.`);
  } catch (error) {
    console.error("Could not generate bulk keylines:", error);
    setBulkStatus(error.message || "Could not generate the requested keylines.", true);
  } finally {
    button.disabled = false;
  }
}

function shareMessage() {
  const p = readParams();
  const typeName = p.type === "rsc" ? "RSC" : (KEYLINES[p.type] && KEYLINES[p.type].name) || p.type;
  const format = (value) => Number.isFinite(value) ? String(+value.toFixed(3)) : "n/a";
  const lines = [
    "PackStudio keyline",
    p.job.trim() ? `Job: ${p.job.trim()}` : null,
    `Box type: ${typeName}`,
    `Size (L x W x H): ${format(p.L)} x ${format(p.W)} x ${format(p.H)} ${p.unit}`,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

function setShareStatus(message, error = false) {
  const status = $("shareStatus");
  status.textContent = message;
  status.classList.toggle("text-red-600", error);
}

async function shareKeyline() {
  if (!current) return;
  const name = baseName();
  const pdf = toPDF(current.model);
  const file = typeof File === "function"
    ? new File([pdf], `${name}.pdf`, { type: "application/pdf" })
    : null;
  const title = `PackStudio keyline: ${name}`;
  const text = shareMessage();
  const canShareFile = file && typeof navigator.share === "function"
    && typeof navigator.canShare === "function"
    && navigator.canShare({ files: [file] });

  if (canShareFile) {
    setShareStatus("Choose an app in the share sheet to send the PDF attachment.");
    try {
      await navigator.share({ files: [file], title, text });
    } catch (error) {
      if (error.name !== "AbortError") {
        setShareStatus(`Could not open file sharing: ${error.message || error}.`, true);
      }
    }
    return;
  }

  download(`${name}.pdf`, file || pdf, "application/pdf");
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title,
        text: `${text}\n\nThe PDF was downloaded separately; attach it to your message.`,
      });
      setShareStatus("The PDF was downloaded. Attach it in the app you selected.");
    } catch (error) {
      if (error.name !== "AbortError") {
        setShareStatus(`Could not open sharing: ${error.message || error}. The PDF was downloaded.`, true);
      }
    }
    return;
  }
  setShareStatus("This browser cannot open the share sheet. The PDF was downloaded; attach it to your message.");
}

$("print").addEventListener("click", () => {
  if (!current) return;
  const printArea = $("printArea");
  printArea.innerHTML = toSVG(current.model, "export");
  printArea.hidden = false;
  window.addEventListener("afterprint", () => {
    printArea.hidden = true;
    printArea.replaceChildren();
  }, { once: true });
  window.print();
});

$("share").addEventListener("click", () => shareKeyline());

$("dlPdf").addEventListener("click", () => {
  if (current) download(baseName() + ".pdf", toPDF(current.model), "application/pdf");
});
$("dlSvg").addEventListener("click", () => {
  if (current) download(baseName() + ".svg", toSVG(current.model, "export"), "image/svg+xml");
});
$("dlDxf").addEventListener("click", () => {
  if (current) download(baseName() + ".dxf", toDXF(current.model), "application/dxf");
});

$("ply").addEventListener("change", () => { applyPlyDefaults(); render(); });

$("unit").addEventListener("change", () => {
  const to = $("unit").value;
  if (to === lastUnit) return;
  const k = to === "in" ? 1 / 25.4 : 25.4;
  const dp = to === "in" ? 3 : 1;
  NUMERIC.forEach((id) => {
    const v = parseFloat($(id).value);
    if (!isNaN(v)) $(id).value = +(v * k).toFixed(dp);
  });
  const gridValue = parseFloat($("gridSpacing").value);
  if (Number.isFinite(gridValue)) $("gridSpacing").value = +(gridValue * k).toFixed(dp);
  Object.keys(kvals).forEach((id) => {
    Object.keys(kvals[id]).forEach((key) => {
      const v = parseFloat(kvals[id][key]);
      if (!isNaN(v)) kvals[id][key] = String(+(v * k).toFixed(dp));
    });
  });
  lastUnit = to;
  view.auto = true;
  buildKeylineInputs();
  render();
});

["L", "W", "H", "glue", "slot"].forEach((id) => $(id).addEventListener("input", redrawSoon));
["crease", "bwadd", "date", "job"].forEach((id) => $(id).addEventListener("input", () => render()));
$("dims").addEventListener("change", () => render());
$("showDetails").addEventListener("change", () => render());
$("prec").addEventListener("change", () => render());
$("color").addEventListener("change", () => render());
$("bulkKeyline").addEventListener("change", () => {
  const type = $("bulkKeyline").value;
  if (type && $("boxType").value !== type) {
    $("boxType").value = type;
    $("boxType").dispatchEvent(new Event("change", { bubbles: true }));
  }
});
// choosing another keyline rebuilds its inputs and plays the draw-on animation
$("boxType").addEventListener("change", () => {
  const bulkKeyline = $("bulkKeyline");
  if (Array.from(bulkKeyline.options).some((option) => option.value === $("boxType").value)) {
    bulkKeyline.value = $("boxType").value;
  }
  activeKeylineCategory = keylineCategoryFor($("boxType").value);
  renderKeylinePicker();
  view.auto = true;
  applyKeylineDefaults($("boxType").value, true);
  buildKeylineInputs();
  render(true);
  updateBookmarkButton();
});

let designerTourStep = 0;
let designerTourTargets = [];
let designerTourReturnFocus = false;

function showDesignerTourStep(index) {
  const step = DESIGNER_TOUR_STEPS[index];
  if (!step) return;

  selectWorkspaceTab(step.workspace || "designer");
  designerTourTargets.forEach((target) => target.classList.remove("designer-tour-highlight"));
  designerTourStep = index;
  designerTourTargets = step.targets
    .map((selector) => document.querySelector(selector))
    .filter(Boolean);
  designerTourTargets.forEach((target) => target.classList.add("designer-tour-highlight"));

  $("designerTourProgress").textContent = `${index + 1} of ${DESIGNER_TOUR_STEPS.length}`;
  $("designerTourTitle").textContent = step.title;
  $("designerTourDescription").textContent = step.description;
  $("designerTourPrevious").disabled = index === 0;
  $("designerTourNext").textContent =
    index === DESIGNER_TOUR_STEPS.length - 1 ? "Finish" : "Next";

  designerTourTargets[0]?.scrollIntoView({
    behavior: "auto",
    block: "center",
    inline: "nearest",
  });
}

function startDesignerTour(returnFocus = false) {
  designerTourReturnFocus = returnFocus;
  const tour = $("designerTour");
  if (!tour.open) tour.show();
  $("designerHelp").setAttribute("aria-expanded", "true");
  showDesignerTourStep(0);
}

function closeDesignerTour() {
  designerTourTargets.forEach((target) => target.classList.remove("designer-tour-highlight"));
  designerTourTargets = [];
  const tour = $("designerTour");
  if (tour.open) tour.close();
  $("designerHelp").setAttribute("aria-expanded", "false");
  try {
    localStorage.setItem(DESIGNER_TOUR_KEY, "dismissed");
  } catch (_) { /* storage unavailable */ }
  if (designerTourReturnFocus) $("designerHelp").focus({ preventScroll: true });
  designerTourReturnFocus = false;
}

function initializeDesignerTour() {
  if ($("designerHelp").hidden) return;

  $("designerHelp").addEventListener("click", () => startDesignerTour(true));
  $("designerTourClose").addEventListener("click", closeDesignerTour);
  $("designerTourPrevious").addEventListener("click", () => {
    if (designerTourStep > 0) showDesignerTourStep(designerTourStep - 1);
  });
  $("designerTourNext").addEventListener("click", () => {
    if (designerTourStep === DESIGNER_TOUR_STEPS.length - 1) closeDesignerTour();
    else showDesignerTourStep(designerTourStep + 1);
  });
  document.addEventListener("keydown", (event) => {
    if ($("designerTour").open && event.key === "Escape") closeDesignerTour();
  });

  let dismissed = false;
  try {
    dismissed = localStorage.getItem(DESIGNER_TOUR_KEY) === "dismissed";
  } catch (_) { /* storage unavailable */ }
  if (!dismissed) window.requestAnimationFrame(() => startDesignerTour());
}

function initializeCarton3D() {
  const open = $("carton3dOpen");
  const close = $("carton3dClose");
  const viewer = $("carton3dViewer");
  const scene = $("carton3dScene");
  const rotate = (yaw, pitch = 0) => {
    carton3DView.yaw += yaw;
    carton3DView.pitch = Math.max(-1.15, Math.min(1.15, carton3DView.pitch + pitch));
    renderCarton3D();
  };

  open.addEventListener("click", () => {
    if (!current) return;
    viewer.hidden = false;
    open.hidden = true;
    open.setAttribute("aria-expanded", "true");
    animateCartonFold();
    scene.focus();
  });
  close.addEventListener("click", () => {
    cancelCarton3DFoldAnimation();
    viewer.hidden = true;
    open.hidden = false;
    open.setAttribute("aria-expanded", "false");
    open.focus();
  });
  $("carton3dReplay").addEventListener("click", animateCartonFold);
  viewer.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close.click();
  });
  $("carton3dRotateLeft").addEventListener("click", () => rotate(-Math.PI / 12));
  $("carton3dRotateRight").addEventListener("click", () => rotate(Math.PI / 12));
  $("carton3dZoomOut").addEventListener("click", () => adjustCarton3DZoom(1 / 1.15));
  $("carton3dZoomIn").addEventListener("click", () => adjustCarton3DZoom(1.15));

  scene.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    carton3DView.drag = { x: event.clientX, y: event.clientY };
    scene.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  scene.addEventListener("pointermove", (event) => {
    if (!carton3DView.drag) return;
    const dx = event.clientX - carton3DView.drag.x;
    const dy = event.clientY - carton3DView.drag.y;
    carton3DView.drag = { x: event.clientX, y: event.clientY };
    rotate(dx * 0.012, dy * 0.012);
  });
  scene.addEventListener("pointerup", () => { carton3DView.drag = null; });
  scene.addEventListener("pointercancel", () => { carton3DView.drag = null; });
  scene.addEventListener("wheel", (event) => {
    event.preventDefault();
    adjustCarton3DZoom(event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  scene.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") rotate(-Math.PI / 24);
    else if (event.key === "ArrowRight") rotate(Math.PI / 24);
    else if (event.key === "ArrowUp") rotate(0, -Math.PI / 24);
    else if (event.key === "ArrowDown") rotate(0, Math.PI / 24);
    else if (event.key === "+" || event.key === "=") adjustCarton3DZoom(1.15);
    else if (event.key === "-") adjustCarton3DZoom(1 / 1.15);
    else return;
    event.preventDefault();
  });
}

async function init() {
  initializeTheme();
  initializeWorkspaceTabs();
  initializeCarton3D();
  initializeDesignerTour();
  $("addBookmark").addEventListener("click", addBookmark);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js").catch((error) => {
      console.error("Could not enable offline Studio support:", error);
    });
  }
  const accountControls = $("appAccountControls");
  updateOfflineStatus(navigator.onLine ? "" : "Offline · changes are saved on this device.");
  let loadErrors = [];
  let catalogLoadedOnline = false;
  try {
    loadErrors = await loadKeylines("/api/keylines");
    catalogLoadedOnline = true;
  } catch (error) {
    await profileReady;
    if ((!navigator.onLine || error instanceof TypeError) && restoreOfflineCatalog()) {
      usingOfflineCatalog = true;
      updateOfflineStatus("Offline · using your last synced Studio data.");
    } else {
      console.error("Could not verify account access to keylines:", error);
      showError("Could not verify your account or load keylines. Please reload.");
      return;
    }
  }
  (window.PACKSTUDIO_LOCKED_KEYLINES || []).forEach((definition) => {
    LOCKED_KEYLINES[definition.id] = definition;
  });
  const plan = window.PACKSTUDIO_PLAN;
  const trialActive = window.PACKSTUDIO_TRIAL_ACTIVE === true;
  premiumFeaturesEnabled = plan === "premium";

  const hasSavedDimensionPreference = loadInputs();
  if (premiumFeaturesEnabled && !hasSavedDimensionPreference) {
    $("dims").checked = true;
  }
  fillBulkKeylineOptions();
  $("bulkGenerate").addEventListener("click", generateBulkKeylines);
  $("bulkSample").addEventListener("click", (event) => {
    event.currentTarget.href = `/api/keylines/bulk-template?unit=${encodeURIComponent($("unit").value)}`;
  });
  applyPremiumFeatureAccess();
  if (!Object.prototype.hasOwnProperty.call(KEYLINES, $("boxType").value)) $("boxType").value = "rsc";
  activeKeylineCategory = keylineCategoryFor($("boxType").value);
  renderKeylinePicker();
  await new Promise((resolve) =>
    window.requestAnimationFrame(() => window.setTimeout(resolve, 0)),
  );
  $("gridSpacing").value = $("unit").value === "in" ? (10 / 25.4).toFixed(3) : "10";
  $("date").value = todayISO(); // date is never persisted: always starts as today
  lastUnit = $("unit").value;
  applyKeylineDefaults($("boxType").value);
  buildKeylineInputs();
  render(true);
  hideEngineLoading();
  await profileReady;
  if (catalogLoadedOnline) cacheOnlineCatalog();

  if (typeof window.PACKSTUDIO_TRIAL_ENDS_AT === "string") {
    const expiresIn = Date.parse(window.PACKSTUDIO_TRIAL_ENDS_AT) - Date.now();
    if (Number.isFinite(expiresIn) && expiresIn > 0) {
      window.setTimeout(() => window.location.reload(), expiresIn);
    }
  }
  window.addEventListener("offline", () => {
    accountControls.hidden = true;
    updateOfflineStatus("Offline · changes are saved on this device.");
  });
  window.addEventListener("online", () => {
    accountControls.hidden =
      offlineShell || usingOfflineCatalog ||
      (window.PACKSTUDIO_PLAN !== "free" && window.PACKSTUDIO_PLAN !== "premium");
    if (offlineState.pending.length) syncPendingChanges();
    else updateOfflineStatus("Online.");
  });
  void checkAccountSession();
  window.setInterval(checkAccountSession, 10 * 60 * 1000);
  window.addEventListener("online", checkAccountSession);
  window.addEventListener("focus", checkAccountSession);
  updateOfflineStatus(navigator.onLine ? "" : "Offline · changes are saved on this device.");
  if (plan === "free" || plan === "premium") {
    accountControls.hidden = offlineShell || usingOfflineCatalog || !navigator.onLine;
    $("appAccountPlanLabel").textContent =
      trialActive
        ? "Free trial"
        : plan === "premium"
          ? "Premium account"
          : "Go Premium";
    $("appAccountPlan").setAttribute(
      "aria-label",
      trialActive
        ? "View free trial details"
        : plan === "premium"
          ? "View Premium account"
          : "Go Premium",
    );
    $("appLogOut").addEventListener("click", () => {
      if (offlineState.pending.length) {
        $("bookmarkStatus").textContent = "Reconnect and sync pending Studio changes before signing out.";
        return;
      }
      clearOfflineAccount();
      window.parent.postMessage(
        { type: "packstudio:sign-out" },
        window.location.origin,
      );
    });
  }
  window.PackStudioJobSheet.initializeJobSheet(jobSheetStudioContext);
  try {
    await loadBookmarks();
  } catch (error) {
    if ((!navigator.onLine || error instanceof TypeError) && offlineState.bookmarks.length) {
      offlineState.bookmarks = applyPendingBookmarkChanges(offlineState.bookmarks);
      renderBookmarks(offlineState.bookmarks);
      $("bookmarkStatus").textContent = "Showing bookmarks from this device.";
    } else if (!navigator.onLine || error instanceof TypeError) {
      renderBookmarks([]);
      $("bookmarkStatus").textContent = "No offline bookmarks are saved on this device yet.";
    } else {
      console.error("Could not load keyline bookmarks:", error);
      $("bookmarkStatus").textContent = error.message || "Could not load bookmarks.";
    }
  }
  bookmarkDataReady = true;
  updateBookmarkButton();
  if (loadErrors.length) console.warn("Keyline definitions not loaded:", loadErrors);
  if (navigator.onLine && offlineState.pending.length) syncPendingChanges();
}
init();
