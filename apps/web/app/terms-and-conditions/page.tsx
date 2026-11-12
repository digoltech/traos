import Link from "next/link";
import { Translate } from "../../src/i18n/Translate";
import { PublicLayout } from "../../src/ui/PublicLayout";
import "../../src/styles/terms.css";

const sections = [
  { id: "about-the-service", label: "About the service" },
  { id: "accounts-and-access", label: "Accounts and access" },
  { id: "your-operational-data", label: "Your operational data" },
  { id: "plans-and-payments", label: "Plans and payments" },
  { id: "acceptable-use", label: "Acceptable use" },
  { id: "service-changes-and-support", label: "Service changes and support" },
  { id: "privacy", label: "Privacy" },
] as const;

export default function TermsPage() {
  return (
    <PublicLayout
      eyebrow="USING THE PLATFORM"
      title="Terms & Conditions"
      intro="The practical terms for using Traos by DigolTech to manage travel operations."
    >
      <div className="terms-layout">
        <aside className="terms-sidebar">
          <div className="terms-sidebar-inner">
            <p className="terms-sidebar-title">
              <Translate text="On this page" />
            </p>
            <nav aria-label="On this page" className="terms-nav">
              {sections.map((section) => (
                <a href={`#${section.id}`} key={section.id}>
                  <Translate text={section.label} />
                </a>
              ))}
            </nav>
            <div className="terms-sidebar-links">
              <Link href="/contact">
                <Translate text="Contact" />
              </Link>
              <Link href="/privacy-policy">
                <Translate text="Privacy Policy" />
              </Link>
            </div>
          </div>
        </aside>

        <div className="terms-document legal-copy">
          <div className="terms-document-meta">
            <span className="terms-route-mark" aria-hidden="true" />
            <span>
              <Translate text="Last updated 3 October 2026" />
            </span>
          </div>

          <section className="terms-section" id="about-the-service">
            <span className="terms-section-number" aria-hidden="true">
              01
            </span>
            <div>
              <h2>
                <Translate text="About the service" />
              </h2>
              <p>
                <Translate text="Traos by DigolTech is provided by DigolTech to help travel businesses manage agencies, branches, people, vehicles, routes, trips, bookings, and financial records. These terms apply when you create an account or use the platform." />
              </p>
            </div>
          </section>

          <section className="terms-section" id="accounts-and-access">
            <span className="terms-section-number" aria-hidden="true">
              02
            </span>
            <div>
              <h2>
                <Translate text="Accounts and access" />
              </h2>
              <p>
                <Translate text="Provide accurate account and business information, keep your sign-in details secure, and use access only for your authorized role. Agency administrators are responsible for the people they invite and the permissions they assign." />
              </p>
            </div>
          </section>

          <section className="terms-section" id="your-operational-data">
            <span className="terms-section-number" aria-hidden="true">
              03
            </span>
            <div>
              <h2>
                <Translate text="Your operational data" />
              </h2>
              <p>
                <Translate text="Your agency is responsible for the accuracy of schedules, fares, passenger details, bookings, payments, refund decisions, and other data entered by its team. Use the platform only for lawful travel operations and respect the privacy of passengers and staff." />
              </p>
            </div>
          </section>

          <section className="terms-section" id="plans-and-payments">
            <span className="terms-section-number" aria-hidden="true">
              04
            </span>
            <div>
              <h2>
                <Translate text="Plans and payments" />
              </h2>
              <p>
                <Translate text="An agency's selected subscription plan, displayed price, trial period, and renewal terms apply to its account. Razorpay handles subscription authorization and recurring charges when enabled. The billing page shows the agency's current access and cancellation state. Bookings, passenger payments, refunds, and settlements recorded by agency staff remain separate operational records; recording them does not collect or refund money through Razorpay." />
              </p>
            </div>
          </section>

          <section className="terms-section" id="acceptable-use">
            <span className="terms-section-number" aria-hidden="true">
              05
            </span>
            <div>
              <h2>
                <Translate text="Acceptable use" />
              </h2>
              <p>
                <Translate text="Do not misuse the service, interfere with its security or availability, access another agency’s data, upload harmful material, or use the platform for fraudulent bookings or transactions." />
              </p>
            </div>
          </section>

          <section className="terms-section" id="service-changes-and-support">
            <span className="terms-section-number" aria-hidden="true">
              06
            </span>
            <div>
              <h2>
                <Translate text="Service changes and support" />
              </h2>
              <p>
                <Translate text="We may update features or these terms as the service develops. We will provide appropriate notice for material changes. If you need help or want to discuss your account," />{" "}
                <Link href="/contact">
                  <Translate text="contact us" />
                </Link>
                .
              </p>
            </div>
          </section>

          <section className="terms-section" id="privacy">
            <span className="terms-section-number" aria-hidden="true">
              07
            </span>
            <div>
              <h2>
                <Translate text="Privacy" />
              </h2>
              <p>
                <Translate text="See the" />{" "}
                <Link href="/privacy-policy">
                  <Translate text="Privacy Policy" />
                </Link>{" "}
                <Translate text="for information about personal data and your choices." />
              </p>
            </div>
          </section>
        </div>
      </div>
    </PublicLayout>
  );
}
