"use client";

import "../styles/marketing.css";
import type { ReactNode } from "react";
import { useTranslations } from "../i18n/LocaleProvider";

export function PublicLayout({
  eyebrow,
  title,
  intro,
  children,
  contentLanguage,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
  contentLanguage?: string;
}) {
  const t = useTranslations();
  return (
    <div className="public-page">
      <main className="public-content" lang={contentLanguage}>
        <div className="public-intro" data-intro-root>
          <span data-intro="eyebrow">{t(eyebrow)}</span>
          <h1 data-intro="line">
            <span>{t(title)}</span>
          </h1>
          <p data-intro="copy">{t(intro)}</p>
        </div>
        <div className="public-body">{children}</div>
      </main>
    </div>
  );
}
