import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  CalendarDays,
  Users,
  Share2,
  Ticket,
  Wallet,
  ReceiptText,
  Building2,
  BusFront,
  ContactRound,
  Bell,
  Route,
  CircleHelp,
} from "lucide-react";
import { productGraph, publicMetadata } from "../src/lib/seo";
import { StructuredData } from "../src/ui/StructuredData";
import { homeFaqs } from "../src/features/marketing/landing-content";
import {
  TourWorkspacePreview,
  TourItineraryPreview,
} from "../src/features/marketing/TourProductPreview";
import "../src/styles/tour-landing.css";

const description =
  "Manage tour packages, itineraries, traveller bookings and payment records with Traos. Built for Indian tour operators. Start your one-month free trial.";
export const metadata = {
  ...publicMetadata({
    title: "Tour Operator Software in India",
    description,
    path: "/",
  }),
  title: { absolute: "Tour Operator Software in India | Traos by DigolTech" },
  keywords: [
    "tour operator software in India",
    "tour package management software",
    "travel agency software",
    "tour booking management software",
    "tour itinerary software",
    "Traos",
    "DigolTech",
  ],
};
const features = [
  {
    icon: Share2,
    title: "WhatsApp sharing & brochures",
    text: "Share tour details through WhatsApp, copy a public tour link, or download a PDF brochure.",
    slug: "tour-booking-software",
  },
  {
    icon: Ticket,
    title: "Bookings & traveller records",
    text: "Reserve tour places, save traveller details, issue confirmations, and find bookings by PNR, phone or email.",
    slug: "passenger-management-software",
  },
  {
    icon: Wallet,
    title: "Advances & pending balances",
    text: "Record payments collected by your team and review outstanding amounts against each booking.",
    slug: "travel-finance-software",
  },
  {
    icon: ReceiptText,
    title: "Cancellations & finance",
    text: "Maintain cancellation, refund, commission and settlement records, with available reports and exports.",
    slug: "travel-finance-software",
  },
  {
    icon: Building2,
    title: "Branches & staff access",
    text: "Organise teams by branch and assign roles and permissions, with agency-wide visibility for owners.",
    slug: "travel-team-access-software",
  },
  {
    icon: BusFront,
    title: "Buses, drivers & seat bookings",
    text: "Maintain fleet records and manage scheduled bus journeys with seat selection and boarding details.",
    slug: "bus-booking-software",
  },
  {
    icon: ContactRound,
    title: "Customers & data tools",
    text: "Find customer information and booking history, import supported CSV records, and export available data.",
    slug: "agency-data-management-software",
  },
  {
    icon: Bell,
    title: "Updates & agency branding",
    text: "Review relevant workspace updates and maintain your agency details and supported branding settings.",
    slug: "agency-settings-software",
  },
];
const steps = [
  {
    title: "Plan",
    text: "Add the itinerary, dates, package prices and traveller capacity.",
    icon: Route,
  },
  {
    title: "Share",
    text: "Send the details through WhatsApp, a public link or a PDF brochure.",
    icon: Share2,
  },
  {
    title: "Book",
    text: "Reserve places, enter traveller details and confirm the booking.",
    icon: Ticket,
  },
  {
    title: "Track",
    text: "Review collection records, pending balances and cancellations.",
    icon: Wallet,
  },
];
const planning = [
  [
    "Day-by-day itineraries",
    "Organise travel stops, stays, meals and activities.",
  ],
  [
    "Package pricing",
    "Set supported categories, prices and applicable discounts.",
  ],
  ["Departure schedules", "Create individual departures or repeat schedules."],
  ["Traveller capacity", "Define availability for each tour."],
];

