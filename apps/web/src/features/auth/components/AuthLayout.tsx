"use client";

import { cn } from "../../../lib/utils";
import "../../../styles/account.css";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  CircleHelp,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Brand } from "../../../ui/Brand";
import { LanguageSelector } from "../../../i18n/LanguageSelector";
import { useTranslations } from "../../../i18n/LocaleProvider";
import type { ReactNode } from "react";

export function AuthLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const loginPage = usePathname() === "/auth/login";
  return (
    <div className={cn("auth-shell")}>
      <header className={cn("auth-header")}>
        <div className="auth-header-brand">
          <Brand className="auth-brand" />
          <span className="auth-header-note">
            <ShieldCheck size={14} aria-hidden="true" />{" "}
            {t("Secure account access")}
          </span>
        </div>
        <nav className="auth-header-links" aria-label={t("Account navigation")}>
          <Link
            className="auth-header-control auth-help"
            href="/contact"
            aria-label={t("Need help?")}
          >
            <CircleHelp size={17} aria-hidden="true" />
            <span>{t("Need help?")}</span>
          </Link>
          <LanguageSelector className="auth-header-control auth-language" />
          <Link
            className="button button-primary auth-header-cta"
            href={loginPage ? "/auth/register" : "/auth/login"}
          >
            {t(loginPage ? "Create account" : "Sign in")}{" "}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className={cn("auth-main")}>
        <aside
          className={cn("auth-visual")}
          aria-label="A scenic coach journey through green hills"
        >
          <Image
            className="auth-visual-image"
            src="/auth-travel-hero.jpg"
            alt=""
            fill
            priority
            unoptimized
            sizes="(max-width: 520px) 100vw, (max-width: 1000px) 46vw, 38vw"
          />
          <div className={cn("auth-visual-content")}>
            <span className={cn("auth-visual-kicker")}>
              {t("A smoother way to move")}
            </span>
            <h1>{t("Every journey starts with a better plan.")}</h1>
            <p>
              {t(
                "Keep your routes, seats, team, and bookings moving together with Traos by DigolTech.",
              )}
            </p>
            <div className={cn("auth-visual-proof")}>
              <span className={cn("auth-proof-icon")}>
                <ShieldCheck size={17} />
              </span>
              <span>
                <strong>{t("Built for travel teams")}</strong>
                <small>{t("From the first booking to the final stop")}</small>
              </span>
              <ArrowUpRight size={17} />
            </div>
          </div>
          <span className={cn("auth-image-caption")}>
            {t("The road ahead, made simpler.")}
          </span>
        </aside>
        <section
          className={cn("auth-form-panel")}
          aria-label={t("Account access")}
        >
          <div className={cn("auth-form-inner")}>{children}</div>
        </section>
      </main>

      <footer className={cn("auth-footer")}>
        <span>© {new Date().getFullYear()} DigolTech</span>
        <nav aria-label={t("Legal and support")}>
          <Link href="/privacy-policy">{t("Privacy Policy")}</Link>
          <Link href="/terms-and-conditions">{t("Terms")}</Link>
          <Link href="/contact">{t("Contact")}</Link>
        </nav>
        <span className={cn("auth-footer-secure")}>
          <ShieldCheck size={14} /> {t("Secure account access")}
        </span>
      </footer>
    </div>
  );
}
