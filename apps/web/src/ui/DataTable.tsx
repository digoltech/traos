"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMobileViewport } from "./useMobileViewport";
import { useModalFocus } from "./useModalFocus";
import {
  mobileRowCells,
  type MobileCardControls,
} from "./mobile-record-fields";
export type { MobileCardControls } from "./mobile-record-fields";
import { ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import { SkeletonTableRows } from "./Skeleton";
import "../styles/data-table.css";
import { SortHeader } from "./SortableTable";
import { compareSortValues, tableText } from "./table-sort";
import { BulkDeleteButton } from "./BulkDeleteButton";
import { downloadTable, type ExportFormat } from "./table-export";
import type { DeletionResource } from "../features/auth/services/api-client";

export type TableColumn<T> = {
  id: string;
  header: string;
  render?: (row: T) => ReactNode;
  exportValue?: (row: T) => string | number | Date | null | undefined;
  sortValue?: (row: T) => string | number | Date | null | undefined;
  filterValue?: (row: T) => string | number | null | undefined;
  sortable?: boolean;
};
export type TableFilter<T> = {
  id: string;
  label: string;
  allLabel?: string;
  options?: { value: string; label: string }[];
  type?: "text" | "date";
  value?: string;
  onChange?: (value: string) => void;
  matches?: (row: T, value: string) => boolean;
};
type TablePagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};
type DataTableProps<T> = {
  data: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string | number;
  rowClassName?: (row: T) => string | undefined;
  /** For complex existing rows; otherwise provide a render function on each column. */
  renderRow?: (row: T, selectionCell: ReactNode) => ReactNode;
  /** Opt into labeled phone cards using the existing column/cell content. */
  mobileCards?: boolean;
  renderMobileCard?: (row: T, controls: MobileCardControls) => ReactNode;
  title: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchText?: (row: T) => string;
  filters?: TableFilter<T>[];
  toolbarActions?: ReactNode;
  /** Place the full data export control alongside the filter controls. */
  downloadInFilters?: boolean;
  loading?: boolean;
  emptyMessage?: string;
  pagination?: TablePagination;
  /** Use when filtering is performed by an API that returns an unpaginated list. */
  manualFiltering?: boolean;
  initialPageSize?: number;
  hideSearch?: boolean;
  hideSorting?: boolean;
  hideSortControls?: boolean;
  sort?: { id: string; direction: "asc" | "desc" };
  onSortChange?: (sort: { id: string; direction: "asc" | "desc" }) => void;
  deletionResource?: DeletionResource;
  onBulkDeleteComplete?: () => void;
  selectionActions?: (rows: T[], clearSelection: () => void) => ReactNode;
  canSelectRow?: (row: T) => boolean;
  cannotSelectTooltip?: string | ((row: T) => string);
  /** Fetch every permitted row for server-backed tables; called with active filters or no filters. */
  exportRows?: (scope: "all" | "filtered") => Promise<T[]>;
  /** Filters controlled outside this table, such as a date range or ticket search. */
  externalFiltersActive?: boolean;
};

const emptyTableFilters: TableFilter<unknown>[] = [];

