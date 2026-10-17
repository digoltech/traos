import { Pricing } from "../../src/features/billing/Pricing";
import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Travel Agency Software Plans",
  description:
    "Check Digol TravelOS plan availability for your travel agency and review published monthly or yearly options when available.",
  path: "/pricing",
});
export default function PricingPage() {
  return <Pricing />;
}
