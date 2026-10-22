import Link from "next/link";
import {
  OperationsExperience,
  ProductWorkspace,
} from "../src/features/marketing/OperationsExperience";
import { productGraph, publicMetadata } from "../src/lib/seo";
import { Brand } from "../src/ui/Brand";
import { StructuredData } from "../src/ui/StructuredData";
import "../src/styles/marketing.css";
import "../src/styles/landing-story.css";

export const metadata = {
  ...publicMetadata({
    title: "Bus Booking & Agency Management Software",
    description:
      "One workspace for your travel business. Manage routes, bookings, branches and financial records with Digol TravelOS.",
    path: "/",
  }),
  title: "Travel Business Management Software | Digol TravelOS",
};

const questions = [
  [
    "Who is TravelOS built for?",
    "Travel agencies, bus operators and teams running bookings across multiple branches.",
  ],
  [
    "Can each team have different access?",
    "Yes. Use roles and permissions to give staff access appropriate to their work, with branch context across your operation.",
  ],
  [
    "Does TravelOS process payments?",
    "TravelOS keeps payment, refund and collection records for operational reporting. Payments and refunds are handled outside the platform.",
  ],
  [
    "Where should we start?",
    "Create an agency account, configure your routes and fleet, then invite your team. Contact us to discuss your operation before getting started.",
  ],
];

