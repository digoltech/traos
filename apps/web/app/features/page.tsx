import { featurePages } from "../../src/features/marketing/content";
import { MarketingContentIndex } from "../../src/features/marketing/MarketingContentPage";
import { publicMetadata } from "../../src/lib/seo";

export const metadata = publicMetadata({
  title: "Bus & Travel Agency Management Software Features",
  description:
    "Traos by DigolTech features for bus operators and travel agencies: route planning, the booking desk, branch and role control, and collections and refunds in one workspace.",
  path: "/features",
});
export default function FeaturesPage() {
  return <MarketingContentIndex kind="features" pages={featurePages} />;
}