export default function HomePage() {
  const graph = {
    ...productGraph,
    "@graph": productGraph["@graph"].map((entity) =>
      entity["@type"] === "SoftwareApplication"
        ? {
            ...entity,
            description:
              "Traos by DigolTech is tour operator and travel agency management software for India. Manage tour packages, itineraries, traveller bookings, payment records, branches and staff access.",
            featureList: [
              "Tour packages and multi-day itineraries",
              "Traveller capacity and bookings",
              "WhatsApp sharing and PDF brochures",
              "Manual payment and outstanding balance records",
              "Branch and staff access",
              "Scheduled bus seat bookings",
            ],
          }
        : entity,
    ),
  };
  return (
    <main className="tl-main" id="public-main" tabIndex={-1}>
      <StructuredData data={graph} />
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: homeFaqs.map(({ question, answer }) => ({
            "@type": "Question",
            name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        }}
      />

      <section className="tl-hero tl-container" aria-labelledby="tl-hero-title">
        <div className="tl-hero-copy" id="trial-intro">
          <p className="tl-eyebrow">
            <span /> For tour operators & travel agencies in India
          </p>
          <h1 id="tl-hero-title">
            Tour operator software to manage packages,{" "}
            <em>bookings and collections.</em>
          </h1>
          <p className="tl-lead">
            Plan itineraries, share tour details on WhatsApp, manage traveller
            bookings, and track advance payments and pending balances—all in one
            workspace.
          </p>
          <div className="tl-actions">
            <Link
              href="/auth/register"
              className="tl-button"
              data-trial-location="hero"
            >
              Start free trial <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link href="#how-it-works" className="tl-text-link">
              See how Traos works <ArrowDown size={15} aria-hidden="true" />
            </Link>
          </div>
          <p className="tl-micro">
            <Check size={14} aria-hidden="true" /> One month free. No card
            required to start.
          </p>
        </div>
        <div className="tl-hero-product">
          <TourWorkspacePreview />
          <p className="tl-preview-caption">
            <span /> Your tours. Your bookings. One connected workspace.
          </p>
        </div>
        <div className="tl-hero-bottom">
          <span>Built around your next departure</span>
          <span>
            Plan <i /> Share <i /> Book <i /> Track
          </span>
        </div>
      </section>

      <section
        className="tl-problems tl-section"
        id="why-traos"
        aria-labelledby="tl-problems-title"
      >
        <div className="tl-container">
          <div className="tl-editorial-head">
            <p className="tl-eyebrow">A familiar day at the agency</p>
            <div>
              <h2 id="tl-problems-title">
                Running a tour takes more
                <br className="tl-desktop-break" /> than a WhatsApp group.
              </h2>
              <p>
                Tour details in chats. Traveller names in spreadsheets. Payment
                notes somewhere else. Bring the work together with Traos.
              </p>
            </div>
          </div>
          <div className="tl-problem-grid">
            {[
              {
                icon: CalendarDays,
                title: "One place for tour details",
                text: "Keep itineraries, dates and package information together.",
              },
              {
                icon: Users,
                title: "A clear view of bookings",
                text: "Check traveller capacity and confirmed reservations.",
              },
              {
                icon: Wallet,
                title: "Connected payment records",
                text: "See recorded collections and outstanding balances against each booking.",
              },
            ].map(({ icon: Icon, title, text }, index) => (
              <article className="tl-problem" key={title}>
                <div className="tl-problem-top">
                  <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                  <span>0{index + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className="tl-workflow tl-section tl-container"
        id="how-it-works"
        aria-labelledby="tl-workflow-title"
      >
        <div className="tl-centered-head">
          <p className="tl-eyebrow">A simpler way to work</p>
          <h2 id="tl-workflow-title">
            From planning a tour
            <br /> to managing its bookings.
          </h2>
          <p>Follow one connected process for your next departure.</p>
        </div>
        <ol className="tl-steps">
          {steps.map(({ title, text, icon: Icon }, index) => (
            <li key={title}>
              <div className="tl-step-track">
                <span>0{index + 1}</span>
                <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="tl-planning tl-section"
        id="tour-planning"
        aria-labelledby="tl-planning-title"
      >
        <div className="tl-container tl-planning-grid">
          <div className="tl-planning-copy">
            <p className="tl-eyebrow">Packages and itineraries</p>
            <h2 id="tl-planning-title">
              A clear plan.
              <br />
              <em>Before the first booking.</em>
            </h2>
            <p>
              Keep your itinerary, departure dates, package prices and traveller
              capacity together in one tour record.
            </p>
            <ul className="tl-planning-points">
              {planning.map(([title, text]) => (
                <li key={title}>
                  <Check size={16} aria-hidden="true" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link
              href="/features/tour-booking-software"
              className="tl-text-link"
            >
              Explore tour booking features{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <TourItineraryPreview />
        </div>
      </section>

      <section
        className="tl-features tl-section tl-container"
        id="features"
        aria-labelledby="tl-features-title"
      >
        <div className="tl-split-head">
          <div>
            <p className="tl-eyebrow">Beyond tour planning</p>
            <h2 id="tl-features-title">
              The tools to run
              <br /> your agency, together.
            </h2>
          </div>
          <p>
            Manage the bookings, people and records around every departure from
            the same workspace.
          </p>
        </div>
        <div className="tl-feature-grid">
          {features.map(({ icon: Icon, title, text, slug }) => (
            <Link className="tl-feature" href={`/features/${slug}`} key={title}>
              <div className="tl-feature-top">
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                <ArrowRight size={16} aria-hidden="true" />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </Link>
          ))}
        </div>
        <p className="tl-finance-note">
          <CircleHelp size={15} aria-hidden="true" /> Traos records customer
          payments and refunds handled by your team. Actual collections and
          payouts use your own payment process.
        </p>
        <div className="tl-actions tl-actions-center">
          <Link
            href="/auth/register"
            className="tl-button"
            data-trial-location="features"
          >
            Start free trial <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/features" className="tl-text-link">
            View all features <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section
        className="tl-trial tl-container"
        id="home-pricing"
        aria-labelledby="tl-trial-title"
      >
        <div className="tl-trial-copy">
          <p className="tl-eyebrow">Your first month is on us</p>
          <h2 id="tl-trial-title">
            Try Traos with your
            <br />
            <em>next tour package.</em>
          </h2>
          <p>
            Explore your workspace free for one month and see how your agency
            can manage tours, bookings and collection records together.
          </p>
          <div className="tl-actions">
            <Link
              href="/auth/register"
              className="tl-button"
              data-trial-location="trial"
            >
              Start free trial <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/pricing" className="tl-text-link">
              View pricing <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <p className="tl-trial-terms">
            No card required for the initial free workspace month. Paid
            subscriptions require separate authorisation through Razorpay.
          </p>
          <Link href="/contact" className="tl-trial-help">
            Questions before you start? Contact our team.
          </Link>
        </div>
        <ol className="tl-onboarding">
          {[
            [
              "Create your account",
              "Register, verify your email and enter your agency details.",
            ],
            [
              "Set up your agency",
              "Bring your team and operational details into the workspace.",
            ],
            [
              "Add your first tour",
              "Start with an itinerary, departure date, prices and capacity.",
            ],
          ].map(([title, text], index) => (
            <li key={title}>
              <span>0{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="tl-faq tl-section tl-container"
        id="home-faq"
        aria-labelledby="tl-faq-title"
      >
        <div className="tl-centered-head">
          <p className="tl-eyebrow">A little clarity</p>
          <h2 id="tl-faq-title">Questions before you start?</h2>
        </div>
        <div className="tl-faq-list">
          {homeFaqs.map(({ question, answer }, index) => (
            <details key={question} open={index === 0}>
              <summary>
                {question}
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
        <Link href="/faq" className="tl-text-link tl-faq-more">
          View all FAQs <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <section
        className="tl-final tl-container"
        aria-labelledby="tl-final-title"
      >
        <p className="tl-eyebrow">Your next departure starts here</p>
        <h2 id="tl-final-title">
          Bring your next tour
          <br />
          <em>into one workspace.</em>
        </h2>
        <p>
          Plan the itinerary, share the package, manage travellers,
          <br className="tl-desktop-break" /> and keep collection records
          together with Traos.
        </p>
        <div className="tl-actions tl-actions-center">
          <Link
            href="/auth/register"
            className="tl-button"
            data-trial-location="final"
          >
            Start free trial <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/pricing" className="tl-text-link">
            View pricing <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <p className="tl-micro">
          One month of free workspace access. No card required to start.
        </p>
      </section>
    </main>
  );
}
