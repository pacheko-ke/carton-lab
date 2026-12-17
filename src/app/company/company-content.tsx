import Link from "next/link";
import { redirect } from "next/navigation";
import BrandLogo from "@/app/brand-logo";
import SignOutButton from "@/app/sign-out-button";
import { requireVerifiedUser } from "@/lib/account";
import {
  DEFAULT_COMPANY_TRIAL_TAX_PIN,
  getCompanyMembership,
} from "@/lib/company";
import { hasPremiumSubscriptionAccess } from "@/lib/billing";
import {
  getCompanyCountryOptions,
  getCompanyCurrencyOptions,
  getCompanyTimeZoneGroups,
} from "@/lib/company-options";
import {
  createCompanyDeliveryDriver,
  createCompanyDeliveryRoute,
  createCompanyDeliveryVehicle,
  updateCompanyHrSettings,
  updateCompanyDetails,
  updateCompanyProductionSettings,
} from "./actions";
import { prisma } from "@/lib/prisma";
import { formatProductionEmployeeNumber } from "@/lib/production-hr-data";
import {
  formatProductionArtworkVersion,
  MAX_PRODUCTION_JOB_SHEET_SERIES_PREFIX_LENGTH,
  PRODUCTION_ARTWORK_VERSION_FORMATS,
} from "@/lib/production-data";
import { MAX_WAREHOUSE_PACKING_SIZE } from "@/lib/production-warehouse-data";
import CompanyLogoUpload from "./logo-upload";

type CompanyPageProps = {
  searchParams?: Promise<{
    updated?: string | string[];
    companyExists?: string | string[];
    hrSettingsUpdated?: string | string[];
    productionSettingsUpdated?: string | string[];
    "production-settings-updated"?: string | string[];
    taxPinRequired?: string | string[];
    deliverySetupUpdated?: string | string[];
  }>;
  embedded?: boolean;
};

