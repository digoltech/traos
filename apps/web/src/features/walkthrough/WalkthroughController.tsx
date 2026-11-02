"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import "../../styles/walkthrough.css";
import { useAuth } from "../auth/components/AuthProvider";
import { saveWalkthroughOutcome } from "../auth/services/api-client";
import { adminRequest } from "../platform/admin-client";
import {
  buildWalkthroughSteps,
  REPLAY_WALKTHROUGH_EVENT,
  WALKTHROUGH_VERSION,
} from "./steps";

function visibleTarget(selector: string): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
      (element) => {
        if (!element.getClientRects().length) return false;
        const bounds = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return (
          style.visibility !== "hidden" &&
          bounds.width > 0 &&
          bounds.height > 0 &&
          bounds.right > 0 &&
          bounds.left < window.innerWidth &&
          bounds.bottom > 0 &&
          bounds.top < window.innerHeight
        );
      },
    ) ?? null
  );
}

export function replayWalkthrough() {
  window.dispatchEvent(new Event(REPLAY_WALKTHROUGH_EVENT));
}

export function WalkthroughController({
  platform = false,
}: {
  platform?: boolean;
}) {
  const { user, refreshUser } = useAuth();
  const userId = user?.id;
  const walkthroughVersion = user?.walkthroughVersion ?? 0;
  const onboardingCompleted = user?.onboardingCompleted;
  const emailVerified = user?.emailVerified;
  const billingAccess = user?.billingAccess;
  const pathname = usePathname();
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [notice, setNotice] = useState("");
  const steps = useMemo(
    () => (user ? buildWalkthroughSteps(user, platform) : []),
    [user, platform],
  );
  const driverRef = useRef<Driver | null>(null);
  const startingFor = useRef<string | null>(null);
  const activeRef = useRef(false);
  const ignoreDestroy = useRef(false);
  const focusBefore = useRef<HTMLElement | null>(null);
  const replayingCompletedTour = useRef(false);
  const base = platform ? "/super-admin/dashboard" : "/dashboard/home";

  const clearDriver = useCallback(() => {
    if (!driverRef.current) return;
    ignoreDestroy.current = true;
    driverRef.current.destroy();
    driverRef.current = null;
    ignoreDestroy.current = false;
  }, []);

  const finish = useCallback(
    async (outcome: "COMPLETED" | "SKIPPED") => {
      if (!activeRef.current) return;
      activeRef.current = false;
      clearDriver();
      setActive(false);
      if (focusBefore.current?.isConnected) focusBefore.current.focus();
      if (replayingCompletedTour.current) return;
      try {
        if (platform) await adminRequest("/walkthrough", { outcome }, "PUT");
        else await saveWalkthroughOutcome(outcome);
        await refreshUser();
      } catch {
        setNotice(
          "Walkthrough progress could not be saved. You can replay it from Settings.",
        );
      }
    },
    [clearDriver, platform, refreshUser],
  );

  const start = useCallback(
    (replay = false) => {
      if (!userId) return;
      clearDriver();
      replayingCompletedTour.current =
        replay && walkthroughVersion >= WALKTHROUGH_VERSION;
      focusBefore.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setNotice("");
      activeRef.current = true;
      setIndex(0);
      setActive(true);
      if (window.location.pathname !== base) router.push(base);
    },
    [base, clearDriver, router, userId, walkthroughVersion],
  );

  useEffect(() => {
    const replay = () => start(true);
    window.addEventListener(REPLAY_WALKTHROUGH_EVENT, replay);
    return () => window.removeEventListener(REPLAY_WALKTHROUGH_EVENT, replay);
  }, [start]);

  useEffect(() => {
    if (!userId || activeRef.current || startingFor.current === userId) return;
    if (walkthroughVersion >= WALKTHROUGH_VERSION) return;
    if (
      !platform &&
      (onboardingCompleted === false ||
        emailVerified === false ||
        ["SETUP_REQUIRED", "RESTRICTED"].includes(billingAccess ?? ""))
    )
      return;
    let stopped = false;
    const tryStart = () => {
      if (stopped || activeRef.current) return;
      if (
        document.querySelector(
          '.billing-setup-modal, .modal-backdrop, [role="dialog"][aria-modal="true"]',
        )
      )
        return;
      observer.disconnect();
      startingFor.current = userId;
      start();
    };
    const timer = window.setTimeout(tryStart, 850);
    const observer = new MutationObserver(() => {
      if (stopped || activeRef.current) return;
      window.setTimeout(tryStart, 350);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [
    userId,
    walkthroughVersion,
    onboardingCompleted,
    emailVerified,
    billingAccess,
    platform,
    start,
  ]);

  useEffect(() => {
    if (!active || !user || !steps.length) return;
    if (index >= steps.length) {
      const timer = window.setTimeout(() => {
        void finish("COMPLETED");
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const step = steps[index];
    if (step.route && pathname !== step.route) {
      clearDriver();
      router.push(step.route);
      return;
    }
    let cancelled = false;
    let frame = 0;
    const started = performance.now();
    const show = () => {
      if (cancelled) return;
      let target = visibleTarget(step.target);
      if (
        !target &&
        step.target.includes("data-walkthrough-link") &&
        window.matchMedia("(max-width: 900px)").matches
      ) {
        const menu = document.querySelector<HTMLButtonElement>(
          platform ? ".platform-menu" : ".mobile-tabbar .mobile-menu",
        );
        if (menu?.getAttribute("aria-expanded") === "false") menu.click();
        target = visibleTarget(step.target);
      }
      if (!target) {
        if (performance.now() - started > 3500) {
          setIndex((current) => current + 1);
          return;
        }
        frame = requestAnimationFrame(show);
        return;
      }
      clearDriver();
      const current = driver({
        animate:
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
          document.documentElement.dataset.motion !== "reduced",
        overlayColor: "#091727",
        overlayOpacity: 0.68,
        stagePadding: 9,
        stageRadius: 14,
        allowClose: true,
        overlayClickBehavior: "none",
        allowKeyboardControl: true,
        showButtons: ["previous", "next", "close"],
        showProgress: true,
        progressText: `${index + 1} of ${steps.length}`,
        prevBtnText: "Back",
        nextBtnText: "Next",
        doneBtnText: "Finish",
        closeBtnLabel: "Skip walkthrough",
        popoverClass: "traos-walkthrough",
        onNextClick: () => {
          if (index === steps.length - 1) {
            void finish("COMPLETED");
            return;
          }
          if (step.clickToVisit) {
            const link = visibleTarget(step.target);
            if (link instanceof HTMLAnchorElement) link.click();
            else router.push(step.clickToVisit);
          }
          setIndex(index + 1);
        },
        onPrevClick: () => setIndex(Math.max(0, index - 1)),
        onDoneClick: () => {
          void finish("COMPLETED");
        },
        onCloseClick: () => {
          void finish("SKIPPED");
        },
        onDestroyed: (_element, _step, { reason }) => {
          if (!ignoreDestroy.current && activeRef.current && reason !== "api")
            void finish("SKIPPED");
        },
        onPopoverRender: (popover) => {
          const skip = document.createElement("button");
          skip.type = "button";
          skip.className = "traos-walkthrough-skip";
          skip.textContent = "Skip tour";
          skip.addEventListener("click", () => {
            void finish("SKIPPED");
          });
          popover.footer.prepend(skip);
          if (index === 0) popover.previousButton.hidden = true;
        },
      });
      driverRef.current = current;
      current.highlight({
        element: target,
        popover: {
          title: step.title,
          description: step.description,
          side: "bottom",
          align: "start",
          showButtons: ["previous", "next", "close"],
          showProgress: true,
          progressText: `${index + 1} of ${steps.length}`,
          nextBtnText: index === steps.length - 1 ? "Finish" : "Next",
        },
      });
      if (step.clickToVisit) {
        const onClick = () => setIndex(index + 1);
        target.addEventListener("click", onClick, { once: true });
        cleanupClick = () => target.removeEventListener("click", onClick);
      }
    };
    let cleanupClick: () => void = () => {};
    frame = requestAnimationFrame(show);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cleanupClick();
      clearDriver();
    };
  }, [
    active,
    index,
    steps,
    pathname,
    platform,
    router,
    clearDriver,
    finish,
    user,
  ]);

  useEffect(
    () => () => {
      activeRef.current = false;
      clearDriver();
    },
    [clearDriver],
  );

  return notice ? (
    <div className="walkthrough-notice" role="status">
      {notice}
      <button
        type="button"
        onClick={() => setNotice("")}
        aria-label="Dismiss message"
      >
        ×
      </button>
    </div>
  ) : null;
}
