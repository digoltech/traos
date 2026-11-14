"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import { useMobileViewport } from "./useMobileViewport";
import { useModalFocus } from "./useModalFocus";

/** Keeps controlled legacy filter forms in one place, with a phone dialog. */
export function MobileFilterPanel({
  children,
  count,
}: {
  children: ReactNode;
  count: number;
}) {
  const t = useTranslations();
  const phone = useMobileViewport();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useModalFocus(phone && open, ref, close);
  useEffect(() => {
    if (phone) return;
    const timer = window.setTimeout(close, 0);
    return () => window.clearTimeout(timer);
  }, [phone, close]);
  if (!phone) return children;
  return (
    <>
      <button
        className="mobile-filter-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {t("Filters")} ({count})
      </button>
      {open && (
        <div
          className="mobile-filter-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            className="mobile-filter-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t("Filters")}
            ref={ref}
            tabIndex={-1}
            onSubmit={(event) => {
              if ((event.target as HTMLFormElement).checkValidity()) close();
            }}
          >
            <header>
              <h2>{t("Filters")}</h2>
              <button type="button" aria-label={t("Close")} onClick={close}>
                <X size={20} />
              </button>
            </header>
            {children}
            <button
              type="button"
              className="button button-primary mobile-filter-done"
              onClick={close}
            >
              {t("Done")}
            </button>
          </section>
        </div>
      )}
    </>
  );
}
