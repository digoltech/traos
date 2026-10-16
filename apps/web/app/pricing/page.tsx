import { Pricing } from "../../src/features/billing/Pricing";
import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Pricing",
  description:
    "Choose a monthly or yearly plan. Try Digol TravelOS free for one month.",
  path: "/pricing",
});
export default function PricingPage() {
  return <Pricing />;
}
