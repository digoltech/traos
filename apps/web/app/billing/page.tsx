import { redirect } from "next/navigation";
export const metadata = {
  title: "Subscription & billing | Traos by DigolTech",
  robots: { index: false, follow: false },
};
export default function BillingPage() {
  redirect("/dashboard/billing/setup");
}
