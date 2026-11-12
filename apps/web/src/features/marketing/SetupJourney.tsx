"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";

const SetupScene = dynamic(() => import("./SetupScene"), {
  ssr: false,
  loading: StoryFallback,
});

const steps = [
  {
    id: "operation",
    label: "Agency & staff",
    title: "Add your agency and team",
    copy: "Create branches, invite staff and assign their roles and permissions.",
    detail: "Agency / branches / roles",
    image: null,
  },
  {
    id: "routes",
    label: "Fleet & routes",
    title: "Add buses, routes and trips",
    copy: "Set up seat layouts, stops and trip schedules before taking bookings.",
    detail: "Fleet / routes / trips",
    image: "/landing/routes-demo.jpg",
  },
  {
    id: "bookings",
    label: "Bookings",
    title: "Create a booking",
    copy: "Find a trip, select seats and enter passenger and payment details.",
    detail: "Trip / seat / passenger",
    image: "/landing/booking-demo.jpg",
  },
  {
    id: "finance",
    label: "Finance",
    title: "Review collections and refunds",
    copy: "Check payment records, refunds and commissions by branch.",
    detail: "Collections / refunds / reports",
    image: "/landing/finance-demo.jpg",
  },
];

function StoryFallback() {
  return (
    <div className="setup-fallback">
      <div className="setup-fallback-window">
        <span>Traos by DigolTech / Your workspace</span>
        <Image
          src="/landing/routes-demo.jpg"
          alt=""
          width={1092}
          height={398}
          sizes="(max-width: 760px) 80vw, 42vw"
        />
      </div>
    </div>
  );
}

class StoryBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <StoryFallback /> : this.props.children;
  }
}

export function SetupJourney() {
  const journey = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const invalidate = useRef<(() => void) | null>(null);
  const visitedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [visited, setVisited] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = true;
    let motionLoading = false;
    let mediaContext: { revert: () => void } | null = null;
    const initializeMotion = async () => {
      if (motion.matches || motionLoading || mediaContext) return;
      motionLoading = true;
      try {
        const [{ gsap }, { ScrollTrigger }] = await Promise.all([
          import("gsap"),
          import("gsap/ScrollTrigger"),
        ]);
        if (!active) return;
        gsap.registerPlugin(ScrollTrigger);
        const media = gsap.matchMedia();
        mediaContext = media;
        media.add("(prefers-reduced-motion: no-preference)", () => {
          const chapters = journey.current?.querySelectorAll(".setup-chapter");
          if (!chapters?.length) return;
          const tween = gsap.fromTo(
            progress,
            { current: 0 },
            {
              current: steps.length - 1,
              ease: "none",
              scrollTrigger: {
                trigger: chapters[0],
                start: () =>
                  window.innerWidth <= 760 ? "center 73%" : "center center",
                endTrigger: chapters[chapters.length - 1],
                end: () =>
                  window.innerWidth <= 760 ? "center 73%" : "center center",
                scrub: 0.65,
                invalidateOnRefresh: true,
              },
              onUpdate: () => {
                invalidate.current?.();
                setActive((previous) => {
                  const next = Math.round(progress.current);
                  return previous === next ? previous : next;
                });
              },
            },
          );
          return () => {
            tween.scrollTrigger?.kill();
            tween.kill();
          };
        });
      } catch {
        // The static story content remains usable if optional motion fails to load.
      } finally {
        motionLoading = false;
      }
    };
    const update = () => {
      const probe = document.createElement("canvas");
      const context = probe.getContext("webgl2");
      setReady(Boolean(context) && !motion.matches);
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    };
    update();
    const onMotionChange = () => {
      update();
      if (!motion.matches && visitedRef.current) void initializeMotion();
    };
    motion.addEventListener("change", onMotionChange);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          visitedRef.current = true;
          setVisited(true);
          invalidate.current?.();
          if (!motion.matches) void initializeMotion();
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    if (stage.current) observer.observe(stage.current);
    return () => {
      active = false;
      motion.removeEventListener("change", onMotionChange);
      mediaContext?.revert();
      observer.disconnect();
    };
  }, []);

  function selectStep(index: number) {
    setActive(index);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    document.getElementById(`setup-${steps[index].id}`)?.scrollIntoView({
      behavior: reduced ? "instant" : "smooth",
      block: "center",
    });
  }

  return (
    <section
      className="ops-how ops-container setup-story"
      id="how-it-works"
      aria-labelledby="setup-title"
    >
      <div className="ops-section-head ops-head-inline" data-reveal>
        <div>
          <span className="ops-eyebrow">Setup</span>
          <h2 id="setup-title">
            Set up your agency
            <br />
            <span>Then start taking bookings</span>
          </h2>
        </div>
        <Link className="ops-button ops-button-outline" href="/auth/register">
          Create account
        </Link>
      </div>
      <div className="setup-journey" ref={journey}>
        <div className="setup-chapters">
          {steps.map((step, index) => (
            <article
              className="setup-chapter"
              id={`setup-${step.id}`}
              key={step.id}
              data-active={active === index}
            >
              <span className="setup-chapter-number">
                0{index + 1}
                <i />
              </span>
              <span className="ops-eyebrow">{step.label}</span>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
              <span className="setup-chapter-detail">{step.detail}</span>
              {step.image && (
                <Image
                  className="setup-mobile-screen"
                  src={step.image}
                  alt={`${step.label} in the Traos by DigolTech demo workspace`}
                  width={index === 3 ? 1065 : 1092}
                  height={index === 1 ? 398 : index === 2 ? 410 : 355}
                  sizes="90vw"
                />
              )}
            </article>
          ))}
        </div>
        <div className="setup-stage" ref={stage}>
          <div className="setup-stage-top">
            <span>Setup preview</span>
            <span>0{active + 1} / 04</span>
          </div>
          <div className="setup-canvas" aria-hidden="true">
            {ready && visited ? (
              <StoryBoundary>
                <SetupScene
                  progress={progress}
                  invalidateRef={invalidate}
                  metricsRef={stage}
                />
              </StoryBoundary>
            ) : (
              <StoryFallback />
            )}
          </div>
          <div className="setup-stage-bottom">
            <span>{steps[active].detail}</span>
            <small>Demo workspace</small>
          </div>
          <nav className="setup-step-controls" aria-label="Explore setup steps">
            {steps.map((step, index) => (
              <button
                key={step.id}
                onClick={() => selectStep(index)}
                aria-current={active === index ? "step" : undefined}
                aria-label={`Step ${index + 1}: ${step.label}`}
              >
                <span>0{index + 1}</span>
                <i />
              </button>
            ))}
          </nav>
        </div>
      </div>
      <div className="setup-story-end">
        <span className="ops-eyebrow">Need help with setup?</span>
        <Link className="ops-button" href="/contact#contact-form">
          Contact sales
        </Link>
      </div>
    </section>
  );
}

