/** A consistent create action inside native resource selects. */
export function QuickAddOption({ resource }: { resource: string }) {
  const label = resource === "trip" ? "normal trip" : resource === "tour" ? "tour package" : resource;
  return <option className="quick-add-option" value={`__add_${resource}__`}>＋ Add {label}</option>;
}
