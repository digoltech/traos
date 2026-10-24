import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Brand } from "./Brand";
import { FooterSignup } from "../features/marketing/FooterSignup";

const FooterOrbit = dynamic(() => import("./FooterOrbit"), {
  ssr: false,
  loading: () => <div className="footer-orbit-loading" aria-hidden="true" />,
});

function FooterOrbitGate() {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = container.current;
    if (!target || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "180px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="footer-orbit-shell" ref={container} aria-hidden="true">
      {visible ? <FooterOrbit /> : <div className="footer-orbit-loading" />}
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer-new ops-container">
      <div className="footer-new-hero">
        <div className="footer-new-hero-copy">
          <h2>
            Your next journey,
            <br />
            <em>better connected.</em>
          </h2>
          <p>
            Start with one month free. Bring your bookings, team and daily
            operations together.
          </p>
          <Link className="ops-button" href="/auth/register">
            Create your workspace <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <FooterOrbitGate />
      </div>
      <div className="footer-new-grid">
        <div className="footer-new-brand">
          <Brand />
        </div>
        <nav aria-label="Explore the platform">
          <h3>The platform</h3>
          <Link href="/features">Features</Link>
          <Link href="/#how-to-use">How it works</Link>
          <Link href="/pricing">Plans & pricing</Link>
          <Link href="/guides">Operations guides</Link>
        </nav>
        <nav aria-label="Get in touch">
          <h3>Account & support</h3>
          <Link href="/contact">Contact</Link>
          <Link href="/auth/register">Create a workspace</Link>
          <Link href="/auth/login">Sign in</Link>
          <Link href="/privacy/request">Request your data</Link>
        </nav>
        <FooterSignup />
      </div>
      <div className="footer-new-bottom">
        <span>
          © {new Date().getFullYear()} TravelOS by{" "}
          <a href="https://digoltech.com" target="_blank" rel="noreferrer">
            DigolTech
          </a>
        </span>
        <nav aria-label="Legal information">
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms-and-conditions">Terms & Conditions</Link>
        </nav>
        <a href="#public-main">Back to top</a>
      </div>
    </footer>
  );
}
