import { Suspense } from "react";
import Link from "next/link";
import { requireAdminUser } from "@/lib/admin";
import { MPESA_PROVIDER_PLAN_ID } from "@/lib/billing";
import { getEmailCampaignAudienceCounts } from "@/lib/email-campaigns";
import { prisma } from "@/lib/prisma";
import EmailCampaignComposer from "./email-campaign-composer";
import MetricsLineChart from "./metrics-line-chart";
import BrandLogo from "../brand-logo";
import SignOutButton from "@/app/sign-out-button";

const dateFormatter = new Intl.DateTimeFormat("en-KE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Nairobi",
});

type AdminPageProps = {
  searchParams: Promise<{
    campaign?: string | string[];
    recipients?: string | string[];
  }>;
};

function formatDate(value: Date | null) {
  return value ? dateFormatter.format(value) : "—";
}

function formatAmount(amount: number, currency: string) {
  const divisor = currency === "USD" ? 100 : 1;
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "USD" ? 2 : 0,
  }).format(amount / divisor);
}

function formatCheckoutAmount(amount: number, currency: string) {
  const minorAmount = currency === "USD" ? amount * 100 : amount;
  return formatAmount(minorAmount, currency);
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <article className="admin-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

export default function AdminPage(props: AdminPageProps) {
  return (
    <Suspense
      fallback={
        <main className="account-page admin-page" aria-busy="true">
          <div className="admin-content">Loading system metrics…</div>
        </main>
      }
    >
      <AdminDashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function AdminDashboard({ searchParams }: AdminPageProps) {
  await requireAdminUser();
  const params = await searchParams;
  const recipientCount =
    typeof params.recipients === "string" &&
    /^\d+$/.test(params.recipients)
      ? Number(params.recipients)
      : null;
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const activePeriod = { gt: now };
  const paystackPlanCode = process.env.PAYSTACK_PLAN_CODE;
  const activeStatuses = {
    OR: [
      { status: "active", cancelAtPeriodEnd: false },
      { status: "cancelled", cancelAtPeriodEnd: true },
    ],
  };

  const [
    totalAccounts,
    verifiedAccounts,
    premiumAccounts,
    unverifiedAccounts,
    accountsWithoutCompany,
    companyWorkspaces,
    companyMembers,
    pendingInvitations,
    activePaystackSubscriptions,
    activeMpesaSubscriptions,
    endingSubscriptions,
    attentionSubscriptions,
    pendingCheckouts,
    successfulPayments,
    failedPayments,
    paymentTotals,
    recentPayments,
    recentSubscriptions,
    recentCheckouts,
    emailAudienceCounts,
    paymentTrendRows,
    productionTrendRows,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { emailVerified: { not: null } } }),
    prisma.user.count({
      where: {
        OR: [
          { premiumAccessGranted: true },
          {
            subscriptions: {
              some: {
                ...activeStatuses,
                currentPeriodEnd: activePeriod,
              },
            },
          },
        ],
      },
    }),
    prisma.user.count({ where: { emailVerified: null } }),
    prisma.user.count({ where: { companyMembership: { is: null } } }),
    prisma.company.count(),
    prisma.companyMembership.count(),
    prisma.companyInvitation.count({
      where: {
        acceptedAt: null,
        declinedAt: null,
        expiresAt: { gt: now },
      },
    }),
    paystackPlanCode
      ? prisma.subscription.count({
          where: {
            providerPlanId: paystackPlanCode,
            status: "active",
            cancelAtPeriodEnd: false,
            currentPeriodEnd: activePeriod,
          },
        })
      : Promise.resolve(0),
    prisma.subscription.count({
      where: {
        providerPlanId: MPESA_PROVIDER_PLAN_ID,
        status: "active",
        currentPeriodEnd: activePeriod,
      },
    }),
    prisma.subscription.count({
      where: {
        ...activeStatuses,
        cancelAtPeriodEnd: true,
        currentPeriodEnd: activePeriod,
      },
    }),
    prisma.subscription.count({ where: { status: "attention" } }),
    prisma.billingCheckout.count({
      where: { createdAt: { gte: thirtyDaysAgo } },
    }),
    prisma.billingPayment.count({
      where: { status: "success", paidAt: { gte: thirtyDaysAgo } },
    }),
    prisma.billingPayment.count({
      where: { status: "failed", createdAt: { gte: thirtyDaysAgo } },
    }),
    prisma.billingPayment.groupBy({
      by: ["currency"],
      where: { status: "success", paidAt: { gte: thirtyDaysAgo } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.billingPayment.findMany({
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 12,
      select: {
        provider: true,
        providerTransactionId: true,
        paymentMethod: true,
        status: true,
        amount: true,
        currency: true,
        paidAt: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.subscription.findMany({
      orderBy: { updatedAt: "desc" },
      take: 12,
      select: {
        providerPlanId: true,
        id: true,
        status: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
        updatedAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.billingCheckout.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        txRef: true,
        paymentMethod: true,
        amount: true,
        currency: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    getEmailCampaignAudienceCounts(),
    prisma.$queryRaw<Array<{ bucket: Date; status: string; count: number }>>`
      SELECT date_trunc('day', "createdAt")::date AS bucket,
        status,
        COUNT(*)::int AS count
      FROM "BillingPayment"
      WHERE "createdAt" >= ${thirtyDaysAgo}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ bucket: Date; category: string; count: number }>>`
      SELECT bucket, category, SUM(count)::int AS count
      FROM (
        SELECT date_trunc('week', "createdAt")::date AS bucket,
          'Jobs'::text AS category, COUNT(*)::int AS count
        FROM "ProductionJob"
        WHERE "createdAt" >= ${new Date(now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000)}
        GROUP BY 1
        UNION ALL
        SELECT date_trunc('week', "createdAt")::date AS bucket,
          'Quotes'::text AS category, COUNT(*)::int AS count
        FROM "ProductionQuote"
        WHERE "createdAt" >= ${new Date(now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000)}
        GROUP BY 1
        UNION ALL
        SELECT date_trunc('week', "createdAt")::date AS bucket,
          'Invoices'::text AS category, COUNT(*)::int AS count
        FROM "ProductionInvoice"
        WHERE "createdAt" >= ${new Date(now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000)}
        GROUP BY 1
      ) AS weekly_activity
      GROUP BY bucket, category
      ORDER BY bucket ASC, category ASC
    `,
  ]);
  const dateKey = (date: Date) => date.toISOString().slice(0, 10);
  const shortDate = new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const paymentDates = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(now);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - 29);
    date.setUTCDate(date.getUTCDate() + index);
    return date;
  });
  const paymentTrend = [
    { label: "Successful", color: "#49c9a2", values: [] as number[] },
    { label: "Failed", color: "#f17f83", values: [] as number[] },
  ];
  const paymentCounts = new Map(
    paymentTrendRows.map((row) => [`${dateKey(row.bucket)}:${row.status}`, row.count]),
  );
  paymentDates.forEach((date) => {
    const key = dateKey(date);
    paymentTrend[0].values.push(paymentCounts.get(`${key}:success`) ?? 0);
    paymentTrend[1].values.push(paymentCounts.get(`${key}:failed`) ?? 0);
  });
  const currentWeek = new Date(now);
  currentWeek.setUTCHours(0, 0, 0, 0);
  currentWeek.setUTCDate(currentWeek.getUTCDate() - ((currentWeek.getUTCDay() + 6) % 7));
  const productionWeeks = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(currentWeek);
    date.setUTCDate(date.getUTCDate() - (11 - index) * 7);
    return date;
  });
  const productionCounts = new Map(
    productionTrendRows.map((row) => [`${dateKey(row.bucket)}:${row.category}`, row.count]),
  );
  const productionTrend = ["Jobs", "Quotes", "Invoices"].map((category, index) => ({
    label: category,
    color: ["#55b9f2", "#c491f0", "#f4b95f"][index],
    values: productionWeeks.map((date) => productionCounts.get(`${dateKey(date)}:${category}`) ?? 0),
  }));
  const paymentRevenue = paymentTotals
    .map(
      (total) =>
        `${formatAmount(total._sum.amount ?? 0, total.currency)} (${total._count._all})`,
    )
    .join(" · ") || "No confirmed payments";

  return (
    <main className="account-page admin-page">
      <header className="account-header admin-header">
        <Link href="/" className="brand-lockup" aria-label="PackStudio home">
          <BrandLogo className="brand-wordmark" />
        </Link>
        <nav className="account-header-links" aria-label="Admin navigation">
          <Link href="/production/admin?view=account" className="account-back-link">
            Account
          </Link>
          <Link href="/admin/access-control" className="account-back-link">
            Access control
          </Link>
          <Link href="/app" className="account-back-link">
            Studio
          </Link>
          <SignOutButton />
        </nav>
      </header>

      <section className="admin-content">
        <div className="account-intro">
          <span className="eyebrow"><span /> SYSTEM OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>
            Account verification, company adoption, Studio and production usage,
            Premium access, and billing activity.
          </p>
        </div>

        <section
          id="system-metrics"
          className="admin-panel admin-metrics-panel"
          aria-label="Account, company and billing metrics"
        >
          <div className="admin-panel-heading">
            <div>
              <span className="account-plan-kicker">PLATFORM OVERVIEW</span>
              <h2>Accounts, workspaces and billing</h2>
            </div>
            <span>Payments and checkouts cover the last 30 days</span>
          </div>
          <div className="admin-metrics">
            <Metric label="Accounts" value={totalAccounts} />
            <Metric label="Verified accounts" value={verifiedAccounts} detail={`${totalAccounts ? Math.round(verifiedAccounts / totalAccounts * 100) : 0}% of accounts`} />
            <Metric label="Unverified accounts" value={unverifiedAccounts} />
            <Metric label="Accounts without a company" value={accountsWithoutCompany} />
            <Metric label="Company workspaces" value={companyWorkspaces} />
            <Metric label="Company members" value={companyMembers} />
            <Metric label="Pending invitations" value={pendingInvitations} />
            <Metric label="Premium access" value={premiumAccounts} />
            <Metric
              label="Active Paystack subscriptions"
              value={activePaystackSubscriptions}
            />
            <Metric
              label="Active M-Pesa periods"
              value={activeMpesaSubscriptions}
            />
            <Metric
              label="Subscriptions ending"
              value={endingSubscriptions}
            />
            <Metric label="Payment attention" value={attentionSubscriptions} />
            <Metric
              label="Checkouts started (30d)"
              value={pendingCheckouts}
            />
            <Metric
              label="Successful payments (30d)"
              value={successfulPayments}
              detail={
                paymentRevenue === "No confirmed payments"
                  ? paymentRevenue
                  : `Collected: ${paymentRevenue}`
              }
            />
            <Metric label="Failed payments (30d)" value={failedPayments} />
          </div>
        </section>

        <section className="admin-panel" aria-labelledby="metrics-charts-heading">
          <div className="admin-panel-heading">
            <div>
              <span className="account-plan-kicker">TRENDS</span>
              <h2 id="metrics-charts-heading">Activity over time</h2>
            </div>
            <span>Daily payments and weekly production records</span>
          </div>
          <div className="admin-chart-grid">
            <MetricsLineChart
              title="Payment outcomes"
              description="Billing payment records per day · last 30 days"
              labels={paymentDates.map((date) => shortDate.format(date))}
              series={paymentTrend}
            />
            <MetricsLineChart
              title="Production activity"
              description="Jobs, quotes and invoices created per week · last 12 weeks"
              labels={productionWeeks.map((date) => shortDate.format(date))}
              series={productionTrend}
            />
          </div>
        </section>

        <section className="admin-panel" aria-labelledby="email-campaign-heading">
          <div className="admin-panel-heading">
            <div>
              <span className="account-plan-kicker">EMAILS</span>
              <h2 id="email-campaign-heading">Product email campaign</h2>
            </div>
            <span>Only verified, subscribed recipients</span>
          </div>
          {(!process.env.RESEND_API_KEY ||
            !process.env.RESEND_FROM_EMAIL ||
            !process.env.CRON_SECRET) && (
            <p className="account-billing-unavailable" role="status">
              Email delivery requires RESEND_API_KEY, a verified
              RESEND_FROM_EMAIL, and CRON_SECRET.
            </p>
          )}
          {params.campaign === "queued" && recipientCount !== null && (
            <p className="account-notice" role="status">
              Campaign queued for {recipientCount} eligible recipient
              {recipientCount === 1 ? "" : "s"}.
            </p>
          )}
          <EmailCampaignComposer audienceCounts={emailAudienceCounts} />
        </section>

        <section className="admin-panel" aria-labelledby="payments-heading">
          <div className="admin-panel-heading">
            <div>
              <span className="account-plan-kicker">BILLING</span>
              <h2 id="payments-heading">Recent payments</h2>
            </div>
            <span>Successful and failed charges</span>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Transaction</th>
                  <th scope="col">Paid at</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((payment) => (
                  <tr key={payment.providerTransactionId}>
                    <td>
                      {payment.user.name || payment.user.email || "Unknown"}
                      {payment.user.name && payment.user.email && (
                        <small>{payment.user.email}</small>
                      )}
                    </td>
                    <td>{payment.provider} · {payment.paymentMethod}</td>
                    <td>{formatAmount(payment.amount, payment.currency)}</td>
                    <td>
                      <span className={`admin-status is-${payment.status}`}>
                        {payment.status}
                      </span>
                    </td>
                    <td className="admin-reference">
                      {payment.providerTransactionId}
                    </td>
                    <td>{formatDate(payment.paidAt)}</td>
                  </tr>
                ))}
                {recentPayments.length === 0 && (
                  <tr>
                    <td colSpan={6}>No payment events recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="admin-panel-note">
            Transaction tracking begins after billing-payment migrations are
            deployed. Earlier payments are not available in the current data.
          </p>
        </section>

        <div className="admin-columns">
          <section className="admin-panel" aria-labelledby="subscriptions-heading">
            <div className="admin-panel-heading">
              <div>
                <span className="account-plan-kicker">ACCESS</span>
                <h2 id="subscriptions-heading">Recent subscriptions</h2>
              </div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Customer</th>
                    <th scope="col">Plan / provider</th>
                    <th scope="col">Status</th>
                    <th scope="col">Period ends</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSubscriptions.map((subscription) => (
                    <tr
                      key={subscription.id}
                    >
                      <td>
                        {subscription.user.name ||
                          subscription.user.email ||
                          "Unknown"}
                        {subscription.user.name && subscription.user.email && (
                          <small>{subscription.user.email}</small>
                        )}
                      </td>
                      <td>
                        {subscription.providerPlanId === MPESA_PROVIDER_PLAN_ID
                          ? "M-Pesa"
                          : subscription.providerPlanId === paystackPlanCode
                            ? "Paystack"
                            : "Other"}
                      </td>
                      <td>
                        {subscription.cancelAtPeriodEnd
                          ? "ending"
                          : subscription.status}
                      </td>
                      <td>{formatDate(subscription.currentPeriodEnd)}</td>
                    </tr>
                  ))}
                  {recentSubscriptions.length === 0 && (
                    <tr>
                      <td colSpan={4}>No subscriptions recorded.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-panel" aria-labelledby="checkouts-heading">
            <div className="admin-panel-heading">
              <div>
                <span className="account-plan-kicker">CHECKOUTS</span>
                <h2 id="checkouts-heading">Recent attempts</h2>
              </div>
              <span>Last 30 days</span>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Customer</th>
                    <th scope="col">Method</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Started</th>
                  </tr>
                </thead>
                <tbody>
                  {recentCheckouts.map((checkout) => (
                    <tr key={checkout.txRef}>
                      <td>
                        {checkout.user.name || checkout.user.email || "Unknown"}
                        {checkout.user.name && checkout.user.email && (
                          <small>{checkout.user.email}</small>
                        )}
                      </td>
                      <td>{checkout.paymentMethod}</td>
                      <td>
                        {formatCheckoutAmount(checkout.amount, checkout.currency)}
                      </td>
                      <td>{formatDate(checkout.createdAt)}</td>
                    </tr>
                  ))}
                  {recentCheckouts.length === 0 && (
                    <tr>
                      <td colSpan={4}>No checkout attempts in the last 30 days.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
