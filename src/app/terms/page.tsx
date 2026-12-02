import Link from "next/link";
import BrandLogo from "../brand-logo";

export default function TermsPage() {
  return (
    <main className="legal-page">
      <header className="site-header">
        <Link href="/" className="brand-lockup" aria-label="PackStudio home">
          <BrandLogo className="brand-wordmark" />
        </Link>
        <Link href="/" className="back-link">
          Home
        </Link>
      </header>

      <article className="terms-content">
        <div className="eyebrow"><span /> PACKSTUDIO POLICIES</div>
        <h1>Terms of Use</h1>
        <p className="terms-effective-date">Effective date: December 2, 2026</p>
        <p>
          These Terms of Use (“Terms”) apply to PackStudio,
          including its website, packaging design Studio, manufacturing ERP,
          company workspace, templates, digital job records, machine data
          capture, insights, and exported files (the “Service”). By accessing
          or using the Service, you agree to these Terms. If you do not agree,
          do not use the Service.
        </p>

        <section>
          <h2>1. Accounts</h2>
          <p>
            You must be legally able to enter into an agreement to use the
            Service. You are responsible for keeping your sign-in credentials
            secure and for activity under your account. Keep your account
            information accurate and notify us if you believe your account has
            been accessed without permission.
          </p>
        </section>

        <section>
          <h2>2. The Service and acceptable use</h2>
          <p>
            PackStudio provides digital packaging design and manufacturing
            tools. Depending on your plan and permissions, the Service may let
            you create carton keylines, manage digital artwork and job sheets,
            plan production, record activity at machine stations, and review
            operational insights. Physical artwork or paper job sheets are not
            required to use these digital workflows. You may use the Service
            for lawful personal or business work.
          </p>
          <p>You must not use the Service to:</p>
          <ul>
            <li>break the law or violate another person&apos;s rights;</li>
            <li>
              interfere with, disrupt, probe, or attempt unauthorized access to
              the Service or its infrastructure;
            </li>
            <li>
              upload malicious code, abuse automated requests, or impair the
              Service for other users; or
            </li>
            <li>
              copy, extract, or resell the Service or its keyline catalog to
              build or supply a competing service, except where applicable law
              does not allow that restriction.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. Free access, trials, and subscriptions</h2>
          <p>
            Eligible new accounts receive a seven-day trial of the full Studio
            and ERP feature set. No payment method is required to begin the
            trial, and the trial does not automatically convert to a paid
            subscription. To use company ERP features, create a company
            workspace during your eligible trial or join a workspace with an
            active trial or Company plan. When the trial ends, Free Studio
            access remains available; advanced Studio tools require an active
            Designer or Company plan, and company ERP access requires an
            active Company plan. Trial availability may be limited for
            accounts that existed before this offer.
          </p>
          <p>
            The prices currently advertised are Free at $0 USD per month,
            Designer at $10 USD per month, and Company at $150 USD per company
            per month. Designer includes advanced Studio tools. Company is
            shared by a company workspace and includes the full Studio and ERP
            suite and available company-specific feature and workspace
            customizations. The company owner manages Company plan billing.
            Each member’s workspace access remains subject to their assigned
            permissions. The plan, price, billing period, and payment terms
            presented at checkout apply to your purchase; review them before
            confirming.
          </p>
          <p>
            If the owner subscribes during a trial, the paid subscription
            starts immediately and the first charge is made then. Card
            subscriptions renew monthly until canceled. The owner can cancel
            through the account; cancellation stops future renewals, while
            access already paid for remains until the end of the current
            billing period. Any non-recurring payment option will be described
            at checkout and does not renew unless checkout expressly says
            otherwise. Paystack processes card payments and may have separate
            terms that apply. Refunds and other billing rights are subject to
            applicable law and terms shown at checkout.
          </p>
        </section>

        <section>
          <h2>4. Your content and generated files</h2>
          <p>
            You retain your rights to artwork, job information, machine
            entries, and other content you provide. You are responsible for
            having the rights needed to use that content and for the accuracy
            of information you enter. If you submit or transmit content through
            the Service, you allow PackStudio to use it only as needed to
            provide, secure, and support the features you request.
          </p>
          <p>
            You may use the files you create or export for your own projects,
            subject to these Terms and any rights in materials you add. The
            Service and its built-in software, templates, and catalog remain
            PackStudio&apos;s or its licensors&apos; property; using the Service
            does not transfer ownership of those materials to you.
          </p>
        </section>

        <section>
          <h2>5. Review designs before production</h2>
          <p>
            Keylines and exports are generated as design aids. You must review
            dimensions, units, allowances, scaling, material requirements, and
            machine compatibility before printing, manufacturing, or relying on
            an output. PackStudio does not certify that a design complies with a
            particular packaging standard or is suitable for a specific
            production process.
          </p>
          <p>
            Production insights are based on information recorded in the
            Service. Their accuracy and timing depend on the data entered,
            machine connectivity, and other operational conditions. Verify
            important production decisions against your records and on-site
            conditions.
          </p>
        </section>

        <section>
          <h2>6. Changes and availability</h2>
          <p>
            We may update, suspend, or discontinue parts of the Service to
            maintain or improve it, or for security, legal, or operational
            reasons. We may suspend or restrict an account that materially
            violates these Terms or puts the Service or others at risk.
          </p>
        </section>

        <section>
          <h2>7. Disclaimers and liability</h2>
          <p>
            To the extent allowed by law, the Service is provided “as is” and
            “as available,” without a promise that it will be uninterrupted,
            error-free, or suitable for every purpose. You remain responsible
            for checking files before production.
          </p>
          <p>
            To the extent permitted by law, PackStudio is not responsible for
            indirect or consequential losses, including lost profits, lost
            data, or production losses arising from use of the Service. Nothing
            in these Terms excludes liability or consumer rights that cannot
            legally be excluded or limited.
          </p>
        </section>

        <section>
          <h2>8. Changes to these Terms</h2>
          <p>
            We may revise these Terms as the Service changes or as required by
            law. The effective date above shows when this version took effect.
            If you continue using the Service after revised Terms take effect,
            that use is subject to the revised Terms. If you do not agree, stop
            using the Service and cancel any paid subscription.
          </p>
        </section>

        <p>
          These Terms do not limit any rights you have under laws that apply to
          you. Questions about the Terms can be raised through the contact
          channel made available by PackStudio.
        </p>
      </article>

      <footer className="site-footer">
        <Link href="/" className="brand-lockup footer-brand" aria-label="PackStudio home">
          <BrandLogo className="brand-wordmark" />
        </Link>
        <span>Terms of Use</span>
        <nav className="site-footer-meta" aria-label="Footer">
          <Link href="/terms">Terms of Use</Link>
          <span>© 2026 PackStudio</span>
          <Link href="/">Home</Link>
        </nav>
      </footer>
    </main>
  );
}
