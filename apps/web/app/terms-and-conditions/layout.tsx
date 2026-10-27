import { publicMetadata } from "../../src/lib/seo";
export const metadata = publicMetadata({
  title: "Terms & Conditions",
  description:
    "Read the terms for using Traos by DigolTech to manage bus bookings, trips, teams and financial records.",
  path: "/terms-and-conditions",
});
export default function PageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
