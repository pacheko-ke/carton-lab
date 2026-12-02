import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import BrandLogo from "./brand-logo";

export const metadata: Metadata = {
  title: "PackStudio | Packaging Studio & Manufacturing ERP",
  description:
    "Design carton keylines, digitize artwork and job sheets, and turn machine data into immediate production insights. Try Studio + ERP free for 7 days.",
  keywords: [
    "carton keyline generator",
    "box dieline generator",
    "carton dieline software",
    "packaging design software",
    "packaging manufacturing ERP",
    "production planning software",
    "carton factory management",
    "FEFCO 0201 keyline",
    "FEFCO 0203 glue flap",
    "bulk carton keyline generator",
    "packaging dieline export",
  ],
  openGraph: {
    title: "PackStudio | Packaging Studio & Manufacturing ERP",
    description:
      "Skip paper job sheets. Capture production data at the machine and see immediate insights, alongside carton design and factory ERP. Try free for 7 days.",
    type: "website",
  },
};

const features = [
  {
    number: "01",
    title: "Design from a proven structure",
    description:
      "Explore carton, tray, pizza-box, and flower-box keylines. Start with RSC 0201 and its 0203-style glue flap, then choose the structure that fits your product.",
  },
  {
    number: "02",
    title: "Make every dimension count",
    description:
      "Set length, width, height, units, and board settings. Fine-tune details like flower-box strap holes before you export.",
  },
  {
    number: "03",
    title: "Keep artwork and job sheets digital",
    description:
      "Keep artwork with its job and share the right digital information with the floor. No carrying printed artwork or paper job sheets between teams.",
  },
  {
    number: "04",
    title: "Turn repeat work into a batch",
    description:
      "Generate up to 500 keylines from Excel, CSV, or TXT as a combined PDF or a ZIP of individual files. Spend less time repeating the same setup.",
  },
  {
    number: "05",
    title: "Capture it at the machine",
    description:
      "Log production activity and downtime where work happens. As soon as data is recorded, see run totals, stoppages, and plan-attainment insights.",
  },
  {
    number: "06",
    title: "Bring factory operations together",
    description:
      "Connect inventory, purchasing, quality, maintenance, warehouse, invoicing, and HR in one company workspace—with company-specific feature customizations.",
  },
];

