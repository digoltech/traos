import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import "../styles/section-header.css";

export type SectionHeaderProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  id?: string;
  level?: 1 | 2 | 3;
  className?: string;
};

export function SectionHeader({
  title,
  action,
  id,
  level = 2,
  className,
}: SectionHeaderProps) {
  const Heading = level === 1 ? "h1" : level === 3 ? "h3" : "h2";
  return (
    <div className={cn("section-header", className)} data-level={level}>
      <div className="section-header-copy">
        <Heading className="section-header-title" id={id}>
          {title}
        </Heading>
      </div>
      {action ? <div className="section-header-aside">{action}</div> : null}
    </div>
  );
}
