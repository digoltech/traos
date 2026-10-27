import { notFound } from "next/navigation";
import Link from "next/link";
import { Translate } from "../../src/i18n/Translate";
import { PublicLayout } from "../../src/ui/PublicLayout";
import { approvedPrivacyNotice } from "../../src/lib/legal";

export const dynamic = "force-dynamic";

export default function PrivacyPolicyPage() {
  const notice = approvedPrivacyNotice();
  if (!notice) notFound();

  return (
    <PublicLayout
      eyebrow="YOUR DATA"
      title="Privacy Policy"
      intro="How Traos by DigolTech uses and protects information provided by travel businesses, their teams, and passengers."
    >
      <div className="legal-copy">
        <h2>
          <Translate text="Who is responsible" />
        </h2>
        <p>
          {notice.legalName}, {notice.address}
          <Translate text=", is responsible for this platform. Contact us about privacy at" />{" "}
          <a href={`mailto:${notice.email}`}>{notice.email}</a>.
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
          <Translate text="Our hosting and database providers include Hostinger and Supabase. We use Reloop for transactional email and Razorpay for agency subscription payments. SMS and WhatsApp providers receive contact details only when those channels are configured and used. Authorized agency staff can access data for their agency. Contact us for current provider and transfer details." />
        </p>
        <h2>
          <Translate text="Retention and security" />
        </h2>
        <p>{notice.retention}</p>
        <p>
          <Translate text="We limit access by role, protect connections, keep audit records and review identity before handling an access or deletion request. Some booking or finance information may need to be retained where an operational or legal obligation applies." />
        </p>
        <h2>
          <Translate text="Your choices and requests" />
        </h2>
        <p>
          <Translate text="You may ask for access, correction, or deletion of personal data, withdraw consent where processing relies on consent, nominate another person to exercise applicable rights, or raise a grievance by contacting" />{" "}
          <a href={`mailto:${notice.email}`}>{notice.email}</a>
          <Translate text=". Passengers can also" />{" "}
          <Link href="/privacy/request">
            <Translate text="submit an access or deletion request online" />
          </Link>
          <Translate text=". We verify identity before disclosing or changing records. We will explain any retention or refusal decision." />
        </p>
      </div>
    </PublicLayout>
  );
}
