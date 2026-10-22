import Link from "next/link";
import {
  SetupJourney,
  OperationShift,
} from "../src/features/marketing/SetupJourney";
import {
  OperationsExperience,
  ProductWorkspace,
} from "../src/features/marketing/OperationsExperience";
import { productGraph, publicMetadata } from "../src/lib/seo";
import { StructuredData } from "../src/ui/StructuredData";
import "../src/styles/marketing.css";
import "../src/styles/landing-story.css";

export const metadata = {
  ...publicMetadata({
    title: "Bus Booking & Agency Management Software",
    description:
      "Bus booking and agency management software. Manage routes, trips, seat bookings, staff access and collection records across branches.",
    path: "/",
  }),
  title: "Bus & Travel Agency Management Software | Digol TravelOS",
};

const questions = [
  [
    "Who is TravelOS built for?",
    "Bus operators and travel agencies that manage scheduled trips, seat bookings and branch teams.",
  ],
  [
    "Can each branch and team have different access?",
    "Yes. Assign staff roles, permissions and branch access to match their responsibilities.",
  ],
  [
    "Does TravelOS process payments?",
    "TravelOS records payments, refunds, commissions and collections. Payments and refunds are processed outside the platform.",
  ],
  [
    "What do we need to get started?",
    "Your agency details, branch and staff list, buses, routes and trip schedules. Contact us if you need help with setup.",
  ],
];

export default function HomePage() {
  return (
    <main className="ops-home" lang="en">
      <StructuredData data={productGraph} />
      <section
        className="ops-hero ops-container"
        id="main-content"
        data-intro-root
      >
        <div className="ops-hero-heading">
          <div>
            <span className="ops-eyebrow" data-intro="eyebrow">
              DIGOL TRAVELOS
            </span>
            <h1>
              <span className="ops-hero-line" data-intro="line">
                <span>Bus bookings and</span>
              </span>
              <span
                className="ops-hero-line ops-hero-line-accent"
                data-intro="line"
              >
                <span>
                  <em>agency management.</em>
                </span>
              </span>
            </h1>
          </div>
          <div className="ops-hero-copy">
            <p data-intro="copy">
              Manage routes, trips, seat bookings and collections across your
              branches.
            </p>
            <div className="ops-hero-actions" data-intro="copy">
              <Link className="ops-button" href="/auth/register">
                Create account
              </Link>
              <Link className="ops-button ops-button-outline" href="/contact">
                Request a demo
              </Link>
            </div>
            <small className="ops-hero-note" data-intro="copy">
              First month free · Monthly and yearly plans
            </small>
          </div>
        </div>
        <div data-intro="panel">
          <OperationsExperience />
        </div>
        <div className="ops-audience" data-reveal-stagger>
          <span data-reveal-item>INCLUDED</span>
          <p data-reveal-item>Routes & schedules</p>
          <p data-reveal-item>Seats & bookings</p>
          <p data-reveal-item>Branches & finance</p>
        </div>
      </section>

      <section className="ops-shift ops-container" id="problem">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">RECORDKEEPING</span>
            <h2>
              Routes, seats and payments.
              <br />
              <span>Keep the records together.</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="#workspace">
            View the software
          </Link>
        </div>
        <OperationShift />
      </section>

      <section className="ops-workspace ops-container" id="workspace">
        <div className="ops-section-inner">
          <div className="ops-section-head ops-head-inline" data-reveal>
            <div>
              <span className="ops-eyebrow">PRODUCT</span>
              <h2>
                See the screens
                <br />
                <span>your team will use.</span>
              </h2>
            </div>
            <Link className="ops-button ops-button-outline" href="/features">
              View all features
            </Link>
          </div>
          <ProductWorkspace />
        </div>
      </section>

      <SetupJourney />

      <section className="ops-teams ops-container" id="teams">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">STAFF ACCESS</span>
            <h2>
              Manage access
              <br />
              <span>for each branch.</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="/features">
            View access controls
          </Link>
        </div>
        <div className="ops-team-grid" data-reveal-stagger>
          <article className="ops-branch-panel" data-reveal-item>
            <div className="ops-card-heading">
              <span>BRANCHES</span>
              <h3>Review branch activity</h3>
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
            <p>Review branch records from the agency account.</p>
          </article>
          <article className="ops-access-panel" data-reveal-item>
            <div className="ops-card-heading">
              <span>PERMISSIONS</span>
              <h3>Set staff permissions</h3>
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
            <p>Assign access for booking, operations and finance staff.</p>
          </article>
        </div>
      </section>

      <section className="ops-faq ops-container">
        <div data-reveal>
          <span className="ops-eyebrow">HELP</span>
          <h2>Common questions</h2>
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
    </main>
  );
}
