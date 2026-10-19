import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Contact Digol Tours",
  description:
    "Contact Digol Tours about Digol TravelOS, bus booking software, agency operations, your account or support.",
  path: "/contact",
});
export default function PageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
