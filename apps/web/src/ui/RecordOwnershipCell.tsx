export function RecordOwnershipCell({ branchNames, addedBy, agencyWide = false, actorLabel = "Added by" }: { branchNames?: string[]; addedBy?: string | null; agencyWide?: boolean; actorLabel?: string }) {
  const branches = branchNames?.length ? branchNames : [agencyWide ? "Agency-wide" : "Branch unknown"];
  return <div className="record-ownership-cell">
    <span className="record-ownership-branches" title={branches.join(", ")}>{branches.join(" · ")}</span>
    <small>{actorLabel} {addedBy || "Unknown"}</small>
  </div>;
}
