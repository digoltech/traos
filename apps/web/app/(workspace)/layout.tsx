import { privateMetadata } from "../../src/lib/seo";
export const metadata = privateMetadata;
import type { ReactNode } from "react";
import "../../src/styles/workspace.css";
import { ConfirmationProvider } from "../../src/ui/ConfirmationModal";
import { Shell } from "../../src/App";
import { AuthProvider } from "../../src/features/auth/components/AuthProvider";
import { getRequestUser } from "../../src/features/auth/server";
import { BillingGate } from "../../src/features/billing/BillingGate";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getRequestUser();
  return (
    <AuthProvider initialUser={user}>
      <ConfirmationProvider>
        <BillingGate>
          <Shell>{children}</Shell>
        </BillingGate>
      </ConfirmationProvider>
    </AuthProvider>
  );
}
