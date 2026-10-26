import { BillingWorkspace } from "../../../../src/features/billing/BillingWorkspace";

export const metadata = { title: "Subscription & billing" };

export default function DashboardBillingPage() {
  return <BillingWorkspace embedded />;
}
