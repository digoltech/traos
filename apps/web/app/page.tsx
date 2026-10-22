import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import {
  OperationsExperience,
  ProductWorkspace,
} from "../src/features/marketing/OperationsExperience";
import { Reveals } from "../src/features/marketing/Reveals";
import { FooterSignup } from "../src/features/marketing/FooterSignup";
import { productGraph, publicMetadata } from "../src/lib/seo";
import { Brand } from "../src/ui/Brand";
import { StructuredData } from "../src/ui/StructuredData";
import "../src/styles/marketing.css";
import "../src/styles/landing-story.css";

export const metadata = {
  ...publicMetadata({
    title: "Bus Booking & Agency Management Software",
    description:
      "Digol TravelOS is the operating system for bus operators and travel agencies. Plan routes, run the booking desk across branches, and keep collections, refunds and reports in view.",
    path: "/",
  }),
  title: "Bus & Travel Agency Management Software | Digol TravelOS",
};

const questions = [
  [
    "Who is TravelOS built for?",
    "Bus operators, travel agencies and tour companies running scheduled services across one branch or twenty. It is a business workspace for teams, not a consumer booking site.",
  ],
  [
    "Can each branch and team have different access?",
    "Yes. Every person gets a role, a permission set and a branch scope, so a counter clerk books seats while an owner reviews collections — and nobody sees what they should not.",
  ],
  [
    "Does TravelOS process payments?",
    "TravelOS records payments, refunds, commission and collections so your finance team can reconcile and report. Card and cash settlement stays with your own payment provider.",
  ],
  [
    "How fast can we go live?",
    "Most teams open their first branch, load one route and start booking live trips in days. Our team helps migrate your schedules, fleet and staff list alongside you.",
  ],
];