function isActionColumn<T>(column: TableColumn<T>) {
  return (
    /^(actions?|open)$/i.test(column.id.trim()) ||
    /^(actions?|open)$/i.test(column.header.trim())
  );
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  rowClassName,
  renderRow,
  mobileCards = false,
  renderMobileCard,
  title,
  searchPlaceholder = "Search records",
  searchValue,
  onSearchChange,
  searchText,
  filters = emptyTableFilters as TableFilter<T>[],
  toolbarActions,
  downloadInFilters = false,
  loading = false,
  emptyMessage = "No records found. Adjust your search or filters.",
  pagination,
  manualFiltering = false,
  initialPageSize = 20,
  hideSearch = false,
  hideSorting = false,
  hideSortControls = false,
  sort,
  onSortChange,
  deletionResource,
  onBulkDeleteComplete,
  selectionActions,
  canSelectRow,
  cannotSelectTooltip,
  exportRows,
  externalFiltersActive = false,
}: DataTableProps<T>) {
  const t = useTranslations();
  const phone = useMobileViewport();
  const showCards = phone && (mobileCards || Boolean(renderMobileCard));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLElement>(null);
  const closeFilters = useCallback(() => setFiltersOpen(false), []);
  useModalFocus(filtersOpen && phone, filtersRef, closeFilters);
  useEffect(() => {
    if (phone) return;
    const timer = window.setTimeout(closeFilters, 0);
    return () => window.clearTimeout(timer);
  }, [phone, closeFilters]);
  const [localSearch, setLocalSearch] = useState("");
  const [localFilters, setLocalFilters] = useState<Record<string, string>>({});
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [selection, setSelection] = useState<{
    scope: string;
    page: number;
    ids: string[];
  }>({ scope: "", page: 1, ids: [] });
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<
    "all" | "filtered" | "page" | "selected"
  >("all");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("csv");
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  useEffect(() => {
    if (!exportOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !exportBusy) setExportOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exportOpen, exportBusy]);
  useEffect(() => {
    const saved = Number(localStorage.getItem("digol-table-size"));
    const timer = window.setTimeout(() => {
      if ([10, 20, 50].includes(saved)) setPageSize(saved);
    }, 0);
    const onChange = (event: Event) =>
      setPageSize((event as CustomEvent<number>).detail);
    window.addEventListener("digol-table-size", onChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("digol-table-size", onChange);
    };
  }, []);
  const [localSortId, setLocalSortId] = useState("");
  const [localSortDirection, setLocalSortDirection] = useState<"asc" | "desc">(
    "asc",
  );
  const sortId = sort?.id ?? localSortId;
  const sortDirection = sort?.direction ?? localSortDirection;
  function setSortId(id: string) {
    setLocalSortId(id);
    onSortChange?.({ id, direction: sortDirection });
  }
  function setSortDirection(direction: "asc" | "desc") {
    setLocalSortDirection(direction);
    onSortChange?.({ id: sortId, direction });
  }
  function toggleSort(id: string) {
    const direction = id === sortId && sortDirection === "asc" ? "desc" : "asc";
    setLocalSortId(id);
    setLocalSortDirection(direction);
    onSortChange?.({ id, direction });
  }
  const search = searchValue ?? localSearch;
  // Keep action/navigation controls at the far edge of every shared table,
  // even when a feature adds its columns in a different order.
  const displayColumns = [
    ...columns.filter((column) => !isActionColumn(column)),
    ...columns.filter(isActionColumn),
  ];
  const columnValue = (row: T, column: TableColumn<T>) => {
    const raw = (row as Record<string, unknown>)[column.id];
    const value =
      column.sortValue?.(row) ??
      column.filterValue?.(row) ??
      (typeof raw === "string" || typeof raw === "number" || raw instanceof Date
        ? raw
        : undefined) ??
      column.render?.(row);
    return typeof value === "string" ||
      typeof value === "number" ||
      value instanceof Date
      ? value
      : tableText(value as ReactNode);
  };
  const sortableColumns = hideSorting
    ? []
    : columns.filter(
        (column) => column.sortable !== false && !isActionColumn(column),
      );
  const autoFilters: TableFilter<T>[] = columns
    .filter((column) => {
      if (
        pagination ||
        manualFiltering ||
        isActionColumn(column) ||
        filters.some((filter) => filter.id === column.id)
      )
        return false;
      const values = new Set(
        data
          .map((row) =>
            String(column.filterValue?.(row) ?? columnValue(row, column)),
          )
          .filter(Boolean),
      );
      return values.size > 1 && values.size <= 10;
    })
    .map(
      (column) =>
        ({
          id: `column-${column.id}`,
          label: column.header,
          options: [
            ...new Set(
              data
                .map((row) =>
                  String(column.filterValue?.(row) ?? columnValue(row, column)),
                )
                .filter(Boolean),
            ),
          ]
            .sort()
            .map((value) => ({ value, label: value })),
          matches: (row: T, value: string) =>
            String(column.filterValue?.(row) ?? columnValue(row, column)) ===
            value,
        }) satisfies TableFilter<T>,
    );
  const allFilters = [...filters, ...autoFilters];
  const activeFilters = allFilters.map((filter) => ({
    ...filter,
    current: filter.value ?? localFilters[filter.id] ?? "",
  }));
  const visibleFilters = activeFilters;
  const isAppliedFilter = (filter: (typeof activeFilters)[number]) =>
    Boolean(filter.current) &&
    (filter.id !== "visibility" || filter.current !== "active");
  const showSortingControls =
    (!hideSortControls || phone) &&
    (sortableColumns.length > 0 || Boolean(sortId));
  const scope = JSON.stringify([
    search,
    activeFilters.map((filter) => [filter.id, filter.current]),
    sortId,
    sortDirection,
    pageSize,
  ]);
  const [position, setPosition] = useState({ scope, page: 1 });
  const filtered = (() => {
    // Server-backed views filter the full dataset through their API.
    if (pagination || manualFiltering) return data;
    const query = search.trim().toLocaleLowerCase();
    return data.filter(
      (row) =>
        (!query ||
          (searchText ? searchText(row) : JSON.stringify(row))
            .toLocaleLowerCase()
            .includes(query)) &&
        allFilters.every((filter) => {
          const value = filter.value ?? localFilters[filter.id] ?? "";
          return !value || !filter.matches || filter.matches(row, value);
        }),
    );
  })();
  const size = pagination?.pageSize ?? pageSize;
  const total = pagination?.total ?? filtered.length;
  const pages = Math.max(1, pagination?.totalPages ?? Math.ceil(total / size));
  const page =
    pagination?.page ??
    Math.min(position.scope === scope ? position.page : 1, pages);
  const sorted =
    sortId && !onSortChange
      ? [...filtered].sort((a, b) => {
          const column = columns.find((item) => item.id === sortId);
          if (!column) return 0;
          const left = columnValue(a, column);
          const right = columnValue(b, column);
          const comparison = compareSortValues(left, right);
          return sortDirection === "asc" ? comparison : -comparison;
        })
      : filtered;
  const visible = pagination
    ? sorted
    : sorted.slice((page - 1) * size, page * size);
  const start = total && visible.length ? (page - 1) * size + 1 : 0;
  const end = start ? Math.min(start + visible.length - 1, total) : 0;
  const hasTableFilters = Boolean(
    search || visibleFilters.some(isAppliedFilter),
  );
  const hasFilters = hasTableFilters || externalFiltersActive;
  const exportFilterSummary = [
    ...(search ? [`${t("Search")}: ${search}`] : []),
    ...visibleFilters
      .filter(isAppliedFilter)
      .map(
        (filter) =>
          `${t(filter.label)}: ${t(filter.options?.find((option) => option.value === filter.current)?.label ?? filter.current)}`,
      ),
    ...(externalFiltersActive ? [t("Page filters are active")] : []),
  ].join(" · ");
  const isRowSelectable = (row: T) => (canSelectRow ? canSelectRow(row) : true);
  const getRowTooltip = (row: T) =>
    !isRowSelectable(row)
      ? typeof cannotSelectTooltip === "function"
        ? cannotSelectTooltip(row)
        : cannotSelectTooltip
      : undefined;

  const selectedIds =
    selection.scope === scope && selection.page === page ? selection.ids : [];
  const selectedRows = data.filter(
    (row) => selectedIds.includes(String(rowKey(row))) && isRowSelectable(row),
  );
  const selectableVisibleRows = visible.filter(isRowSelectable);
  const selectableVisibleIds = selectableVisibleRows.map((row) =>
    String(rowKey(row)),
  );
  const allVisibleSelected =
    selectableVisibleIds.length > 0 &&
    selectableVisibleIds.every((id) => selectedIds.includes(id));
  function toggleSelected(id: string, checked: boolean) {
    if (canSelectRow) {
      const targetRow = data.find((r) => String(rowKey(r)) === id);
      if (targetRow && !canSelectRow(targetRow)) return;
    }
    setSelection((current) => {
      const ids =
        current.scope === scope && current.page === page ? current.ids : [];
      return {
        scope,
        page,
        ids: checked
          ? ids.includes(id)
            ? ids
            : [...ids, id]
          : ids.filter((item) => item !== id),
      };
    });
  }
  function toggleVisible(checked: boolean) {
    setSelection((current) => {
      const ids =
        current.scope === scope && current.page === page ? current.ids : [];
      return {
        scope,
        page,
        ids: checked
          ? [...new Set([...ids, ...selectableVisibleIds])]
          : ids.filter((id) => !selectableVisibleIds.includes(id)),
      };
    });
  }
  function openExport(selected = false) {
    setExportScope(
      selected
        ? "selected"
        : hasFilters
          ? "filtered"
          : pagination && !exportRows
            ? "page"
            : "all",
    );
    setExportError("");
    setExportOpen(true);
  }
  async function submitExport() {
    setExportBusy(true);
    setExportError("");
    try {
      const rows =
        exportScope === "selected"
          ? selectedRows
          : exportScope === "page"
            ? visible
            : (pagination || manualFiltering) && exportRows
              ? await exportRows(exportScope)
              : exportScope === "filtered"
                ? sorted
                : data;
      const exportColumns = displayColumns.filter(
        (column) => !isActionColumn(column),
      );
      await downloadTable(
        t(title),
        exportColumns.map((column) => ({
          header: t(column.header),
          values: rows.map((row) =>
            String(column.exportValue?.(row) ?? columnValue(row, column) ?? ""),
          ),
        })),
        exportFormat,
        exportScope,
      );
      setExportOpen(false);
    } catch (cause) {
      setExportError(
        cause instanceof Error ? cause.message : "Unable to download data.",
      );
    } finally {
      setExportBusy(false);
    }
  }
  function changePage(next: number) {
    if (pagination) pagination.onPageChange(next);
    else setPosition({ scope, page: next });
  }
  function changeSearch(value: string) {
    setPosition({ scope, page: 1 });
    setLocalSearch(value);
    onSearchChange?.(value);
    if (pagination) pagination.onPageChange(1);
  }
  function changeFilter(filter: TableFilter<T>, value: string) {
    setPosition({ scope, page: 1 });
    if (filter.onChange) filter.onChange(value);
    else setLocalFilters((current) => ({ ...current, [filter.id]: value }));
    if (pagination) pagination.onPageChange(1);
  }
  function clear() {
    changeSearch("");
    visibleFilters.forEach((filter) => {
      if (isAppliedFilter(filter))
        changeFilter(filter, filter.id === "visibility" ? "active" : "");
    });
  }
  const filterControls = (
    <div className="data-table-controls">
      {visibleFilters.length > 0 && (
        <div className="data-table-filters">
          <span className="data-table-filter-label">{t("Filters")}</span>
          {visibleFilters.map((filter) => (
            <label key={filter.id}>
              <span>{t(filter.label)}</span>
              {filter.options ? (
                <select
                  value={filter.current}
                  onChange={(event) => changeFilter(filter, event.target.value)}
                >
                  {filter.id !== "visibility" && (
                    <option value="">
                      {t(
                        filter.allLabel ??
                          (filter.label === "Status" ? "All statuses" : "All"),
                      )}
                    </option>
                  )}
                  {filter.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {t(option.label)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={filter.type ?? "text"}
                  value={filter.current}
                  onChange={(event) => changeFilter(filter, event.target.value)}
                  placeholder={t(filter.label)}
                />
              )}
            </label>
          ))}
          {downloadInFilters && (
            <button
              type="button"
              className="data-table-download data-table-filter-download"
              onClick={() => openExport()}
              disabled={loading}
            >
              <Download size={16} /> {t("Download data")}
            </button>
          )}
        </div>
      )}
      {showSortingControls && (
          <div className="data-table-sorting">
            <span className="data-table-filter-label">{t("Sorting")}</span>
            {sortableColumns.length > 0 && (!hideSortControls || phone) && (
              <label>
                <span>
                  {t(
                    pagination && !onSortChange
                      ? "Sort current page"
                      : "Sort by",
                  )}
                </span>
                <select
                  value={sortId}
                  onChange={(event) => setSortId(event.target.value)}
                >
                  <option value="">{t("Default order")}</option>
                  {sortableColumns.map((column) => (
                    <option key={column.id} value={column.id}>
                      {t(column.header)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {sortId && (!hideSortControls || phone) && (
              <label>
                <span>{t("Order")}</span>
                <select
                  value={sortDirection}
                  onChange={(event) =>
                    setSortDirection(event.target.value as "asc" | "desc")
                  }
                >
                  <option value="asc">{t("Ascending")}</option>
                  <option value="desc">{t("Descending")}</option>
                </select>
              </label>
            )}
          </div>
        )}
    </div>
  );
  const firstPage = Math.max(1, Math.min(page - 2, pages - 4));
  const selectionBar = (
    <div
      className="data-table-selection-bar"
      role="region"
      aria-label={t("Selected row actions")}
    >
      <div className="data-table-selection-actions">
        <button
          type="button"
          className="data-table-selection-action"
          onClick={() => openExport(true)}
          disabled={selectedRows.length === 0}
        >
          <Download size={16} /> {t("Download selected")}
        </button>
        {deletionResource && (
          <BulkDeleteButton
            resource={deletionResource}
            ids={selectedRows.map((row) => String(rowKey(row)))}
            disabled={selectedRows.length === 0}
            onComplete={() => {
              setSelection({ scope, page, ids: [] });
              if (onBulkDeleteComplete) onBulkDeleteComplete();
              else window.location.reload();
            }}
          />
        )}
        {selectedRows.length > 0 &&
          selectionActions?.(selectedRows, () =>
            setSelection({ scope, page, ids: [] }),
          )}
        <button
          type="button"
          className="data-table-selection-clear"
          disabled={selectedRows.length === 0}
          onClick={() => setSelection({ scope, page, ids: [] })}
        >
          {t("Clear selection")}
        </button>
      </div>
      <strong>
        {selectedIds.length} {t("selected")}
      </strong>
    </div>
  );
  return (
    <div className="data-table" aria-busy={loading}>
      <div className="data-table-top">
        <div className="data-table-toolbar">
          {!hideSearch ? (
            <label className="data-table-search">
              <Search size={19} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => changeSearch(event.target.value)}
                placeholder={t(searchPlaceholder)}
                aria-label={`${t("Search")} ${t(title)}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => changeSearch("")}
                  aria-label={t("Clear search")}
                >
                  <X size={16} />
                </button>
              )}
            </label>
          ) : (
            !phone && (visibleFilters.length > 0 || showSortingControls) ? filterControls : null
          )}
          <div className="data-table-toolbar-end">
            {toolbarActions && (
              <div className="data-table-toolbar-actions">{toolbarActions}</div>
            )}
            {!downloadInFilters && <button
              type="button"
              className="data-table-download"
              onClick={() => openExport()}
              disabled={loading}
            >
              <Download size={16} /> {t("Download data")}
            </button>}
          </div>
        </div>
        {(visibleFilters.length > 0 || showSortingControls) &&
          (phone ? (
            <>
              <button
                type="button"
                className="mobile-filter-trigger"
                aria-haspopup="dialog"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(true)}
              >
                {t("Filters")} (
                {visibleFilters.filter(isAppliedFilter).length +
                  Number(Boolean(sortId))}
                )
              </button>
              {filtersOpen && (
                <div
                  className="mobile-filter-backdrop"
                  onClick={(event) => {
                    if (event.target === event.currentTarget) closeFilters();
                  }}
                >
                  <section
                    className="mobile-filter-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-label={t("Filters")}
                    ref={filtersRef}
                    tabIndex={-1}
                  >
                    <header>
                      <h2>{t("Filters")}</h2>
                      <button
                        type="button"
                        aria-label={t("Close")}
                        onClick={closeFilters}
                      >
                        <X size={20} />
                      </button>
                    </header>
                    {filterControls}
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={closeFilters}
                    >
                      {t("Done")}
                    </button>
                  </section>
                </div>
              )}
            </>
          ) : !hideSearch ? (
            filterControls
          ) : null)}
        {hasTableFilters && (
          <div className="data-table-applied" aria-label={t("Applied filters")}>
            {search && (
              <button
                type="button"
                className="data-table-capsule"
                onClick={() => changeSearch("")}
                aria-label={t("Clear search")}
              >
                <span>
                  {t("Search")}: {search}
                </span>
                <X size={13} />
              </button>
            )}
            {visibleFilters
              .filter(isAppliedFilter)
              .map((filter) => (
                <button
                  type="button"
                  key={filter.id}
                  className="data-table-capsule"
                  onClick={() => changeFilter(filter, filter.id === "visibility" ? "active" : "")}
                  aria-label={`${t("Clear")} ${t(filter.label)}`}
                >
                  <span>
                    {t(filter.label)}:{" "}
                    {t(
                      filter.options?.find(
                        (option) => option.value === filter.current,
                      )?.label ?? filter.current,
                    )}
                  </span>
                  <X size={13} />
                </button>
              ))}
            <button type="button" className="data-table-clear" onClick={clear}>
              {t("Clear all")}
            </button>
          </div>
        )}
      </div>
      {showCards ? (
        <div className="mobile-record-list" role="region" aria-label={t(title)}>
          {selectionBar}
          {loading ? (
            <div className="data-table-state" role="status">
              {t("Loading…")}
            </div>
          ) : visible.length ? (
            <>
              <label className="mobile-select-all">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={selectableVisibleIds.length === 0}
                  onChange={(event) => toggleVisible(event.target.checked)}
                />
                {t("Select all rows on this page")}
              </label>
              {visible.map((row) => {
                const isSelectable = isRowSelectable(row);
                const tooltip = getRowTooltip(row);
                const selected = selectedIds.includes(String(rowKey(row)));
                const controls = {
                  selected,
                  onSelectionChange: (value: boolean) =>
                    isSelectable && toggleSelected(String(rowKey(row)), value),
                };
                if (renderMobileCard)
                  return (
                    <div key={rowKey(row)} className={rowClassName?.(row)}>
                      {renderMobileCard(row, controls)}
                    </div>
                  );
                const cells = renderRow
                  ? mobileRowCells(renderRow(row, null))
                  : displayColumns.map((column) => column.render?.(row));
                const cardColumns = renderRow ? columns : displayColumns;
                return (
                  <article
                    key={rowKey(row)}
                    className={`mobile-record-card ${rowClassName?.(row) ?? ""}`}
                  >
                    <header>
                      <label className="mobile-record-select" title={tooltip}>
                        <input
                          type="checkbox"
                          aria-label={`${t("Select row")} ${rowKey(row)}`}
                          checked={selected}
                          disabled={!isSelectable}
                          title={tooltip}
                          onChange={(event) =>
                            controls.onSelectionChange(event.target.checked)
                          }
                        />
                      </label>
                      <div>
                        <span>{t(cardColumns[0]?.header ?? title)}</span>
                        <div className="mobile-record-title">{cells[0]}</div>
                      </div>
                    </header>
                    <dl>
                      {cardColumns
                        .slice(1)
                        .filter((column) => !isActionColumn(column))
                        .map((column) => {
                          const index = cardColumns.indexOf(column);
                          return (
                            <div key={column.id}>
                              <dt>{t(column.header)}</dt>
                              <dd>{cells[index] ?? "—"}</dd>
                            </div>
                          );
                        })}
                    </dl>
                    {cardColumns.some(isActionColumn) && (
                      <footer>
                        {cardColumns.filter(isActionColumn).map((column) => (
                          <div key={column.id}>
                            {cells[cardColumns.indexOf(column)]}
                          </div>
                        ))}
                      </footer>
                    )}
                  </article>
                );
              })}
            </>
          ) : (
            <div className="data-table-state" role="status">
              {t(emptyMessage)}
              {hasTableFilters && (
                <button
                  type="button"
                  className="data-table-clear"
                  onClick={clear}
                >
                  {t("Clear all")}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          className="data-table-scroll"
          role="region"
          aria-label={t(title)}
          tabIndex={0}
        >
          <table>
            <caption className="visually-hidden">{t(title)}</caption>
            <thead>
              <tr className="data-table-bulk-row">
                <th colSpan={displayColumns.length + 1}>{selectionBar}</th>
              </tr>
              <tr>
                <th scope="col" className="data-table-select-cell">
                  <input
                    type="checkbox"
                    aria-label="Select all rows on this page"
                    checked={allVisibleSelected}
                    disabled={selectableVisibleIds.length === 0}
                    onChange={(event) => toggleVisible(event.target.checked)}
                  />
                </th>
                {displayColumns.map((column) => (
                  <th
                    scope="col"
                    key={column.id}
                    aria-sort={
                      sortableColumns.some((item) => item.id === column.id)
                        ? sortId === column.id
                          ? sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                        : undefined
                    }
                  >
                    {sortableColumns.some((item) => item.id === column.id) ? (
                      <SortHeader
                        direction={
                          sortId === column.id ? sortDirection : undefined
                        }
                        onClick={() => toggleSort(column.id)}
                      >
                        {t(column.header)}
                      </SortHeader>
                    ) : (
                      t(column.header)
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTableRows columns={displayColumns.length + 1} />
              ) : visible.length ? (
                visible.map((row) => {
                  const isSelectable = isRowSelectable(row);
                  const tooltip = getRowTooltip(row);
                  return renderRow ? (
                    renderRow(
                      row,
                      <td className="data-table-select-cell" title={tooltip}>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${rowKey(row)}`}
                          checked={selectedIds.includes(String(rowKey(row)))}
                          disabled={!isSelectable}
                          title={tooltip}
                          onChange={(event) =>
                            toggleSelected(
                              String(rowKey(row)),
                              event.target.checked,
                            )
                          }
                        />
                      </td>,
                    )
                  ) : (
                    <tr key={rowKey(row)} className={rowClassName?.(row)}>
                      <td className="data-table-select-cell" title={tooltip}>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${rowKey(row)}`}
                          checked={selectedIds.includes(String(rowKey(row)))}
                          disabled={!isSelectable}
                          title={tooltip}
                          onChange={(event) =>
                            toggleSelected(
                              String(rowKey(row)),
                              event.target.checked,
                            )
                          }
                        />
                      </td>
                      {displayColumns.map((column) => (
                        <td
                          key={column.id}
                          className={
                            isActionColumn(column)
                              ? "data-table-actions-cell"
                              : undefined
                          }
                        >
                          {column.render?.(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={displayColumns.length + 1}>
                    <div className="data-table-state" role="status">
                      {t(emptyMessage)}
                      {hasTableFilters && (
                        <button
                          type="button"
                          className="data-table-clear"
                          onClick={clear}
                        >
                          {t("Clear all")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <div className="data-table-footer">
        <span className="data-table-total" aria-live="polite">
          {t("Showing")}{" "}
          <strong>
            {start}&ndash;{end}
          </strong>{" "}
          {t("of")} <strong>{total.toLocaleString()}</strong> {t("records")}
        </span>
        <div className="data-table-pagination">
          {!pagination && (
            <label>
              {t("Rows per page")}
              <select
                value={pageSize}
                onChange={(event) => {
                  setPosition({ scope, page: 1 });
                  setPageSize(Number(event.target.value));
                }}
              >
                {Array.from(new Set([initialPageSize, 10, 20, 50]))
                  .sort((a, b) => a - b)
                  .map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <nav aria-label={`${t(title)} ${t("pagination")}`}>
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => changePage(page - 1)}
              aria-label={t("Previous page")}
            >
              <ChevronLeft size={17} />
            </button>
            {Array.from(
              { length: Math.min(phone ? 3 : 5, pages) },
              (_, index) =>
                phone
                  ? Math.max(1, Math.min(page - 1, pages - 2)) + index
                  : firstPage + index,
            ).map((number) => (
              <button
                type="button"
                key={number}
                aria-current={page === number ? "page" : undefined}
                disabled={loading}
                onClick={() => changePage(number)}
                aria-label={`${t("Page")} ${number}`}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              disabled={loading || page >= pages}
              onClick={() => changePage(page + 1)}
              aria-label={t("Next page")}
            >
              <ChevronRight size={17} />
            </button>
          </nav>
          <span className="data-table-page-count">
            {page} / {pages}
          </span>
        </div>
      </div>
      {exportOpen && (
        <div
          className="data-table-export-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !exportBusy)
              setExportOpen(false);
          }}
        >
          <section
            className="data-table-export-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`${t("Download data")} — ${t(title)}`}
          >
            <div className="data-table-export-heading">
              <div>
                <h2>{t("Download data")}</h2>
                <p>
                  {t(title)} · {total.toLocaleString()} {t("records")}
                </p>
              </div>
              <button
                type="button"
                aria-label={t("Close")}
                disabled={exportBusy}
                onClick={() => setExportOpen(false)}
              >
                <X size={19} />
              </button>
            </div>
            <fieldset className="data-table-export-options">
              <legend>{t("File format")}</legend>
              {(["csv", "xlsx", "pdf"] as const).map((format) => (
                <label
                  key={format}
                  className={exportFormat === format ? "active" : ""}
                >
                  <input
                    type="radio"
                    name="table-export-format"
                    value={format}
                    checked={exportFormat === format}
                    onChange={() => setExportFormat(format)}
                  />
                  {format === "xlsx"
                    ? "Excel (.xlsx)"
                    : format.toUpperCase() + ` (.${format})`}
                </label>
              ))}
            </fieldset>
            <fieldset className="data-table-export-options scope-options">
              <legend>{t("Rows to download")}</legend>
              {hasFilters && (
                <label className={exportScope === "filtered" ? "active" : ""}>
                  <input
                    type="radio"
                    name="table-export-scope"
                    checked={exportScope === "filtered"}
                    onChange={() => setExportScope("filtered")}
                    disabled={Boolean(pagination && !exportRows)}
                  />
                  {t("Filtered results")}{" "}
                  <small>
                    {pagination?.total ?? filtered.length} {t("records")}
                  </small>
                </label>
              )}
              <label className={exportScope === "all" ? "active" : ""}>
                <input
                  type="radio"
                  name="table-export-scope"
                  checked={exportScope === "all"}
                  onChange={() => setExportScope("all")}
                  disabled={Boolean(
                    (pagination || manualFiltering) && !exportRows,
                  )}
                />
                {t("All data")}
              </label>
              <label className={exportScope === "page" ? "active" : ""}>
                <input
                  type="radio"
                  name="table-export-scope"
                  checked={exportScope === "page"}
                  onChange={() => setExportScope("page")}
                />
                {t("Current page")}{" "}
                <small>
                  {visible.length} {t("records")}
                </small>
              </label>
              {selectedRows.length > 0 && (
                <label className={exportScope === "selected" ? "active" : ""}>
                  <input
                    type="radio"
                    name="table-export-scope"
                    checked={exportScope === "selected"}
                    onChange={() => setExportScope("selected")}
                  />
                  {t("Selected rows")}{" "}
                  <small>
                    {selectedRows.length} {t("records")}
                  </small>
                </label>
              )}
            </fieldset>
            {hasFilters && (
              <p className="data-table-export-hint">{exportFilterSummary}</p>
            )}
            {exportError && (
              <p className="data-table-export-error" role="alert">
                {exportError}
              </p>
            )}
            <div className="data-table-export-actions">
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => setExportOpen(false)}
              >
                {t("Cancel")}
              </button>
              <button
                type="button"
                disabled={
                  exportBusy ||
                  !displayColumns.some((column) => !isActionColumn(column))
                }
                onClick={() => void submitExport()}
              >
                <Download size={16} />{" "}
                {exportBusy ? t("Preparing download…") : t("Download")}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
