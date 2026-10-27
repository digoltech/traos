import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Privacy Policy",
  description:
    "Learn how Traos by DigolTech uses and protects account, agency, booking and passenger information.",
  path: "/privacy-policy",
});
export default function PageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
