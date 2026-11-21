import type { ReactNode } from "react";
import { LanguageSelector } from "../../../../src/i18n/LanguageSelector";
import "../../../../src/styles/admin-security.css";
export default function AdminAuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="admin-auth-page">
      <div className="admin-auth-language">
        <LanguageSelector />
      </div>
      <section className="admin-auth-card">{children}</section>
      <p className="admin-auth-footer">Protected platform access · DigolTech</p>
    </main>
  );
}
