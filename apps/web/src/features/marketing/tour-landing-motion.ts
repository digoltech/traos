import { animate, inView } from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;
type Controls = {
  complete: () => void;
  cancel: () => void;
  then: (resolve: () => void) => PromiseLike<void>;
};

/** Progressively enhances existing server-rendered content; never hides it in CSS. */
export function animateTourLanding(root: HTMLElement) {
  let disposed = false;
  const cleanups: (() => void)[] = [];
  const running = new Map<HTMLElement, Controls>();
  const revealing = new Set<HTMLElement>();
  const originals = new Map<
    HTMLElement,
    { opacity: string; transform: string }
  >();
  const mobile = window.matchMedia("(max-width: 760px)").matches;

  function remember(element: HTMLElement) {
    if (!originals.has(element))
      originals.set(element, {
        opacity: element.style.opacity,
        transform: element.style.transform,
      });
  }
  function restore(element: HTMLElement) {
    const original = originals.get(element);
    if (!original) return;
    element.style.opacity = original.opacity;
    element.style.transform = original.transform;
  }
  function reveal(
    selector: string,
    {
      distance = 12,
      duration = 0.55,
      step = 0,
      columns = 1,
      scale = false,
      fromOpacity = 0,
    }: {
      distance?: number;
      duration?: number;
      step?: number;
      columns?: number;
      scale?: boolean;
      fromOpacity?: number;
    } = {},
  ) {
    const elements = Array.from(root.querySelectorAll<HTMLElement>(selector));
    const stop = inView(
      elements,
      (target) => {
        if (disposed) return;
        const element = target as HTMLElement;
        const index = elements.indexOf(element);
        remember(element);
        revealing.add(element);
        const travel = mobile ? Math.min(distance, 10) : distance;
        const animation = animate(
          element,
          {
            opacity: [fromOpacity, 1],
            transform: scale
              ? [
                  `translateY(${travel}px) scale(0.985)`,
                  "translateY(0px) scale(1)",
                ]
              : [`translateY(${travel}px)`, "translateY(0px)"],
          },
          { duration, delay: (index % columns) * step, ease },
        );
        running.set(element, animation);
        animation.then(() => {
          if (disposed || running.get(element) !== animation) return;
          revealing.delete(element);
          running.delete(element);
          restore(element);
        });
      },
      { amount: 0.12, margin: "0px 0px -24px 0px" },
    );
    cleanups.push(stop);
  }

  // Whole headings retain their natural wrapping and accessibility semantics.
  reveal(".tl-hero-copy > *", {
    distance: 10,
    step: 0.055,
    columns: 5,
    duration: 0.6,
    fromOpacity: 0.55,
  });
  reveal(".tl-hero-product > .tl-workspace", {
    distance: 18,
    duration: 0.75,
    scale: true,
    fromOpacity: 0.65,
  });
  reveal(".tl-preview-caption", { distance: 6, duration: 0.45 });
  reveal(
    ".tl-editorial-head > .tl-eyebrow, .tl-editorial-head > div > *, .tl-centered-head > *, .tl-planning-copy > .tl-eyebrow, .tl-planning-copy > h2, .tl-planning-copy > p:not(.tl-eyebrow), .tl-split-head > div > *, .tl-split-head > p",
    { step: 0.045, columns: 3 },
  );
  reveal(".tl-problem", { step: mobile ? 0 : 0.065, columns: 3 });
  reveal(".tl-steps > li", { step: mobile ? 0 : 0.065, columns: 4 });
  reveal(".tl-planning-points > li", { distance: 8, step: 0.035, columns: 2 });
  reveal(".tl-itinerary", { distance: 18, duration: 0.7, scale: true });
  reveal(".tl-feature", {
    step: mobile ? 0 : 0.05,
    columns: window.innerWidth > 1100 ? 4 : 2,
  });
  reveal(".tl-trial-copy > *, .tl-onboarding > li", {
    distance: 10,
    step: 0.04,
    columns: 3,
  });
  reveal(".tl-faq-list > details", { distance: 8, duration: 0.45 });
  reveal(".tl-final > *", { distance: 10, step: 0.05, columns: 5 });

  // Small hover responses only on devices with a precise pointer. No continuous loops.
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  for (const element of root.querySelectorAll<HTMLElement>(
    ".tl-workspace, .tl-itinerary, .tl-feature",
  )) {
    const enter = () => {
      if (!finePointer.matches || revealing.has(element) || disposed) return;
      remember(element);
      const animation = animate(
        element,
        { transform: "translateY(-3px)" },
        { duration: 0.22, ease },
      );
      running.set(element, animation);
    };
    const leave = () => {
      if (revealing.has(element) || disposed || !originals.has(element)) return;
      const animation = animate(
        element,
        { transform: "translateY(0px)" },
        { duration: 0.28, ease },
      );
      running.set(element, animation);
      animation.then(() => {
        if (disposed || running.get(element) !== animation) return;
        running.delete(element);
        restore(element);
      });
    };
    element.addEventListener("pointerenter", enter);
    element.addEventListener("pointerleave", leave);
    cleanups.push(() => {
      element.removeEventListener("pointerenter", enter);
      element.removeEventListener("pointerleave", leave);
    });
  }

  for (const details of root.querySelectorAll<HTMLDetailsElement>(
    ".tl-faq-list details",
  )) {
    const toggle = () => {
      const answer = details.querySelector<HTMLElement>("p");
      if (!details.open || !answer || disposed) return;
      remember(answer);
      running.get(answer)?.cancel();
      const animation = animate(
        answer,
        { opacity: [0, 1], transform: ["translateY(4px)", "translateY(0px)"] },
        { duration: 0.24, ease },
      );
      running.set(answer, animation);
      animation.then(() => {
        if (disposed || running.get(answer) !== animation) return;
        running.delete(answer);
        restore(answer);
      });
    };
    details.addEventListener("toggle", toggle);
    cleanups.push(() => details.removeEventListener("toggle", toggle));
  }

  return () => {
    disposed = true;
    cleanups.forEach((cleanup) => cleanup());
    running.forEach((animation) => {
      animation.complete();
      animation.cancel();
    });
    originals.forEach((_, element) => restore(element));
    running.clear();
    revealing.clear();
  };
}
