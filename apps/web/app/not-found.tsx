import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Brand } from "../src/ui/Brand";
import { Translate } from "../src/i18n/Translate";
import { NotFoundRedirect } from "../src/ui/NotFoundRedirect";
import "../src/styles/not-found.css";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="route-404">
      <div className="route-404-shell">
        <header className="route-404-header">
          <Brand />
          <Link href="/contact">
            <Translate text="Contact support" />{" "}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <div className="route-404-content">
          <div className="route-404-copy">
            <span className="route-404-kicker">
              <Translate text="Route not found" />
            </span>
            <h1>404</h1>
            <h2>
              <Translate text="This stop isn't on the map." />
            </h2>
            <p>
              <Translate text="The page may have moved, or the address may be incorrect. Let's get you back to the Traos home page." />
            </p>
            <div className="route-404-actions">
              <Link className="route-404-home" href="/">
                <ArrowLeft size={18} aria-hidden="true" />{" "}
                <Translate text="Back to home" />
              </Link>
              <NotFoundRedirect />
            </div>
          </div>
          <div className="route-404-map" aria-hidden="true">
            <span className="route-404-map-label"><Translate text="Route not found" /></span>
            <svg viewBox="0 0 440 420" fill="none" role="presentation">
              <path
                d="M58 350V256C58 229 80 207 107 207H235C262 207 284 185 284 158V79"
                stroke="#d9c9bf"
                strokeWidth="2"
                strokeDasharray="6 8"
              />
              <path
                d="M58 350V256C58 229 80 207 107 207H235C262 207 284 185 284 158"
                stroke="#b73b3d"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle
                cx="58"
                cy="350"
                r="11"
                fill="#fffaf5"
                stroke="#b73b3d"
                strokeWidth="3"
              />
              <circle cx="152" cy="207" r="7" fill="#b73b3d" />
              <circle
                cx="284"
                cy="158"
                r="14"
                fill="#fffaf5"
                stroke="#b73b3d"
                strokeWidth="3"
              />
              <path
                d="M279 154C279 151 281 149 284 149C287 149 289 151 289 154C289 157 284 158 284 162"
                stroke="#b73b3d"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="284" cy="166" r="1.2" fill="#b73b3d" />
              <path d="M312 158H371" stroke="#d9c9bf" strokeWidth="1" />
              <path d="M30 350H5" stroke="#d9c9bf" strokeWidth="1" />
            </svg>
            <span className="route-404-map-foot">
              <Translate text="Find your way back" />
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
