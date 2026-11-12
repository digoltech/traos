import Link from "next/link";
import { Brand } from "./Brand";
import { FooterSignup } from "../features/marketing/FooterSignup";

export function SiteFooter() {
  return (
    <footer className="site-footer-new ops-container">
      <div className="footer-new-grid">
        <div className="footer-new-brand">
          <Brand />
        </div>
        <nav aria-label="Explore the platform">
          <h3>The platform</h3>
          <Link href="/features">Features</Link>
          <Link href="/faq">FAQs</Link>
          <Link href="/#how-it-works">How it works</Link>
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
          © {new Date().getFullYear()} Traos by{" "}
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
