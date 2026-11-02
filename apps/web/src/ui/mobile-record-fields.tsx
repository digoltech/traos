import { Children, Fragment, isValidElement, type ReactNode } from "react";

/** Read the cells of a legacy custom row without mounting a hidden table. */
export function mobileRowCells(row: ReactNode): ReactNode[] {
  if (!isValidElement<{ children?: ReactNode }>(row)) return [];
  function flatten(children: ReactNode): ReactNode[] {
    return Children.toArray(children).flatMap((child) => {
      if (!isValidElement<{ children?: ReactNode }>(child)) return [];
      if (child.type === Fragment) return flatten(child.props.children);
      return child.type === "td" ? [child.props.children] : [];
    });
  }
  return flatten(row.props.children);
}

export type MobileCardControls = {
  selected: boolean;
  onSelectionChange: (selected: boolean) => void;
};
