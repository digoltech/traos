import { guidePages } from "../../src/features/marketing/content";
import { MarketingContentIndex } from "../../src/features/marketing/MarketingContentPage";
import { publicMetadata } from "../../src/lib/seo";

export const metadata = publicMetadata({
  title: "Guides for Bus & Travel Agency Operations",
  description:
    "Practical Traos by DigolTech guides for the bus booking workflow, agency roles, branch permissions and day-end reporting.",
  path: "/guides",
});
export default function GuidesPage() {
  return <MarketingContentIndex kind="guides" pages={guidePages} />;
}
