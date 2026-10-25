import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { privateMetadata } from "../../../../src/lib/seo";
import { getRequestUser } from "../../../../src/features/auth/server";
import { AuthProvider } from "../../../../src/features/auth/components/AuthProvider";
import { ConfirmationProvider } from "../../../../src/ui/ConfirmationModal";
import { PlatformShell } from "../../../../src/features/platform/PlatformShell";
import "../../../../src/styles/platform.css";
import "../../../../src/styles/admin-security.css";

export const metadata = privateMetadata;

export default async function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getRequestUser();
  if (!user) redirect("/super-admin/auth/login");
  if (user.role !== "SUPER_ADMIN") redirect("/dashboard/home");

  return (
    <AuthProvider initialUser={user} realm="ADMIN">
      <ConfirmationProvider>
        <PlatformShell>{children}</PlatformShell>
      </ConfirmationProvider>
    </AuthProvider>
  );
}
