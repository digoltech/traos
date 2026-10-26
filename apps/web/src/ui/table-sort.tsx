import { Children, Fragment, isValidElement, type ReactNode } from "react";

export type SortValue = string | number | Date | null | undefined;
export function compareSortValues(left: SortValue, right: SortValue) {
  if (left == null || left === "") return right == null || right === "" ? 0 : 1;
  if (right == null || right === "") return -1;
  if (left instanceof Date || right instanceof Date)
    return new Date(left).getTime() - new Date(right).getTime();
  if (typeof left === "number" && typeof right === "number")
    return left - right;
  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}
export function tableText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number")
        return String(child);
      if (
        !isValidElement<{
          children?: ReactNode;
          value?: unknown;
          text?: string;
          dateTime?: string;
        }>(child)
      )
        return "";
      return (
        child.props.dateTime ??
        (typeof child.props.value === "string" ||
        typeof child.props.value === "number"
          ? String(child.props.value)
          : (child.props.text ?? tableText(child.props.children)))
      );
    })
    .join(" ")
    .trim();
}
export function tableChildren(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? tableChildren(child.props.children)
      : [child],
  );
}
