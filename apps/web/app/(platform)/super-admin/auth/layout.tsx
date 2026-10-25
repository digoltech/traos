import type { ReactNode } from "react";
import { AdminAuthState } from "../../../../src/features/platform/AdminAuthFlow";
import "../../../../src/styles/admin-security.css";
export default function AdminAuthLayout({ children }: { children: ReactNode }) {
  return (
    <AdminAuthState>
      <main className="admin-auth-page">
        <section className="admin-auth-card">{children}</section>
        <p className="admin-auth-footer">
          Protected platform access · Digol Tech
        </p>
      </main>
    </AdminAuthState>
  );
}
