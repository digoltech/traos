"use client";

import { cn } from "../lib/utils";
import {
  createContext,
  useContext,
  useEffect,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useTranslations } from "../i18n/LocaleProvider";
import "../styles/section-header.css";

export type WorkspaceHeading = {
  title: string;
  action?: ReactNode;
};
export const WorkspaceHeadingContext = createContext<Dispatch<
  SetStateAction<WorkspaceHeading | null>
> | null>(null);

function sameAction(left: ReactNode, right: ReactNode) {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export function PageHeader({
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const t = useTranslations();
  const localizedTitle = t(title);
  const setWorkspaceHeading = useContext(WorkspaceHeadingContext);
  useEffect(() => {
    if (!setWorkspaceHeading) return;
    setWorkspaceHeading((current: WorkspaceHeading | null) => {
      const next = { title: localizedTitle, action };
      return current?.title === localizedTitle &&
        sameAction(current.action, action)
        ? current
        : next;
    });
    return () => setWorkspaceHeading(null);
  }, [setWorkspaceHeading, localizedTitle, action]);
  if (setWorkspaceHeading) return null;
  return (
    <div className={cn("page-header")}>
      <h1>{localizedTitle}</h1>
      {action}
    </div>
  );
}
