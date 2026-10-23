import { Pricing } from "../../src/features/billing/Pricing";
import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Pricing for Bus & Travel Agency Software",
  description:
    "Digol TravelOS Plus and Pro plans for travel agencies. Get your first month free, or save two months with annual billing.",
  path: "/pricing",
});
export default function PricingPage() {
  return <Pricing />;
}
