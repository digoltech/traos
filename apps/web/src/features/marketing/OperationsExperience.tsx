"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { playSwap } from "./motion";

const OperationsScene = dynamic(() => import("./OperationsScene"), {
  ssr: false,
});

function NetworkFallback() {
  return (
    <div className="ops-network-fallback">
      <svg viewBox="0 0 900 420" aria-hidden="true">
        <path
          d="M100 300 270 120 450 220 650 80 800 260M100 300 450 220 650 360 800 260M270 120 650 80"
          fill="none"
          stroke="#c83b35"
          strokeWidth="3"
        />
        {[
          [100, 300],
          [270, 120],
          [450, 220],
          [650, 80],
          [800, 260],
          [650, 360],
        ].map(([horizontal, vertical]) => (
          <g key={horizontal + vertical}>
            <circle
              cx={horizontal}
              cy={vertical}
              r="28"
              fill="#eee7d9"
              stroke="#c83b35"
            />
            <circle cx={horizontal} cy={vertical} r="7" fill="#c83b35" />
          </g>
        ))}
      </svg>
    </div>
  );
}

class SceneBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <NetworkFallback /> : this.props.children;
  }
}

export function OperationsExperience() {
  const container = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(false);
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2");
      setAvailable(Boolean(context) && !preference.matches);
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    };
    update();
    preference.addEventListener("change", update);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "50px" },
    );
    if (container.current) observer.observe(container.current);
    return () => {
      preference.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="ops-network" ref={container}>
      <div className="ops-network-top">
        <span>
          <i className="ops-status-dot" /> Agency network
        </span>
        <span>Route connections</span>
      </div>
      <div className="ops-network-canvas" aria-hidden="true">
        <NetworkFallback />
        {available && (
          <SceneBoundary>
            <OperationsScene running={visible && !paused} />
          </SceneBoundary>
        )}
      </div>
      <div className="ops-network-label ops-label-hq">
        <span>Agency</span>
        <strong>Branches & staff</strong>
        <small>Roles and permissions</small>
      </div>
      <div className="ops-network-label ops-label-routes">
        <span>Route operations</span>
        <strong>Routes & trips</strong>
        <div className="ops-mini-route">
          <b>AMD</b>
          <i />
          <b>SRT</b>
        </div>
      </div>
      <div className="ops-network-label ops-label-bookings">
        <span>The booking desk</span>
        <div className="ops-seat-mini" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        <small>Seats and bookings</small>
      </div>
      <div className="ops-network-bottom">
        <span>Illustrative network</span>
        {available && (
          <button onClick={() => setPaused(!paused)} aria-pressed={paused}>
            {paused ? "Resume motion" : "Pause motion"}
          </button>
        )}
      </div>
    </div>
  );
}

const views = [
  {
    name: "Route operations",
    title: "Manage routes and trip schedules",
    copy: "Set route stops and assign buses to scheduled trips.",
    image: "/landing/routes-demo.jpg",
    width: 1092,
    height: 398,
    labels: ["Route planning", "Fleet allocation", "Trip schedules"],
  },
  {
    name: "Booking desk",
    title: "Find trips and book seats",
    copy: "Enter passenger details, record payment and issue a booking reference.",
    image: "/landing/booking-demo.jpg",
    width: 1092,
    height: 410,
    labels: ["Trip search", "Seat selection", "Booking records"],
  },
  {
    name: "Finance overview",
    title: "Review branch financial records",
    copy: "Check booking values, payments, refunds and commissions.",
    image: "/landing/finance-demo.jpg",
    width: 1065,
    height: 355,
    labels: ["Collection records", "Refund tracking", "Branch reporting"],
  },
];

export function ProductWorkspace() {
  const [selected, setSelected] = useState(0);
  const screenRef = useRef<HTMLDivElement>(null);
  const view = views[selected];
  useEffect(() => {
    playSwap(screenRef.current?.querySelector("img") ?? null);
  }, [selected]);
  return (
    <div className="ops-product" data-reveal>
      <div
        className="ops-product-tabs"
        role="tablist"
        aria-label="Explore platform workflows"
      >
        {views.map((item, index) => (
          <button
            key={item.name}
            id={`workflow-tab-${index}`}
            role="tab"
            aria-selected={selected === index}
            aria-controls="workflow-panel"
            tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => {
              const target =
                event.key === "ArrowRight"
                  ? (index + 1) % views.length
                  : event.key === "ArrowLeft"
                    ? (index + views.length - 1) % views.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? views.length - 1
                        : null;
              if (target !== null) {
                event.preventDefault();
                setSelected(target);
                document.getElementById(`workflow-tab-${target}`)?.focus();
              }
            }}
          >
            <span>0{index + 1}</span>
            {item.name}
          </button>
        ))}
      </div>
      <div
        id="workflow-panel"
        role="tabpanel"
        aria-labelledby={`workflow-tab-${selected}`}
        tabIndex={0}
      >
        <div className="ops-product-caption">
          <div>
            <h3>{view.title}</h3>
            <p>{view.copy}</p>
          </div>
        </div>
        <div className="ops-product-screen">
          <div className="ops-screen-bar">
            <span>
              <i /> Traos by DigolTech
            </span>
            <span>
              AGENCY WORKSPACE <b> / </b> {view.name.toUpperCase()}
            </span>
            <span>PRODUCT PREVIEW</span>
          </div>
          <div className="ops-screen-content">
            <div className="ops-screen-sidebar">
              <strong>WORKSPACE</strong>
              {["Overview", "Routes", "Bookings", "Finance", "Team"].map(
                (label) => (
                  <span
                    key={label}
                    data-selected={
                      label === ["Routes", "Bookings", "Finance"][selected]
                    }
                  >
                    {label}
                  </span>
                ),
              )}
              <small>
                AGENCY
                <br />
                WORKSPACE
              </small>
            </div>
            <div className="ops-screen-image" ref={screenRef}>
              <Image
                key={view.image}
                src={view.image}
                alt={`Actual Traos by DigolTech ${view.name.toLowerCase()} demo screen`}
                width={view.width}
                height={view.height}
                sizes="(max-width: 760px) 95vw, 75vw"
              />
            </div>
          </div>
        </div>
        <div className="ops-product-tags">
          {view.labels.map((label, index) => (
            <span key={label}>
              <small>0{index + 1}</small>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
