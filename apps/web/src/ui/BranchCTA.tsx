import Link from "next/link";

export function BranchCTA() {
  return (
    <section
      className="ops-cta ops-container branch-cta"
      aria-labelledby="branch-cta-title"
    >
      <div className="branch-cta-copy">
        <span className="ops-eyebrow">GET STARTED</span>
        <h2 id="branch-cta-title">
          Give every branch
          <br />
          <em>one place to run it.</em>
        </h2>
        <p>
          Create an agency account, add your branches and invite your staff.
        </p>
        <div className="ops-cta-actions">
          <Link className="ops-button ops-button-cream" href="/auth/register">
            Create account
          </Link>
          <Link className="ops-button ops-button-ghost" href="/contact">
            Contact sales
          </Link>
        </div>
      </div>
      <div className="branch-cta-sculpture" aria-hidden="true">
        <div className="branch-cta-orbit" />
        <span className="branch-cta-tile tile-routes">ROUTES</span>
        <span className="branch-cta-tile tile-bookings">BOOKINGS</span>
        <div className="branch-cta-core">
          Travel<span>OS</span>
        </div>
        <span className="branch-cta-tile tile-branches">BRANCHES</span>
        <span className="branch-cta-tile tile-finance">FINANCE</span>
      </div>
      <div className="branch-cta-bottom">
        <span>MONTHLY AND YEARLY PLANS</span>
        <Link href="/pricing">View pricing</Link>
      </div>
    </section>
  );
}