export function OperationShift() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    let cleanup = () => {};
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
      ([{ gsap }, { ScrollTrigger }]) => {
        if (!active) return;
        gsap.registerPlugin(ScrollTrigger);
        const media = gsap.matchMedia();
        media.add("(prefers-reduced-motion: no-preference)", () => {
          const context = gsap.context(() => {
            gsap.fromTo(
              ".shift-record",
              { rotateY: -18, rotateX: 8, y: 28 },
              {
                rotateY: 0,
                rotateX: 0,
                y: 0,
                ease: "none",
                scrollTrigger: {
                  trigger: root.current,
                  start: "top 85%",
                  end: "bottom 55%",
                  scrub: 1,
                },
              },
            );
            gsap.fromTo(
              ".shift-note",
              {
                rotateZ: (index) => [-9, 7, -4][index],
                x: (index) => [-15, 20, -8][index],
                y: 20,
              },
              {
                rotateZ: 0,
                x: 0,
                y: 0,
                stagger: 0.08,
                ease: "none",
                scrollTrigger: {
                  trigger: root.current,
                  start: "top 85%",
                  end: "bottom 50%",
                  scrub: 1,
                },
              },
            );
          }, root);
          return () => context.revert();
        });
        cleanup = () => media.revert();
      },
    );
    return () => {
      active = false;
      cleanup();
    };
  }, []);
  return (
    <div className="shift-comparison" ref={root}>
      <div className="shift-scattered">
        <span className="ops-eyebrow">SEPARATE TOOLS</span>
        <div className="shift-note">
          <span>ROUTE SHEET / FINAL_V3</span>
          <strong>Which version is right?</strong>
          <div className="shift-spreadsheet" aria-hidden="true" />
        </div>
        <div className="shift-note">
          <span>BRANCH GROUP</span>
          <strong>“Can someone check that seat?”</strong>
          <small>Three branches. Another round of calls.</small>
        </div>
        <div className="shift-note">
          <span>DAY-END FOLLOW-UP</span>
          <strong>Where did that collection go?</strong>
        </div>
        <p>Spreadsheet, chat and payment notes.</p>
      </div>
      <div className="shift-unified">
        <span className="ops-eyebrow">Traos</span>
        <div className="shift-record">
          <div className="shift-record-head">
            <span className="ops-status-dot" />
            <b>AGENCY RECORDS</b>
            <span>EXAMPLE</span>
          </div>
          <h3>
            Check the records
            <br />
            <em>in Traos.</em>
          </h3>
          <div className="shift-record-row">
            <span>Routes & trips</span>
            <b>Stops, buses and departure times</b>
          </div>
          <div className="shift-record-row">
            <span>Seats & bookings</span>
            <b>Seat, passenger and payment details</b>
          </div>
          <div className="shift-record-row">
            <span>Branch records</span>
            <b>Payments, refunds and commissions</b>
          </div>
          <div className="shift-record-foot">
            <span>OPERATIONS</span>
            <i />
            <span>BOOKING DESK</span>
            <i />
            <span>FINANCE</span>
          </div>
        </div>
        <p>Routes, bookings and branch records.</p>
      </div>
    </div>
  );
}