export default function HomePage() {
  return (
    <main className="ops-home" lang="en">
      <StructuredData data={productGraph} />
      <a className="ops-skip" href="#main-content">
        Skip to content
      </a>
      <header className="ops-header">
        <Brand />
        <nav aria-label="Main navigation">
          <Link href="#workspace">Platform</Link>
          <Link href="#teams">For your team</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>
        <div className="ops-header-actions">
          <Link href="/auth/login">Sign in</Link>
          <Link className="ops-button ops-button-small" href="/contact">
            Let’s talk <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      <section className="ops-hero ops-container" id="main-content">
        <div className="ops-hero-heading">
          <div>
            <span className="ops-eyebrow">
              DIGOL TRAVELOS / BUILT FOR TRAVEL BUSINESSES
            </span>
            <h1>
              Big operations.
              <br />
              <em>One clear view.</em>
            </h1>
          </div>
          <div className="ops-hero-copy">
            <p>
              Your routes, bookings, branches and finances.
              <br />
              Finally working from the same page.
            </p>
            <Link className="ops-button" href="/contact">
              Talk to our team <span aria-hidden="true">↗</span>
            </Link>
            <Link className="ops-text-link" href="#workspace">
              Explore the platform <span aria-hidden="true">↓</span>
            </Link>
          </div>
        </div>
        <OperationsExperience />
        <div className="ops-audience">
          <span>BUILT AROUND YOUR BUSINESS</span>
          <p>Bus operators</p>
          <p>Travel agencies</p>
          <p>Multi-branch teams</p>
        </div>
      </section>

      <section className="ops-shift ops-container" id="problem" data-reveal>
        <div className="ops-section-head">
          <span className="ops-eyebrow">01 / BRING IT TOGETHER</span>
          <h2>
            Your business grew.
            <br />
            <span>Your tools should keep up.</span>
          </h2>
        </div>
        <div className="ops-shift-grid">
          <div className="ops-before">
            <span className="ops-panel-label">THE DAILY CHASE</span>
            <div className="ops-fragment ops-fragment-one">
              <span>branches_final_v3.xlsx</span>
              <b>Which version is right?</b>
              <div className="ops-sheet-lines" />
            </div>
            <div className="ops-fragment ops-fragment-two">
              <small>BRANCH GROUP</small>
              <p>“Is that seat still available?”</p>
              <span>Checking with the counter…</span>
            </div>
            <div className="ops-fragment ops-fragment-three">
              <small>DAY-END NOTES</small>
              <p>Collections. Refunds. Follow-ups.</p>
            </div>
            <p className="ops-panel-bottom">More handoffs. Less visibility.</p>
          </div>
          <div className="ops-after">
            <span className="ops-panel-label">THE CONNECTED WORKSPACE</span>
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
              One record. Context for every team.
            </p>
          </div>
        </div>
      </section>

      <section className="ops-workspace" id="workspace">
        <div className="ops-container">
          <div className="ops-section-head ops-head-inline" data-reveal>
            <div>
              <span className="ops-eyebrow">02 / RUN THE DAY</span>
              <h2>
                Less switching.
                <br />
                <span>More moving.</span>
              </h2>
            </div>
            <p>
              From the first departure
              <br />
              to the last reconciliation.
            </p>
          </div>
          <ProductWorkspace />
        </div>
      </section>

      <section className="ops-teams ops-container" id="teams">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">03 / STAY IN CONTROL</span>
            <h2>
              More branches.
              <br />
              <span>Same operating picture.</span>
            </h2>
          </div>
          <Link className="ops-text-link" href="/features">
            Explore all capabilities <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="ops-team-grid">
          <article className="ops-branch-panel" data-reveal>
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
            <p>Keep branch activity connected to your agency.</p>
          </article>
          <article className="ops-access-panel" data-reveal>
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
            <p>Define permissions around how your team works.</p>
          </article>
        </div>
      </section>

      <section className="ops-start">
        <div className="ops-container">
          <div className="ops-section-head" data-reveal>
            <span className="ops-eyebrow">04 / MAKE THE MOVE</span>
            <h2>
              A clearer operation.
              <br />
              <span>Starts with a simple setup.</span>
            </h2>
          </div>
          <div className="ops-steps">
            <article>
              <span>01</span>
              <h3>Set your foundation</h3>
              <p>Add your agency, branches and team.</p>
            </article>
            <article>
              <span>02</span>
              <h3>Connect your inventory</h3>
              <p>Configure buses, routes and trips.</p>
            </article>
            <article>
              <span>03</span>
              <h3>Run from one workspace</h3>
              <p>Book seats. Track records. Stay aligned.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="ops-faq ops-container" data-reveal>
        <div>
          <span className="ops-eyebrow">A FEW THINGS TO KNOW</span>
          <h2>
            Before you
            <br />
            <span>get moving.</span>
          </h2>
          <Link className="ops-text-link" href="/contact">
            Ask us anything <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="ops-faq-list">
          {questions.map(([question, answer]) => (
            <details key={question}>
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
        <span className="ops-eyebrow">YOUR BUSINESS. BETTER CONNECTED.</span>
        <h2>
          Ready for a clearer
          <br />
          <em>way to operate?</em>
        </h2>
        <div>
          <Link className="ops-button" href="/contact">
            Let’s talk about your business <span aria-hidden="true">↗</span>
          </Link>
          <Link className="ops-text-link" href="/auth/register">
            Create an account <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <span className="ops-cta-coordinate" aria-hidden="true">
          ROUTES / PEOPLE / POSSIBILITIES
        </span>
      </section>

      <footer className="ops-footer ops-container">
        <div className="ops-footer-top">
          <div>
            <Brand />
            <p>
              The operating workspace
              <br />
              for travel businesses.
            </p>
          </div>
          <nav aria-label="Platform links">
            <span>PLATFORM</span>
            <Link href="/features">Features</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/guides">Guides</Link>
          </nav>
          <nav aria-label="Company links">
            <span>LET’S CONNECT</span>
            <Link href="/contact">Contact us</Link>
            <Link href="/auth/login">Sign in</Link>
            <Link href="/auth/register">Get started</Link>
          </nav>
          <div className="ops-footer-note">
            Built for the people
            <br />
            behind every departure.<span>BY DIGOL TECH ↗</span>
          </div>
        </div>
        <div className="ops-footer-bottom">
          <span>© {new Date().getFullYear()} Digol TravelOS</span>
          <nav aria-label="Legal links">
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/terms-and-conditions">Terms & Conditions</Link>
            <Link href="/privacy/request">Data request</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
