import { publicMetadata } from "../../src/lib/seo";

export const metadata = publicMetadata({
  title: "FAQs about Bus Booking & Travel Agency Software",
  description:
    "Answers about Traos by DigolTech plans, billing, bookings, tours, branch access, and getting started.",
  path: "/faq",
});

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return children;
}
