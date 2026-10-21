import { cn } from "../lib/utils";

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={cn("skeleton", className)} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton-list" role="status">
      <span className="visually-hidden">Loading content</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton-list-row" key={index}>
          <Skeleton className="skeleton-avatar" />
          <div>
            <Skeleton className="skeleton-line" />
            <Skeleton className="skeleton-line skeleton-line-short" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div
      className="skeleton-cards"
      role="status"
      aria-busy="true"
    >
      <span className="visually-hidden">Loading cards</span>
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-panel" key={index}>
          <Skeleton className="skeleton-avatar" />
          <Skeleton className="skeleton-line" />
          <Skeleton className="skeleton-line skeleton-line-short" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTableRows({
  columns = 4,
  rows = 5,
}: {
  columns?: number;
  rows?: number;
}) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row}>
      {Array.from({ length: columns }, (_, column) => (
        <td key={column}>
          {row === 0 && column === 0 && (
            <span className="visually-hidden" role="status">
              Loading records
            </span>
          )}
          <Skeleton
            className={
              column % 2
                ? "skeleton-line skeleton-line-short"
                : "skeleton-line"
            }
          />
        </td>
      ))}
    </tr>
  ));
}

export function RecordSkeleton() {
  return (
    <div
      className="record-skeleton"
      role="status"
      aria-busy="true"
    >
      <span className="visually-hidden">Loading record</span>
      {[0, 1].map((section) => (
        <div className="skeleton-panel" key={section}>
          <Skeleton className="skeleton-title" />
          <div className="skeleton-fields">
            {Array.from({ length: 4 }, (_, field) => (
              <div key={field}>
                <Skeleton className="skeleton-line skeleton-line-short" />
                <Skeleton className="skeleton-line" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton({ overview = false }: { overview?: boolean }) {
  return (
    <section
      className="dashboard-skeleton"
      role="status"
      aria-busy="true"
    >
      <span className="visually-hidden">Loading dashboard</span>
      {overview ? (
        <>
          <div className="skeleton-heading">
            <Skeleton className="skeleton-line skeleton-line-short" />
            <Skeleton className="skeleton-title" />
          </div>
          <SkeletonCards count={6} />
          <div className="skeleton-heading">
            <Skeleton className="skeleton-line skeleton-line-short" />
            <Skeleton className="skeleton-title" />
          </div>
          <div className="skeleton-metrics">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="skeleton-panel" key={index}>
                <Skeleton className="skeleton-line skeleton-line-short" />
                <Skeleton className="skeleton-value" />
                <Skeleton className="skeleton-line" />
              </div>
            ))}
          </div>
          <div className="skeleton-panel">
            <Skeleton className="skeleton-title" />
            <SkeletonCards count={3} />
          </div>
        </>
      ) : (
        <>
          <Skeleton className="skeleton-title" />
          <Skeleton className="skeleton-line" />
          <div className="skeleton-panel">
            <Skeleton className="skeleton-line skeleton-line-short" />
            <SkeletonList rows={5} />
          </div>
        </>
      )}
    </section>
  );
}
