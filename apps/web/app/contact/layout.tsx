import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Talk to the Traos Team",
  description:
    "Tell us how you run your bus or travel business. Get help with Traos by DigolTech rollout, pricing, migration, branch setup or support.",
  path: "/contact",
});
export default function PageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
