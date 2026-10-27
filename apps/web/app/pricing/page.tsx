import { Pricing } from "../../src/features/billing/Pricing";
import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Pricing for Bus & Travel Agency Software",
  description:
    "Traos by DigolTech Plus and Pro plans for travel agencies. Get your first month free. Cancel anytime, with separate savings on annual billing.",
  path: "/pricing",
});
export default function PricingPage() {
  return <Pricing />;
}
