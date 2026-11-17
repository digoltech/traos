"use client";

import { ChevronDown } from "lucide-react";
import { RequiredMark } from "./RequiredMark";
import "../styles/branch-multi-select.css";

type BranchOption = { id: string; name: string };

export function BranchMultiSelect({
  branches,
  selectedIds,
  onChange,
  currentBranchId,
  label = "Branches",
  required = false,
  describedBy,
  disabled = false,
}: {
  branches: BranchOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  currentBranchId?: string;
  label?: string;
  required?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const allSelected = branches.length > 0 && branches.every((branch) => selectedIds.includes(branch.id));
  const selectedSummary = selectedIds.length
    ? `${selectedIds.length} selected`
    : "Choose branches";

  function toggleBranch(id: string, checked: boolean) {
    onChange(checked
      ? [...new Set([...selectedIds, id])]
      : selectedIds.filter((selectedId) => selectedId !== id));
  }

  return (
    <div className="trip-branches-field" role="group" aria-label={label} aria-describedby={describedBy}>
      <span className="field-caption">
        {label}<RequiredMark required={required} />
      </span>
      <details className="trip-branches-dropdown" onClick={disabled ? (event) => event.preventDefault() : undefined}>
        <summary aria-label={`${label}: ${selectedSummary}`}>
          <span>{selectedSummary}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="trip-branch-options">
          <label className="trip-branch-select-all">
            <input
              type="checkbox"
              disabled={disabled}
              checked={allSelected}
              onChange={(event) => onChange(event.target.checked ? branches.map((branch) => branch.id) : [])}
            />
            <span>Select all branches</span>
          </label>
          {branches.map((branch) => (
            <label key={branch.id}>
              <input
                type="checkbox"
                disabled={disabled}
                name="branchIds"
                value={branch.id}
                checked={selectedIds.includes(branch.id)}
                onChange={(event) => toggleBranch(branch.id, event.target.checked)}
              />
              <span>{branch.name}{branch.id === currentBranchId ? " · Current branch" : ""}</span>
            </label>
          ))}
        </div>
      </details>
      <small>{selectedIds.length ? `${selectedIds.length} ${selectedIds.length === 1 ? "branch" : "branches"} selected.` : "Choose one or more branches."}</small>
    </div>
  );
}
