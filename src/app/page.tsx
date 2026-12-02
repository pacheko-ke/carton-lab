import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import BrandLogo from "./brand-logo";

export const metadata: Metadata = {
  title: "PackStudio | Packaging Studio & Manufacturing ERP",
  description:
    "Design production-ready carton keylines and coordinate manufacturing in one workspace. Try the complete Studio and ERP suite free for 7 days.",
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
      "Connect packaging design and factory operations. Get 7 days of full Studio and ERP access, then continue on Free or choose the Company plan.",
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
    title: "Create production-ready artwork",
    description:
      "Add image and text artwork, technical details, and QR information. Export a clean PDF, SVG, or DXF your team can put to work.",
  },
  {
    number: "04",
    title: "Turn repeat work into a batch",
    description:
      "Generate up to 500 keylines from Excel, CSV, or TXT as a combined PDF or a ZIP of individual files. Spend less time repeating the same setup.",
  },
  {
    number: "05",
    title: "Keep production moving",
    description:
      "Plan jobs and schedules, track machine activity, and keep teams aligned from order booking through production and dispatch.",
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
          <h1>Design the box.<br /><span>Run the operation.</span></h1>
          <p className="hero-description">
            Create accurate carton keylines in Studio, then connect them to
            production planning, jobs, quality, inventory, maintenance,
            warehouse, and HR in ERP. Bring the design desk and factory floor
            into one company workspace.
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
        <div><span className="proof-icon">⌁</span><span><b>ERP for factory operations</b><small>Connect planning, production, and teams</small></span></div>
        <div><span className="proof-icon">↗</span><span><b>Try the complete suite</b><small>7 days of Studio + ERP, no card required</small></span></div>
        <div><span className="proof-icon">◉</span><span><b>Free stays available</b><small>Your current Free Studio access remains</small></span></div>
      </section>

      <section className="steps-section" id="how-it-works">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span /> ONE CONNECTED PACKAGING WORKFLOW</div>
            <h2>From the first dieline to <span>finished dispatch.</span></h2>
          </div>
          <p>
            Connect packaging design with the people, materials, machines, and
            work that bring every order to life.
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
            <h3>One workspace. <span>Less friction from design to delivery.</span></h3>
            <p>Try every Studio and ERP feature for 7 days, then choose whether the Company plan is right for your team.</p>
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
        <article className="pricing-card" aria-labelledby="company-plan-heading">
          <div className="pricing-card-copy">
            <span className="pricing-plan-label">PACKSTUDIO COMPANY PLAN</span>
            <h3 id="company-plan-heading">Studio precision. ERP control. One connected team.</h3>
            <ul className="pricing-feature-list">
              <li>Every Studio tool, the complete keyline library, and production-ready exports</li>
              <li>Bulk-generate up to 500 keylines from Excel, CSV, or TXT</li>
              <li>ERP for production, planning, inventory, quality, maintenance, warehouse, purchasing, invoicing, and HR</li>
              <li>Company-specific feature customizations and workspace settings</li>
              <li>One shared company workspace, with role-based access and owner-managed billing</li>
            </ul>
          </div>
          <div className="pricing-card-action">
            <p className="pricing-price">$5<span> / company / month</span></p>
            <p className="pricing-price-note">Start with 7 days of full access. No card required; subscribe when you’re ready.</p>
            <Link href="/signup" className="button button-large">
              Start your free trial <span>→</span>
            </Link>
          </div>
        </article>
        <p className="pricing-price-note">
          After the trial, keep using your Free account with its current Studio
          tools. Selected advanced Studio features and ERP require the Company
          plan.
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
