import Link from "next/link";
import { Translate } from "../../src/i18n/Translate";
import { PublicLayout } from "../../src/ui/PublicLayout";
import { approvedPrivacyNotice } from "../../src/lib/legal";

export const dynamic = "force-dynamic";

export default function PrivacyPolicyPage() {
  const notice = approvedPrivacyNotice();

  return (
    <PublicLayout
      eyebrow="YOUR DATA"
      title="Privacy Policy"
      intro="How Traos by DigolTech uses and protects information provided by travel businesses, their teams, and passengers."
    >
      <div className="legal-copy">
        <p className="legal-date">
          <Translate text="Last updated 6 November 2026" />
        </p>
        <h2>
          <Translate text="Who is responsible" />
        </h2>
        <p>
          {notice ? (
            <>
              {notice.legalName}, {notice.address}
              <Translate text=", is responsible for this platform. Contact us about privacy at" />{" "}
              <a href={`mailto:${notice.email}`}>{notice.email}</a>.
            </>
          ) : (
            <>
              <Translate text="DigolTech provides Traos. For questions about how your information is handled, please" />{" "}
              <Link href="/contact">
                <Translate text="contact us" />
              </Link>
              .
            </>
          )}
        </p>
        <h2>
          <Translate text="Data we use" />
        </h2>
        <p>
          <Translate text="We process agency staff account details, access permissions, security and audit records, and booking information including passenger names, contact details, age, travel details and any identity document details entered by the agency. Payment and refund records describe offline transactions; card numbers are not collected by this platform." />
        </p>
        <h2>
          <Translate text="Why we use it" />
        </h2>
        <p>
          <Translate text="We use this data to run the platform, manage trips and bookings, contact passengers about their journeys, keep financial records, prevent misuse and respond to privacy requests. Agency staff access is restricted according to their role and agency." />
        </p>
        <h2>
          <Translate text="Service providers and location" />
        </h2>
        <p>
          <Translate text="We use service providers for hosting, database storage, transactional email and subscription payments. Messaging providers receive contact details when an agency uses a configured SMS or WhatsApp feature. Authorized agency staff can access information for their agency according to their permissions. Contact us for current provider and data location details." />
        </p>
        <h2>
          <Translate text="Retention and security" />
        </h2>
        <p>
          {notice?.retention ?? (
            <Translate text="We keep information while it is needed to provide the service, support bookings and accounts, resolve requests, and meet applicable record keeping obligations. Contact us for details about a particular record." />
          )}
        </p>
        <p>
          <Translate text="We limit access by role, protect connections, keep audit records and review identity before handling an access or deletion request. Some booking or finance information may need to be retained where an operational or legal obligation applies." />
        </p>
        <h2>
          <Translate text="Your choices and requests" />
        </h2>
        <p>
          <Translate text="You may ask for access, correction, or deletion of personal data, withdraw consent where processing relies on consent, nominate another person to exercise applicable rights, or raise a grievance by" />{" "}
          {notice ? (
            <a href={`mailto:${notice.email}`}>
              <Translate text="contacting us" />
            </a>
          ) : (
            <Link href="/contact">
              <Translate text="contacting us" />
            </Link>
          )}
          <Translate text=". Passengers can also" />{" "}
          <Link href="/privacy/request">
            <Translate text="submit an access or deletion request online" />
          </Link>
          <Translate text=". We verify identity before disclosing or changing records. We will explain any retention or refusal decision." />
        </p>
        <h2>
          <Translate text="Cookies and preferences" />
        </h2>
        <p>
          <Translate text="The site uses cookies for account sessions and language selection. It stores display preferences in your browser so your chosen appearance is remembered. You can clear these through your browser settings, though signing in or saved preferences may be affected." />
        </p>
        <h2>
          <Translate text="Changes to this notice" />
        </h2>
        <p>
          <Translate text="We may update this page when the service or our data practices change. The date at the top shows when this page was last updated." />
        </p>
      </div>
    </PublicLayout>
  );
}