export default function HomePage() {
  return (
    <main className="ops-home" lang="en">
      <StructuredData data={productGraph} />
      <Reveals />
      <a className="ops-skip" href="#main-content">
        Skip to content
      </a>
      <header className="ops-header">
        <Brand />
        <nav aria-label="Main navigation">
          <Link href="#workspace">Platform</Link>
          <Link href="#how-to-use">How to use</Link>
          <Link href="#teams">Why TravelOS</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="ops-header-actions">
          <Link className="ops-button ops-button-small" href="/auth/register">
            Start your workspace
          </Link>
        </div>
      </header>

      <section className="ops-hero ops-container" id="main-content" data-intro-root>
        <div className="ops-hero-heading">
          <div>
            <span className="ops-eyebrow" data-intro="eyebrow">
              OPERATING SOFTWARE FOR BUS OPERATORS & TRAVEL AGENCIES
            </span>
            <h1>
              <span className="ops-hero-line" data-intro="line">
                <span>One workspace for</span>
              </span>
              <span className="ops-hero-line ops-hero-line-accent" data-intro="line">
                <span>
                  <em>every bus and booking.</em>
                </span>
              </span>
            </h1>
          </div>
          <div className="ops-hero-copy">
            <p data-intro="copy">
              Plan your routes, run the booking desk and close the day with
              collections, refunds and branch numbers already in view.
              <br />
              No spreadsheets. No branch-by-branch WhatsApp.
            </p>
            <div className="ops-hero-actions" data-intro="copy">
              <Link className="ops-button" href="/auth/register">
                Start your workspace
              </Link>
              <Link className="ops-button ops-button-outline" href="/contact">
                Book a live demo
              </Link>
            </div>
            <small className="ops-hero-note" data-intro="copy">
              First month free for new agencies · Cancel renewal any time
            </small>
          </div>
        </div>
        <div data-intro="panel">
          <OperationsExperience />
        </div>
        <div className="ops-audience" data-reveal-stagger>
          <span data-reveal-item>WHAT TRAVELOS RUNS</span>
          <p data-reveal-item>Routes & schedules</p>
          <p data-reveal-item>Seats & bookings</p>
          <p data-reveal-item>Branches & finance</p>
        </div>
      </section>

      <section className="ops-shift ops-container" id="problem">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">THE COST OF SPREADSHEETS</span>
            <h2>
              Your operation grew.
              <br />
              <span>Your tools didn&apos;t.</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="#workspace">
            See how it works
          </Link>
        </div>
        <div className="ops-shift-grid" data-reveal-stagger>
          <div className="ops-before" data-reveal-item>
            <span className="ops-panel-label">TODAY&apos;S DAILY CHASE</span>
            <div className="ops-sheet" data-parallax="-22" aria-hidden="true">
              <div className="ops-sheet-bar">
                <span className="ops-sheet-dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="ops-sheet-file">routes_2026_final_v3.xlsx</span>
                <span className="ops-sheet-formula">=SUM(C2:C9)</span>
              </div>
              <div className="ops-sheet-tabs">
                <span>ROUTES_2026</span>
                <span>ROUTES_FINAL</span>
                <span className="is-active">FINAL_V3</span>
              </div>
              <div className="ops-sheet-grid">
                <span className="ops-sheet-cell is-head is-index">A</span>
                <span className="ops-sheet-cell is-head">TRIP</span>
                <span className="ops-sheet-cell is-head">DATE</span>
                <span className="ops-sheet-cell is-head">SEATS</span>
                <span className="ops-sheet-cell is-head">FARE</span>
                <span className="ops-sheet-cell is-head">STATUS</span>

                <span className="ops-sheet-cell is-index">1</span>
                <span className="ops-sheet-cell">AMD-SRT</span>
                <span className="ops-sheet-cell">08/10</span>
                <span className="ops-sheet-cell">18</span>
                <span className="ops-sheet-cell">650</span>
                <span className="ops-sheet-cell">DRAFT</span>

                <span className="ops-sheet-cell is-index">2</span>
                <span className="ops-sheet-cell">AMD-SRT</span>
                <span className="ops-sheet-cell">09/10</span>
                <span className="ops-sheet-cell">18</span>
                <span className="ops-sheet-cell">650</span>
                <span className="ops-sheet-cell is-flag">FINAL v2</span>

                <span className="ops-sheet-cell is-index">3</span>
                <span className="ops-sheet-cell">RAJ-SRT</span>
                <span className="ops-sheet-cell">09/10</span>
                <span className="ops-sheet-cell">21</span>
                <span className="ops-sheet-cell">850</span>
                <span className="ops-sheet-cell is-flag">FINAL v3</span>

                <span className="ops-sheet-cell is-index">4</span>
                <span className="ops-sheet-cell">AMD-SRT</span>
                <span className="ops-sheet-cell">10/10</span>
                <span className="ops-sheet-cell">18</span>
                <span className="ops-sheet-cell">650</span>
                <span className="ops-sheet-cell is-warn">?</span>
              </div>
              <div className="ops-sheet-foot">
                <span>Sheet 1 of 3</span>
                <span className="ops-sheet-conflict">
                  <b>2</b> conflicting versions
                </span>
                <span>Last edited 2h ago</span>
              </div>
              <span className="ops-sheet-select" />
            </div>
            <div className="ops-fragment ops-fragment-two">
              <small>GROUP CHAT</small>
              <p>&ldquo;Is that seat still available?&rdquo;</p>
              <span>Asking three branches&hellip;</span>
            </div>
            <div className="ops-fragment ops-fragment-three">
              <small>DAY-END NOTES</small>
              <p>Collections. Refunds. Pending follow-ups.</p>
            </div>
            <p className="ops-panel-bottom">
              Every answer costs a message. Every seat costs a call.
            </p>
          </div>
          <div className="ops-after" data-reveal-item>
            <span className="ops-panel-label">WITH DIGOL TRAVELOS</span>
            <div className="ops-connected">
              <span>Routes</span>
              <span>Bookings</span>
              <strong>
                Travel<span>OS</span>
              </strong>
              <span>Branches</span>
              <span>Finance</span>
            </div>
            <p className="ops-panel-bottom">
              One record. Every team sees the same truth.
            </p>
          </div>
        </div>
      </section>

      <section className="ops-workspace ops-container" id="workspace">
        <div className="ops-section-inner">
          <div className="ops-section-head ops-head-inline" data-reveal>
            <div>
              <span className="ops-eyebrow">ONE WORKSPACE</span>
              <h2>
                Every workflow,
                <br />
                <span>without the tab-switching.</span>
              </h2>
            </div>
            <Link className="ops-button ops-button-outline" href="/features">
              Explore the platform
            </Link>
          </div>
          <ProductWorkspace />
        </div>
      </section>

      <section className="ops-how ops-container" id="how-to-use">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">HOW TO USE TRAVELOS</span>
            <h2>
              Four steps from
              <br />
              <span>empty workspace to live trips.</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="/features">
            Explore the platform
          </Link>
        </div>
        <div className="ops-how-stage" data-reveal-stagger>
          <ol className="ops-how-list">
            <li className="ops-how-card" data-reveal-item data-parallax="26">
              <div className="ops-how-station">
                <span className="ops-how-step">01</span>
              </div>
              <div className="ops-how-frame is-setup" aria-hidden="true">
                <div className="ops-how-setup">
                  <span className="ops-how-setup-node">AGENCY WORKSPACE</span>
                  <span className="ops-how-setup-branch">Branch A</span>
                  <span className="ops-how-setup-branch">Branch B</span>
                  <span className="ops-how-setup-branch">Branch C</span>
                </div>
              </div>
              <div className="ops-how-caption">
                <h3>Set up your operation</h3>
                <p>
                  Create the agency, add every branch, then invite the people
                  who will work the counter and assign each of them a role.
                </p>
                <Link href="/features/travel-agency-management-software">
                  Branches &amp; team access <ArrowRight size={15} />
                </Link>
              </div>
            </li>
            <li className="ops-how-card" data-reveal-item data-parallax="-14">
              <div className="ops-how-station">
                <span className="ops-how-step">02</span>
              </div>
              <div className="ops-how-frame">
                <Image
                  src="/landing/routes-demo.jpg"
                  alt="Digol TravelOS routes screen listing every route with its code, stops and status"
                  width={1092}
                  height={398}
                  sizes="(max-width: 760px) 92vw, 24vw"
                />
                <span className="ops-how-frame-tag">ROUTES</span>
              </div>
              <div className="ops-how-caption">
                <h3>Load fleet and routes</h3>
                <p>
                  Add your buses with their seat maps, your drivers, the stops
                  you serve and the weekly trips you intend to sell.
                </p>
                <Link href="/features/bus-fleet-management-software">
                  Fleet &amp; schedule setup <ArrowRight size={15} />
                </Link>
              </div>
            </li>
            <li className="ops-how-card" data-reveal-item data-parallax="18">
              <div className="ops-how-station">
                <span className="ops-how-step">03</span>
              </div>
              <div className="ops-how-frame">
                <Image
                  src="/landing/booking-demo.jpg"
                  alt="Digol TravelOS booking desk showing the journey, bus and timing, seats, passengers and payment steps"
                  width={1092}
                  height={410}
                  sizes="(max-width: 760px) 92vw, 24vw"
                />
                <span className="ops-how-frame-tag">BOOKING DESK</span>
              </div>
              <div className="ops-how-caption">
                <h3>Run the booking desk</h3>
                <p>
                  Search a trip, hold the seats, capture passenger details and
                  issue the PNR — live availability, no double booking.
                </p>
                <Link href="/features/bus-booking-software">
                  The booking workflow <ArrowRight size={15} />
                </Link>
              </div>
            </li>
            <li className="ops-how-card" data-reveal-item data-parallax="-22">
              <div className="ops-how-station">
                <span className="ops-how-step">04</span>
              </div>
              <div className="ops-how-frame">
                <Image
                  src="/landing/finance-demo.jpg"
                  alt="Digol TravelOS finance overview showing collections, refunds, bookings, cancellations, occupancy and commission"
                  width={1065}
                  height={355}
                  sizes="(max-width: 760px) 92vw, 24vw"
                />
                <span className="ops-how-frame-tag">CLOSE THE DAY</span>
              </div>
              <div className="ops-how-caption">
                <h3>Close the day</h3>
                <p>
                  Collections, refunds, commission and GST land in the record as
                  your team works, so branch numbers are ready to review.
                </p>
                <Link href="/guides/bus-booking-workflow">
                  Day-end reporting guide <ArrowRight size={15} />
                </Link>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className="ops-teams ops-container" id="teams">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">BRANCHES & PERMISSIONS</span>
            <h2>
              Every branch runs it
              <br />
              <span>the same way.</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="/features">
            See team controls
          </Link>
        </div>
        <div className="ops-team-grid" data-reveal-stagger>
          <article className="ops-branch-panel" data-reveal-item>
            <div className="ops-card-heading">
              <span>01 / OVERSIGHT</span>
              <h3>
                Local teams.
                <br />
                Central visibility.
              </h3>
            </div>
            <div
              className="ops-branch-tree"
              aria-label="Agency oversight connects branch teams"
            >
              <div className="ops-agency-node">
                <span className="ops-status-dot" /> AGENCY WORKSPACE{" "}
                <small>Central overview</small>
              </div>
              <div className="ops-branch-nodes">
                <span>
                  Branch A<small>Bookings & staff</small>
                </span>
                <span>
                  Branch B<small>Bookings & staff</small>
                </span>
                <span>
                  Branch C<small>Bookings & staff</small>
                </span>
              </div>
            </div>
            <p>
              Owners watch every branch. Managers only see the seats and staff
              they own.
            </p>
          </article>
          <article className="ops-access-panel" data-reveal-item>
            <div className="ops-card-heading">
              <span>02 / ACCOUNTABILITY</span>
              <h3>
                The right access.
                <br />
                For the right people.
              </h3>
            </div>
            <div className="ops-access-table">
              <div>
                <span>WORKSPACE</span>
                <span>ACCESS BY ROLE</span>
              </div>
              <div>
                <b>Agency admin</b>
                <span>Manage the operation</span>
              </div>
              <div>
                <b>Booking team</b>
                <span>Serve passengers</span>
              </div>
              <div>
                <b>Finance team</b>
                <span>Review the records</span>
              </div>
            </div>
            <p>
              Permissions mapped to your org chart — counter, operations,
              finance, owner.
            </p>
          </article>
        </div>
      </section>

      <section className="ops-start ops-container">
        <div className="ops-section-inner">
          <div className="ops-section-head ops-head-inline" data-reveal>
            <div>
              <span className="ops-eyebrow">GETTING STARTED</span>
              <h2>
                Live in days,
                <br />
                <span>not quarters.</span>
              </h2>
            </div>
            <Link className="ops-button ops-button-light" href="/auth/register">
              Set up your workspace
            </Link>
          </div>
          <div className="ops-steps" data-reveal-stagger>
            <article data-reveal-item>
              <span>01</span>
              <h3>Bring your operation</h3>
              <p>Agencies, branches and your team in one pass.</p>
            </article>
            <article data-reveal-item>
              <span>02</span>
              <h3>Load fleet and routes</h3>
              <p>Buses, drivers, stops and weekly schedules.</p>
            </article>
            <article data-reveal-item>
              <span>03</span>
              <h3>Open the booking desk</h3>
              <p>Sell seats, track records, close the day.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="ops-faq ops-container">
        <div data-reveal>
          <span className="ops-eyebrow">BEFORE YOU SWITCH</span>
          <h2>
            What operators
            <br />
            <span>ask us first.</span>
          </h2>
          <Link className="ops-button ops-button-outline" href="/contact">
            Talk to our team
          </Link>
        </div>
        <div className="ops-faq-list" data-reveal-stagger>
          {questions.map(([question, answer]) => (
            <details key={question} data-reveal-item>
              <summary>
                {question}
                <span aria-hidden="true">+</span>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="ops-cta ops-container" data-reveal>
        <div className="ops-cta-grid">
          <div className="ops-cta-copy">
            <span className="ops-eyebrow">READY WHEN YOU ARE</span>
            <h2>
              Give every branch
              <br />
              <em>one place to run it.</em>
            </h2>
            <p className="ops-cta-lead">
              Start with one branch and one route. Add the fleet, the team and
              the second branch as you grow — nothing to rebuild later.
            </p>
            <div className="ops-cta-actions">
              <Link className="ops-button ops-button-cream" href="/auth/register">
                Start your workspace
              </Link>
              <Link className="ops-button ops-button-ghost" href="/contact">
                Talk to sales
              </Link>
            </div>
          </div>
          <aside className="ops-cta-pass" aria-label="What your workspace includes">
            <span className="ops-cta-pass-label">INCLUDED FROM DAY ONE</span>
            <ul>
              <li>
                <b>Full workspace</b>
                <span>Routes, bookings, branches and finance records.</span>
              </li>
              <li>
                <b>Your whole team</b>
                <span>Roles, permissions and branch scope for everyone.</span>
              </li>
              <li>
                <b>Setup help</b>
                <span>We help you load your first fleet and schedules.</span>
              </li>
            </ul>
            <span className="ops-cta-pass-code">DIGOL · TRAVELOS · FIRST MONTH FREE</span>
          </aside>
        </div>
        <span className="ops-cta-coordinate" aria-hidden="true">
          ROUTES / SEATS / SETTLEMENTS
        </span>
      </section>

      <footer className="ops-footer ops-container">
        <div className="ops-footer-pass" data-reveal>
          <div className="ops-footer-pass-brand">
            <Brand />
            <p>
              The operating system
              <br />
              for bus operators and travel agencies.
            </p>
          </div>
          <div className="ops-footer-route" aria-hidden="true">
            <span className="ops-footer-stop is-hq">HQ</span>
            <i />
            <span className="ops-footer-stop">ROUTES</span>
            <i />
            <span className="ops-footer-stop">BOOKINGS</span>
            <i />
            <span className="ops-footer-stop">SETTLED</span>
          </div>
        </div>
        <div className="ops-footer-top" data-reveal-stagger>
          <nav className="ops-footer-col" aria-label="Platform links" data-reveal-item>
            <span>PLATFORM</span>
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/guides">Guides</Link>
            <Link href="/#how-to-use">How to use</Link>
          </nav>
          <nav className="ops-footer-col" aria-label="Company links" data-reveal-item>
            <span>LET&apos;S CONNECT</span>
            <Link href="/contact">Talk to sales</Link>
            <Link href="/contact">Contact us</Link>
            <Link href="/auth/login">Sign in</Link>
            <Link href="/auth/register">Create account</Link>
          </nav>
          <div className="ops-footer-note" data-reveal-item>
            Built for the people
            <br />
            behind every departure.<span>BY DIGOL TECH</span>
          </div>
          <FooterSignup />
        </div>
        <div className="ops-footer-bottom">
          <span>© {new Date().getFullYear()} Digol Tours. Digol TravelOS.</span>
          <nav aria-label="Legal links">
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/terms-and-conditions">Terms & Conditions</Link>
            <Link href="/privacy/request">Data request</Link>
          </nav>
          <span className="ops-footer-signoff">
            Made for the teams behind every departure
          </span>
        </div>
      </footer>
    </main>
  );
}
