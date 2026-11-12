import Link from "next/link";
import { SetupJourney } from "../src/features/marketing/SetupJourney";
import { WhyTraos } from "../src/features/marketing/WhyTraos";
import { Pricing } from "../src/features/billing/Pricing";
import { landingFaqs } from "../src/features/marketing/faqs";
import { featureStories } from "../src/features/marketing/feature-stories";
import { FeatureIcon } from "../src/features/marketing/FeatureIcon";
import { ArrowRight } from "lucide-react";
import {
  OperationsExperience,
  ProductWorkspace,
} from "../src/features/marketing/OperationsExperience";
import { productGraph, publicMetadata } from "../src/lib/seo";
import { StructuredData } from "../src/ui/StructuredData";
import "../src/styles/marketing.css";
import "../src/styles/landing-story.css";
import "../src/styles/home-features.css";

const featuredSlugs = [
  "bus-booking-software",
  "trip-scheduling-software",
  "travel-agency-management-software",
  "travel-finance-software",
];
const featuredStories = featuredSlugs.map((slug) =>
  featureStories.find((story) => story.slug === slug)!,
);

export const metadata = {
  ...publicMetadata({
    title: "Bus Booking & Agency Management Software",
    description:
      "Bus booking and agency management software. Manage routes, trips, seat bookings, staff access and collection records across branches.",
    path: "/",
  }),
  title: "Bus & Travel Agency Management Software | Traos by DigolTech",
};

export default function HomePage() {
  return (
    <main className="ops-home">
      <StructuredData data={productGraph} />
      <section
        className="ops-hero ops-container"
        id="main-content"
        data-intro-root
      >
        <div className="ops-hero-heading">
          <div>
            <h1>
              <span className="ops-hero-line" data-intro="line">
                <span>Run every route</span>
              </span>
              <span
                className="ops-hero-line ops-hero-line-accent"
                data-intro="line"
              >
                <span>
                  <em>and booking in sync</em>
                </span>
              </span>
            </h1>
          </div>
          <div className="ops-hero-copy">
            <p>
              Bus bookings, trip schedules and branch records in one workspace
              for your travel agency
            </p>
            <div className="ops-hero-actions" data-intro="copy">
              <Link className="ops-button" href="/auth/register">
                Create account
              </Link>
              <Link className="ops-button ops-button-outline" href="/contact">
                Request a demo
              </Link>
            </div>
          </div>
        </div>
        <div data-intro="panel">
          <OperationsExperience />
        </div>
        <div className="ops-audience" data-reveal-stagger>
          <p data-reveal-item>Routes & schedules</p>
          <p data-reveal-item>Seats & bookings</p>
          <p data-reveal-item>Branches & finance</p>
        </div>
      </section>

      {/* Archived records overview section.
<section className="ops-shift ops-container" id="problem">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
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
      */}
      <WhyTraos />

      <section className="ops-workspace ops-container" id="workspace">
        <div className="ops-section-inner">
          <div className="ops-section-head ops-head-inline" data-reveal>
            <div>
              <h2>
                See the screens
                <br />
                <span>your team will use</span>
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

      <section
        className="home-features ops-container"
        id="features"
        aria-labelledby="home-features-title"
      >
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <span className="ops-eyebrow">Features</span>
            <h2 id="home-features-title">
              The tools behind <span>every departure</span>
            </h2>
            <p>
              Start with the workflows your team uses most. Explore the full set
              whenever you are ready.
            </p>
          </div>
          <Link className="ops-button ops-button-outline" href="/features">
            View all features <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="home-features-grid" data-reveal-stagger>
          {featuredStories.map((story, index) => (
            <Link
              className="home-feature-card"
              href={`/features/${story.slug}`}
              key={story.slug}
              data-reveal-item
            >
              <span className="home-feature-top">
                <span className="feature-icon">
                  <FeatureIcon slug={story.slug} />
                </span>
                <span>0{index + 1}</span>
              </span>
              <h3>{story.label}</h3>
              <p>{story.solution}</p>
              <span className="home-feature-link">
                Explore feature <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ops-teams ops-container" id="teams">
        <div className="ops-section-head ops-head-inline" data-reveal>
          <div>
            <h2>
              Manage access
              <br />
              <span>for each branch</span>
            </h2>
          </div>
          <Link className="ops-button ops-button-outline" href="/features">
            View access controls
          </Link>
        </div>
        <div className="ops-team-grid" data-reveal-stagger>
          <article className="ops-branch-panel" data-reveal-item>
            <div className="ops-card-heading">
              <h3>Review branch activity</h3>
            </div>
            <div
              className="ops-branch-tree"
              aria-label="Agency oversight connects branch teams"
            >
              <div className="ops-agency-node">
                <span className="ops-status-dot" /> Agency workspace{" "}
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
          </article>
          <article className="ops-access-panel" data-reveal-item>
            <div className="ops-card-heading">
              <h3>Set staff permissions</h3>
            </div>
            <div className="ops-access-table">
              <div>
                <span>Workspace</span>
                <span>Access by role</span>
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
          </article>
        </div>
      </section>

      <Pricing embedded />

      <section className="ops-faq ops-container" id="home-faq">
        <div data-reveal>
          <h2>Common questions</h2>
          <div className="ops-faq-actions">
            <Link className="ops-button" href="/faq">
              See all FAQs
            </Link>
            <Link className="ops-button ops-button-outline" href="/contact">
              Talk to our team
            </Link>
          </div>
        </div>
        <div className="ops-faq-list" data-reveal-stagger>
          {landingFaqs.map(({ question, answer }) => (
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