export default async function CompanyContent({
  searchParams,
  embedded,
}: CompanyPageProps) {
  const [user, params] = await Promise.all([
    requireVerifiedUser(),
    searchParams ??
      Promise.resolve<{
        updated?: string | string[];
        companyExists?: string | string[];
        hrSettingsUpdated?: string | string[];
        productionSettingsUpdated?: string | string[];
        "production-settings-updated"?: string | string[];
        taxPinRequired?: string | string[];
        deliverySetupUpdated?: string | string[];
      }>({}),
  ]);
  const membership = await getCompanyMembership(user.id);
  if (!membership) redirect("/production/admin?view=account");
  if (membership.role !== "OWNER") redirect("/production/admin?view=account");

  const canManage = membership.role === "OWNER";
  const updated = params.updated === "1";
  const companyExists = params.companyExists === "1";
  const hrSettingsUpdated = params.hrSettingsUpdated === "1";
  const productionSettingsUpdated =
    params.productionSettingsUpdated === "1" ||
    params["production-settings-updated"] === "1";
  const company = membership.company;
  const [deliveryRoutes, deliveryDrivers, deliveryVehicles] = await Promise.all([
    prisma.productionDeliveryRoute.findMany({
      where: { workspaceId: company.id },
      orderBy: [{ name: "asc" }, { destination: "asc" }],
      select: { id: true, name: true, destination: true },
    }),
    prisma.productionDeliveryDriver.findMany({
      where: { workspaceId: company.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true, licenseNumber: true },
    }),
    prisma.productionDeliveryVehicle.findMany({
      where: { workspaceId: company.id },
      orderBy: { registration: "asc" },
      select: { id: true, registration: true, makeModel: true, capacity: true },
    }),
  ]);
  const deliverySetupUpdated = params.deliverySetupUpdated === "1";
  const isPaidCompanySubscription = hasPremiumSubscriptionAccess(
    company.subscriptions,
  );
  const needsTaxPin =
    isPaidCompanySubscription &&
    company.taxPin.trim().toUpperCase() === DEFAULT_COMPANY_TRIAL_TAX_PIN;
  const taxPinRequired = params.taxPinRequired === "1";
  const countryOptions = getCompanyCountryOptions(company.country);
  const timeZoneGroups = getCompanyTimeZoneGroups(company.timezone);
  const currencyOptions = getCompanyCurrencyOptions(company.currency);
  const CompanyShell = embedded ? "div" : "main";

  return (
    <CompanyShell
      className={`account-page account-page-company-workspace${embedded ? " account-page-embedded account-page-embedded-company" : ""}`}
    >
      {!embedded && (
        <header className="account-header">
          <Link href="/" className="brand-lockup" aria-label="PackStudio home">
            <BrandLogo className="brand-wordmark" />
          </Link>
          <nav className="account-header-links" aria-label="Company navigation">
            <Link href="/app" className="account-back-link">Back to Studio</Link>
            <Link href="/production/admin?view=account" className="account-back-link">Account</Link>
            <SignOutButton />
          </nav>
        </header>
      )}
      <section className="account-content">
        <div className="account-intro company-workspace-intro">
          <span className="eyebrow"><span /> COMPANY WORKSPACE</span>
          <h1>{company.name}</h1>
          <p>Company profile, employee setup, artwork labels and packing defaults for your PackStudio workspace.</p>
        </div>
        {updated && <p className="account-notice" role="status">Company details updated.</p>}
        {companyExists && (
          <p className="account-notice" role="status">This account already belongs to a company and cannot create another company workspace.</p>
        )}
        {hrSettingsUpdated && <p className="account-notice" role="status">Company HR settings updated.</p>}
        {productionSettingsUpdated && <p className="account-notice" role="status">Company production settings updated.</p>}
        {taxPinRequired && (
          <p className="account-notice" role="status">
            Enter your company tax PIN to save these details. The workspace remains available while you update it.
          </p>
        )}
        {deliverySetupUpdated && (
          <p className="account-notice" role="status">Delivery records updated and available in the dispatch form.</p>
        )}
        {needsTaxPin && (
          <p className="account-notice" role="status">
            Your company subscription is active. Replace the trial PIN with your company tax PIN; this reminder does not block workspace access.
          </p>
        )}

        <section className="account-profile-card company-details-card" aria-labelledby="company-details-heading">
          <div className="company-workspace-section-heading">
            <span className="account-plan-kicker">COMPANY DETAILS</span>
            <h2 id="company-details-heading">Business profile</h2>
          </div>
          {canManage ? (
            <form action={updateCompanyDetails} className="company-details-form">
              {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
              <label className="account-profile-field" htmlFor="company-name">
                Company name
                <input defaultValue={company.name} id="company-name" maxLength={120} name="name" required />
              </label>
              <label className="account-profile-field" htmlFor="company-country">
                Country
                <select defaultValue={company.country} id="company-country" name="country" required>
                  {countryOptions.map((country) => (
                    <option key={country.value} value={country.value}>{country.label}</option>
                  ))}
                </select>
              </label>
              <label className="account-profile-field" htmlFor="company-email">
                Company contact email
                <input defaultValue={company.contactEmail} id="company-email" maxLength={254} name="contactEmail" required type="email" />
              </label>
              <label className="account-profile-field" htmlFor="company-phone">
                Company phone
                <input defaultValue={company.contactPhone} id="company-phone" maxLength={40} name="contactPhone" type="tel" />
              </label>
              <label className="account-profile-field company-address-field" htmlFor="company-address">
                Address
                <textarea defaultValue={company.address} id="company-address" maxLength={300} name="address" rows={3} />
              </label>
              <label className="account-profile-field" htmlFor="company-timezone">
                Timezone
                <select defaultValue={company.timezone} id="company-timezone" name="timezone" required>
                  {timeZoneGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.options.map((timeZone) => (
                        <option key={timeZone.value} value={timeZone.value}>
                          {timeZone.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="account-profile-field" htmlFor="company-currency">
                Currency
                <select defaultValue={company.currency} id="company-currency" name="currency" required>
                  {currencyOptions.map((currency) => (
                    <option key={currency.value} value={currency.value}>
                      {currency.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="account-profile-field" htmlFor="company-plate-cost-rate">
                Origination cost per square inch
                <span>Used by the Plate Cost calculator for all company origination quotes.</span>
                <input
                  defaultValue={company.plateCostPerSquareInch.toString()}
                  id="company-plate-cost-rate"
                  min="0"
                  name="plateCostPerSquareInch"
                  required
                  step="0.0001"
                  type="number"
                />
              </label>
              <CompanyLogoUpload />
              <label className="account-profile-field" htmlFor="company-tax-pin">
                Company tax PIN
                <span>
                  {isPaidCompanySubscription
                    ? "Replace the trial placeholder with your actual tax PIN."
                    : `Trial default: ${DEFAULT_COMPANY_TRIAL_TAX_PIN}. You can enter your tax PIN now or after subscribing.`}
                </span>
                <input
                  autoComplete="off"
                  defaultValue={company.taxPin}
                  id="company-tax-pin"
                  maxLength={40}
                  name="taxPin"
                  required
                />
              </label>
              <button className="button button-large company-save-button" type="submit">Save company details</button>
            </form>
          ) : (
            <dl className="account-company-details">
              <div><dt>Country</dt><dd>{company.country}</dd></div>
              <div><dt>Contact email</dt><dd>{company.contactEmail}</dd></div>
              <div><dt>Phone</dt><dd>{company.contactPhone || "—"}</dd></div>
              <div><dt>Address</dt><dd>{company.address || "—"}</dd></div>
              <div><dt>Timezone</dt><dd>{company.timezone}</dd></div>
              <div><dt>Currency</dt><dd>{company.currency}</dd></div>
            </dl>
          )}
        </section>

        <section className="account-profile-card company-hr-settings-card" aria-labelledby="company-hr-settings-heading">
          <div className="company-workspace-section-heading">
            <span className="account-plan-kicker">HR CONFIGURATION</span>
            <h2 id="company-hr-settings-heading">Employee setup</h2>
            <p>Configure employee number sequencing and the options used by your employee register.</p>
          </div>
          {canManage ? (
            <form action={updateCompanyHrSettings} className="company-details-form company-hr-settings-form">
              {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
              <div className="account-profile-field company-employee-number-setting">
                Employee number format
                <span>Company prefix uses the first three letters of the company name.</span>
                <strong>{formatProductionEmployeeNumber(company.name, company.employeeNumberNext)}</strong>
              </div>
              <label className="account-profile-field" htmlFor="company-employee-number-next">
                Next employee number
                <span>Change this to control the next number assigned.</span>
                <input
                  id="company-employee-number-next"
                  max="2147483646"
                  min="1"
                  name="employeeNumberNext"
                  required
                  type="number"
                  defaultValue={company.employeeNumberNext}
                />
              </label>
              <label className="account-profile-field" htmlFor="company-hr-departments">
                Departments
                <span>Enter one department per line.</span>
                <textarea
                  id="company-hr-departments"
                  maxLength={8192}
                  name="hrDepartments"
                  rows={5}
                  defaultValue={company.hrDepartments.join("\n")}
                />
              </label>
              <label className="account-profile-field" htmlFor="company-hr-job-titles">
                Job titles
                <span>Enter one title per line. Titles are available for employee records, member assignments, and invitations.</span>
                <textarea
                  id="company-hr-job-titles"
                  maxLength={8192}
                  name="hrJobTitles"
                  rows={5}
                  defaultValue={company.hrJobTitles.join("\n")}
                />
              </label>
              <label className="account-profile-field" htmlFor="company-hr-work-areas">
                Work areas
                <span>Enter one work area per line.</span>
                <textarea
                  id="company-hr-work-areas"
                  maxLength={8192}
                  name="hrWorkAreas"
                  rows={5}
                  defaultValue={company.hrWorkAreas.join("\n")}
                />
              </label>
              <button className="button button-large company-save-button" type="submit">Save HR settings</button>
            </form>
          ) : (
            <dl className="account-company-details">
              <div><dt>Next employee number</dt><dd>{formatProductionEmployeeNumber(company.name, company.employeeNumberNext)}</dd></div>
              <div><dt>Departments</dt><dd>{company.hrDepartments.join(", ") || "Not configured"}</dd></div>
              <div><dt>Job titles</dt><dd>{company.hrJobTitles.join(", ") || "Not configured"}</dd></div>
              <div><dt>Work areas</dt><dd>{company.hrWorkAreas.join(", ") || "Not configured"}</dd></div>
            </dl>
          )}
        </section>

        <section className="account-profile-card company-hr-settings-card company-production-settings-card" aria-labelledby="company-production-settings-heading">
          <div className="company-workspace-section-heading">
            <span className="account-plan-kicker">PRODUCTION DEFAULTS</span>
            <h2 id="company-production-settings-heading">Artwork and packing</h2>
            <p>Set shared artwork labels and default carton packing quantities for new warehouse receipts.</p>
          </div>
          <form action={updateCompanyProductionSettings} className="company-details-form company-hr-settings-form">
            {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
            <label className="account-profile-field" htmlFor="company-artwork-version-format">
              Artwork version format
              <span>Controls how artwork version numbers are displayed across the production workspace.</span>
              <select
                defaultValue={company.artworkVersionFormat}
                id="company-artwork-version-format"
                name="artworkVersionFormat"
                required
              >
                {PRODUCTION_ARTWORK_VERSION_FORMATS.map((format) => (
                  <option key={format.value} value={format.value}>{format.label}</option>
                ))}
              </select>
            </label>
            <label className="account-profile-field" htmlFor="company-job-sheet-series-prefix">
              Job sheet series prefix
              <span>New job sheets keep the current date and random-suffix format. Existing job numbers are not changed.</span>
              <input
                defaultValue={company.jobSheetSeriesPrefix}
                id="company-job-sheet-series-prefix"
                maxLength={MAX_PRODUCTION_JOB_SHEET_SERIES_PREFIX_LENGTH}
                name="jobSheetSeriesPrefix"
                pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*"
                required
                title="Use letters and numbers, with optional hyphens between groups."
              />
            </label>
            <label className="account-profile-field" htmlFor="company-warehouse-units-per-bundle">
              Cartons per bundle
              <span>Default for each new warehouse receipt; it remains editable on the receipt.</span>
              <input
                defaultValue={company.warehouseUnitsPerBundle}
                id="company-warehouse-units-per-bundle"
                max={MAX_WAREHOUSE_PACKING_SIZE}
                min="1"
                name="warehouseUnitsPerBundle"
                required
                type="number"
              />
            </label>
            <label className="account-profile-field" htmlFor="company-warehouse-bundles-per-pallet">
              Bundles per pallet
              <span>Default pallet capacity in bundles; it remains editable on the receipt.</span>
              <input
                defaultValue={company.warehouseBundlesPerPallet}
                id="company-warehouse-bundles-per-pallet"
                max={MAX_WAREHOUSE_PACKING_SIZE}
                min="1"
                name="warehouseBundlesPerPallet"
                required
                type="number"
              />
            </label>
            <div className="account-profile-field company-employee-number-setting">
              Example artwork label
              <strong>{formatProductionArtworkVersion(1, company.artworkVersionFormat)}</strong>
            </div>
            <div className="account-profile-field company-employee-number-setting">
              Example future job sheet number
              <strong>{company.jobSheetSeriesPrefix}-YYYYMMDD-XXXXXX</strong>
            </div>
            <button className="button button-large company-save-button" type="submit">Save production defaults</button>
          </form>
        </section>

        <section className="account-profile-card company-delivery-setup-card" aria-labelledby="company-delivery-setup-heading">
          <div className="company-workspace-section-heading">
            <span className="account-plan-kicker">DELIVERY SETUP</span>
            <h2 id="company-delivery-setup-heading">Routes, drivers and vehicles</h2>
            <p>Register delivery resources here so dispatchers can select them from the packing and dispatch form.</p>
          </div>
          <div className="company-delivery-setup-groups">
            <section className="company-delivery-setup-group" aria-labelledby="company-delivery-routes-heading">
              <h3 id="company-delivery-routes-heading">Routes</h3>
              <form action={createCompanyDeliveryRoute} className="company-delivery-setup-form">
                {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
                <label className="account-profile-field" htmlFor="company-delivery-route-name">
                  Route name
                  <input id="company-delivery-route-name" maxLength={100} name="routeName" required />
                </label>
                <label className="account-profile-field" htmlFor="company-delivery-route-destination">
                  Destination or area
                  <input id="company-delivery-route-destination" maxLength={200} name="routeDestination" required />
                </label>
                <button className="button company-delivery-setup-submit" type="submit">Add route</button>
              </form>
              {deliveryRoutes.length ? (
                <ul className="company-delivery-record-list">
                  {deliveryRoutes.map((route) => (
                    <li key={route.id}><strong>{route.name}</strong><span>{route.destination}</span></li>
                  ))}
                </ul>
              ) : <p className="company-delivery-empty">No routes registered yet.</p>}
            </section>

            <section className="company-delivery-setup-group" aria-labelledby="company-delivery-drivers-heading">
              <h3 id="company-delivery-drivers-heading">Drivers</h3>
              <form action={createCompanyDeliveryDriver} className="company-delivery-setup-form">
                {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
                <label className="account-profile-field" htmlFor="company-delivery-driver-name">
                  Driver name
                  <input id="company-delivery-driver-name" maxLength={120} name="driverName" required />
                </label>
                <label className="account-profile-field" htmlFor="company-delivery-driver-phone">
                  Phone
                  <input id="company-delivery-driver-phone" maxLength={40} name="driverPhone" required type="tel" />
                </label>
                <label className="account-profile-field" htmlFor="company-delivery-driver-license">
                  License number
                  <input id="company-delivery-driver-license" maxLength={60} name="driverLicenseNumber" required />
                </label>
                <button className="button company-delivery-setup-submit" type="submit">Add driver</button>
              </form>
              {deliveryDrivers.length ? (
                <ul className="company-delivery-record-list">
                  {deliveryDrivers.map((driver) => (
                    <li key={driver.id}>
                      <strong>{driver.name}</strong>
                      <span>{driver.phone} · License {driver.licenseNumber}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="company-delivery-empty">No drivers registered yet.</p>}
            </section>

            <section className="company-delivery-setup-group" aria-labelledby="company-delivery-vehicles-heading">
              <h3 id="company-delivery-vehicles-heading">Vehicles</h3>
              <form action={createCompanyDeliveryVehicle} className="company-delivery-setup-form">
                {embedded && <input name="embeddedDashboard" type="hidden" value="true" />}
                <label className="account-profile-field" htmlFor="company-delivery-vehicle-registration">
                  Registration
                  <input id="company-delivery-vehicle-registration" maxLength={40} name="vehicleRegistration" required />
                </label>
                <label className="account-profile-field" htmlFor="company-delivery-vehicle-model">
                  Make and model
                  <input id="company-delivery-vehicle-model" maxLength={100} name="vehicleMakeModel" required />
                </label>
                <label className="account-profile-field" htmlFor="company-delivery-vehicle-capacity">
                  Capacity
                  <input id="company-delivery-vehicle-capacity" maxLength={80} name="vehicleCapacity" placeholder="e.g. 3 tonnes or 20 pallets" required />
                </label>
                <button className="button company-delivery-setup-submit" type="submit">Register vehicle</button>
              </form>
              {deliveryVehicles.length ? (
                <ul className="company-delivery-record-list">
                  {deliveryVehicles.map((vehicle) => (
                    <li key={vehicle.id}>
                      <strong>{vehicle.registration} · {vehicle.makeModel}</strong>
                      <span>Capacity: {vehicle.capacity}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="company-delivery-empty">No vehicles registered yet.</p>}
            </section>
          </div>
        </section>

      </section>
    </CompanyShell>
  );
}
