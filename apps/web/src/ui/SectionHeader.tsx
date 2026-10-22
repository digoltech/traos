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
  eyebrow,
  title,
  description,
  action,
  id,
  level = 2,
  className,
}: SectionHeaderProps) {
  const Heading = level === 1 ? "h1" : level === 3 ? "h3" : "h2";
  return (
    <div className={cn("section-header", className)} data-level={level}>
      <div className="section-header-copy">
        {eyebrow ? (
          <p className="section-header-eyebrow">{eyebrow}</p>
        ) : null}
        <Heading className="section-header-title" id={id}>
          {title}
        </Heading>
      </div>
      {description || action ? (
        <div className="section-header-aside">
          {description ? (
            <p className="section-header-description">{description}</p>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