function KeylineArtwork() {
  return (
    <div className="artwork-wrap" aria-label="Herbs Box keyline preview">
      <div className="artwork-glow" />
      <div className="artwork-card">
        <div className="artwork-toolbar">
          <div className="window-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <span>KEYLINE PREVIEW</span>
          <span className="artwork-scale">HERBS BOX</span>
        </div>
        <div className="drawing-area">
          <div className="drawing-caption">HERBS BOX · KEYLINE</div>
          <Image
            className="keyline-drawing"
            src="/herbs-keyline.svg"
            alt="Herbs Box carton keyline with cut and crease lines"
            width={762}
            height={637}
          />
          <div className="artwork-legend">
            <span><i className="legend-cut" /> CUT</span>
            <span><i className="legend-crease" /> CREASE</span>
            <span className="legend-status"><i /> READY TO EXPORT</span>
          </div>
        </div>
        <div className="artwork-footer">
          <span>PackStudio</span>
          <span>210 × 294.9 × 114.7 MM · 3 PLY</span>
        </div>
      </div>
      <div className="floating-chip">
        <span className="chip-check">✓</span>
        <span><b>Print-ready</b><small>PDF · SVG · DXF</small></span>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link href="/" className="brand-lockup" aria-label="PackStudio home">
          <BrandLogo className="brand-wordmark" />
        </Link>
        <nav className="header-desktop-nav" aria-label="Main navigation">
          <Link href="#how-it-works">Platform</Link>
          <Link href="#pricing">Pricing</Link>
          <Link href="/login">Sign in</Link>
          <Link href="/signup" className="button button-small">
            Start free trial <span>↗</span>
          </Link>
        </nav>
        <details className="header-menu">
          <summary aria-label="Toggle navigation menu">
            <span />
            <span />
            <span />
          </summary>
          <nav aria-label="Mobile navigation">
            <Link href="#how-it-works">Platform</Link>
            <Link href="#pricing">Pricing</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/signup" className="button button-small">
              Start free trial <span>↗</span>
            </Link>
          </nav>
        </details>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span /> PACKAGING STUDIO + MANUFACTURING ERP</div>
          <h1>
            Design the box.
            <br />
            <span>
              Run the
              <br />
              operation.
              <br />
              Paperless.
            </span>
          </h1>
          <p className="hero-description">
            Create accurate carton keylines in Studio, then connect them to
            planning, jobs, quality, inventory, and more in ERP. No chasing
            printed artwork or paper job sheets: capture updates at the machine
            and turn them into immediate production insights.
          </p>
          <div className="hero-actions">
            <Link href="/signup" className="button button-large">
              Try every feature free for 7 days <span>→</span>
            </Link>
            <Link href="#how-it-works" className="text-link">Explore the platform <span>↗</span></Link>
          </div>
          <div className="hero-note">
            <span className="note-icon">✳</span>
            No card required. Keep your Free account after the trial.
          </div>
        </div>
        <KeylineArtwork />
      </section>

      <section className="proof-strip" aria-label="Product highlights">
        <div><span className="proof-icon">⌗</span><span><b>Studio for packaging design</b><small>Build and export production-ready keylines</small></span></div>
        <div><span className="proof-icon">⌁</span><span><b>No paper chase</b><small>Digital artwork and job sheets, ready for the floor</small></span></div>
        <div><span className="proof-icon">↗</span><span><b>Machine-first insights</b><small>Capture at source. Analyze immediately.</small></span></div>
        <div><span className="proof-icon">◉</span><span><b>Studio + ERP, fully unlocked</b><small>Try every feature free for 7 days</small></span></div>
      </section>

      <section className="steps-section" id="how-it-works">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span /> ONE CONNECTED PACKAGING WORKFLOW</div>
            <h2>From the first dieline to <span>finished dispatch.</span></h2>
          </div>
          <p>
            Replace paper handoffs with connected work: digital job information,
            machine-side capture, and insights as soon as production data lands.
          </p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.number}>
              <span className="feature-number">{feature.number}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
        <div className="feature-cta">
          <div>
            <h3>Less paper work. <span>More production in motion.</span></h3>
            <p>Try digital artwork, machine-side data capture, instant production insights, and the complete Studio + ERP suite free for 7 days.</p>
          </div>
          <Link href="/signup" className="button button-large">
            Start your free trial <span>→</span>
          </Link>
        </div>
      </section>

      <section className="pricing-section" id="pricing" aria-labelledby="pricing-heading">
        <div className="pricing-intro">
          <div className="eyebrow"><span /> ONE WEEK. FULL ACCESS.</div>
          <h2 id="pricing-heading">Try the whole operation before you commit.</h2>
          <p>
            Get 7 days with every Studio and ERP feature, including
            company-specific customizations. No credit card and no automatic
            charge. When the trial ends, your Free account remains available
            with its current Studio tools.
          </p>
        </div>
        <div className="pricing-plan-grid">
          <article className="pricing-plan-card" aria-labelledby="free-plan-heading">
            <span className="pricing-plan-label">PACKSTUDIO FREE</span>
            <h3 id="free-plan-heading">The essentials to get started.</h3>
            <p className="pricing-plan-description">
              Keep using the core Studio tools in your Free account.
            </p>
            <p className="pricing-price">$0<span> / month</span></p>
            <ul className="pricing-feature-list">
              <li>Core packaging design and keyline tools</li>
              <li>Keep your Free account after the 7-day trial</li>
              <li>No payment details required</li>
            </ul>
            <Link href="/signup" className="button button-large">
              Create a free account <span>→</span>
            </Link>
          </article>

          <article className="pricing-plan-card" aria-labelledby="designer-plan-heading">
            <span className="pricing-plan-label">PACKSTUDIO DESIGNER</span>
            <h3 id="designer-plan-heading">More creative control.</h3>
            <p className="pricing-plan-description">
              Advanced Studio tools for packaging design, without the ERP.
            </p>
            <p className="pricing-price">$10<span> / month</span></p>
            <ul className="pricing-feature-list">
              <li>Every packaging keyline and export format</li>
              <li>Batch-generate up to 500 keylines from Excel, CSV, or TXT</li>
              <li>Dimension markings, export details, QR codes, and carton colour options</li>
              <li>Digital artwork keyline and ready to share</li>
            </ul>
            <Link href="/signup" className="button button-large">
              Try it free for 7 days <span>→</span>
            </Link>
          </article>

          <article
            className="pricing-plan-card is-featured"
            aria-labelledby="company-plan-heading"
          >
            <span className="pricing-plan-label">PACKSTUDIO COMPANY</span>
            <h3 id="company-plan-heading">Studio precision. ERP control.</h3>
            <p className="pricing-plan-description">
              Connect design, production, and your whole team in one workspace.
            </p>
            <p className="pricing-price">$150<span> / company / month</span></p>
            <ul className="pricing-feature-list">
              <li>Everything in Designer, for the full team</li>
              <li>ERP for production, planning, inventory, quality, maintenance, warehouse, purchasing, invoicing, and HR</li>
              <li>Machine-side data capture and immediate production insights</li>
              <li>Company-specific feature customizations and workspace settings</li>
              <li>Shared company workspace, with role-based access and owner-managed billing</li>
            </ul>
            <Link href="/signup" className="button button-large">
              Try it free for 7 days <span>→</span>
            </Link>
          </article>
        </div>
        <p className="pricing-price-note">
          After the trial, keep using your Free account with its current Studio
          tools. Advanced Studio features are available on Designer and
          Company; ERP requires the Company plan.
        </p>
      </section>

      <footer className="site-footer">
        <Link href="/" className="brand-lockup footer-brand" aria-label="PackStudio home">
          <BrandLogo className="brand-wordmark" />
        </Link>
        <nav className="site-footer-meta" aria-label="Footer">
          <Link href="/terms">Terms of Use</Link>
          <span>© 2026 PackStudio</span>
        </nav>
      </footer>
    </main>
  );
}
