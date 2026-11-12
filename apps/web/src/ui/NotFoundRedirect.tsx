"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "../i18n/LocaleProvider";

export function NotFoundRedirect() {
  const router = useRouter();
  const t = useTranslations();
  const [remaining, setRemaining] = useState(3);

  useEffect(() => {
    const interval = window.setInterval(
      () => setRemaining((value) => Math.max(0, value - 1)),
      1000,
    );
    const redirect = window.setTimeout(() => router.replace("/"), 3000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(redirect);
    };
  }, [router]);

  return (
    <span className="route-404-countdown" role="status" aria-live="polite">
      {t("Returning home in")} {remaining}s
    </span>
  );
}
