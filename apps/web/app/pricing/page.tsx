import { Pricing } from "../../src/features/billing/Pricing";
import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Pricing for Bus & Travel Agency Software",
  description:
    "Digol TravelOS plans for bus operators and travel agencies. Start with a free month, then pay monthly or yearly — every plan includes the full workspace.",
  path: "/pricing",
});
export default function PricingPage() {
  return <Pricing />;
}
