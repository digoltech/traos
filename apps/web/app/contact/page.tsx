import { ContactInquiry } from "../../src/features/marketing/ContactInquiry";
import { PublicLayout } from "../../src/ui/PublicLayout";

export default function ContactPage() {
  return (
    <PublicLayout
      eyebrow="TALK TO THE TEAM"
      title="Tell us how you run today"
      intro="Questions about rollout, pricing, migration or your own operation? Send us the shape of your business and we will come back with a plan for it."
    >
      <ContactInquiry />
    </PublicLayout>
  );
}
