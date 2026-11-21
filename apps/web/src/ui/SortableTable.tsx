"use client";
import {
  cloneElement,
  isValidElement,
  useState,
  type ComponentProps,
  type ReactNode,
  type ReactElement,
} from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  compareSortValues,
  tableChildren,
  tableText,
  type SortValue,
} from "./table-sort";
import "../styles/table-sort.css";
import { useMobileViewport } from "./useMobileViewport";
import { useTranslations } from "../i18n/LocaleProvider";
import { mobileRowCells } from "./mobile-record-fields";

export function SortHeader({
  children,
  direction,
  onClick,
}: {
  children: ReactNode;
  direction?: "asc" | "desc";
  onClick: () => void;
}) {
  const Icon =
    direction === "asc"
      ? ArrowUp
      : direction === "desc"
        ? ArrowDown
        : ArrowUpDown;
  return (
    <button
      type="button"
      className="table-sort-button"
      onClick={onClick}
      title={`Sort ${tableText(children)} ${direction === "asc" ? "descending" : "ascending"}`}
    >
      <span>{children}</span>
      <Icon size={14} aria-hidden="true" />
    </button>
  );
}
type Node = ReactElement<{
  children?: ReactNode;
  colSpan?: number;
  "data-sort-value"?: SortValue;
  "data-sortable"?: boolean;
  scope?: string;
  "aria-sort"?: "ascending" | "descending" | "none";
}>;
function elements(children: ReactNode): Node[] {
  return tableChildren(children).filter((child): child is Node =>
    isValidElement(child),
  );
}
function cellValue(cell?: Node): SortValue {
  if (!cell) return "";
  if (cell.props["data-sort-value"] != null)
    return cell.props["data-sort-value"];
  const text = tableText(cell.props.children);
  const normalized = text.replace(/[₹$€£,%\s]/g, "");
  return normalized && /^-?\d+(\.\d+)?$/.test(normalized)
    ? Number(normalized)
    : text;
}
export function SortableTable({
  children,
  mobileCards = false,
  ...props
}: ComponentProps<"table"> & { mobileCards?: boolean }) {
  const phone = useMobileViewport();
  const t = useTranslations();
  const [sort, setSort] = useState<{
    column: number;
    direction: "asc" | "desc";
  } | null>(null);
  const sections = elements(children).map((section, sectionIndex) => {
    if (section.type === "thead")
      return cloneElement(
        section,
        { key: section.key ?? sectionIndex },
        elements(section.props.children).map((row, rowIndex) =>
          cloneElement(
            row,
            { key: row.key ?? rowIndex },
            elements(row.props.children).map((cell, column) => {
              const disabled =
                cell.props["data-sortable"] === false ||
                /^(actions|open)$/i.test(tableText(cell.props.children));
              const direction =
                sort?.column === column ? sort.direction : undefined;
              return cloneElement(
                cell,
                {
                  key: cell.key ?? column,
                  scope: "col",
                  "aria-sort": disabled
                    ? undefined
                    : direction === "asc"
                      ? "ascending"
                      : direction === "desc"
                        ? "descending"
                        : "none",
                },
                disabled ? (
                  cell.props.children
                ) : (
                  <SortHeader
                    direction={direction}
                    onClick={() =>
                      setSort({
                        column,
                        direction: direction === "asc" ? "desc" : "asc",
                      })
                    }
                  >
                    {cell.props.children}
                  </SortHeader>
                ),
              );
            }),
          ),
        ),
      );
    if (section.type !== "tbody" || !sort) return section;
    const rows = elements(section.props.children);
    // Keep empty/loading rows in place; only sort actual records.
    if (
      rows.some((row) =>
        elements(row.props.children).some(
          (cell) => (cell.props.colSpan ?? 1) > 1,
        ),
      )
    )
      return section;
    const ordered = rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const comparison = compareSortValues(
          cellValue(elements(a.row.props.children)[sort.column]),
          cellValue(elements(b.row.props.children)[sort.column]),
        );
        return (
          (sort.direction === "asc" ? comparison : -comparison) ||
          a.index - b.index
        );
      });
    return cloneElement(
      section,
      { key: section.key ?? sectionIndex },
      ordered.map(({ row }) => row),
    );
  });
  if (phone && mobileCards) {
    const heading = elements(children).find(
      (section) => section.type === "thead",
    );
    const headers = elements(
      elements(heading?.props.children)[0]?.props.children,
    ).map((cell) => tableText(cell.props.children));
    const body = sections.find(
      (section) => isValidElement(section) && section.type === "tbody",
    ) as Node | undefined;
    return (
      <div className="mobile-record-list">
        <label className="mobile-record-sort">
          {t("Sort by")}
          <select
            value={sort?.column ?? ""}
            onChange={(event) =>
              setSort(
                event.target.value === ""
                  ? null
                  : {
                      column: Number(event.target.value),
                      direction: sort?.direction ?? "asc",
                    },
              )
            }
          >
            <option value="">{t("Default order")}</option>
            {headers.map((header, index) => (
              <option key={index} value={index}>
                {header}
              </option>
            ))}
          </select>
        </label>
        {sort && (
          <label className="mobile-record-sort">
            {t("Order by")}
            <select
              value={sort.direction}
              onChange={(event) =>
                setSort({
                  ...sort,
                  direction: event.target.value as "asc" | "desc",
                })
              }
            >
              <option value="asc">{t("Ascending")}</option>
              <option value="desc">{t("Descending")}</option>
            </select>
          </label>
        )}
        {elements(body?.props.children).map((row, index) => (
          <article className="mobile-record-card" key={row.key ?? index}>
            <dl>
              {mobileRowCells(row).map((cell, column) => (
                <div key={column}>
                  <dt>{headers[column]}</dt>
                  <dd>{cell}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    );
  }
  return <table {...props}>{sections}</table>;
}
