import assert from "node:assert/strict";
import test from "node:test";
import { hasCompanyPlanAccess } from "../src/lib/billing.ts";

const now = new Date("2026-12-02T00:00:00.000Z");

test("grants company plan access during a valid trial", () => {
  assert.equal(
    hasCompanyPlanAccess(
      {
        subscriptions: [],
        premiumAccessGranted: false,
        trialEndsAt: new Date("2026-12-09T00:00:00.000Z"),
      },
      now,
    ),
    true,
  );
});

test("does not grant company plan access after trial expiry", () => {
  assert.equal(
    hasCompanyPlanAccess(
      {
        subscriptions: [],
        premiumAccessGranted: false,
        trialEndsAt: new Date("2026-12-01T00:00:00.000Z"),
      },
      now,
    ),
    false,
  );
});

test("grants company plan access for an active company subscription", () => {
  assert.equal(
    hasCompanyPlanAccess(
      {
        subscriptions: [{
          providerPlanId: "mpesa-monthly",
          status: "active",
          currentPeriodEnd: new Date("2027-01-02T00:00:00.000Z"),
          cancelAtPeriodEnd: false,
        }],
        premiumAccessGranted: false,
        trialEndsAt: null,
      },
      now,
    ),
    true,
  );
});

test("does not grant company plan access without an active entitlement", () => {
  assert.equal(
    hasCompanyPlanAccess(
      {
        subscriptions: [],
        premiumAccessGranted: false,
        trialEndsAt: null,
      },
      now,
    ),
    false,
  );
});
