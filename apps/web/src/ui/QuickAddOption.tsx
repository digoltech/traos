/** A consistent create action inside native resource selects. */
export function QuickAddOption({ resource }: { resource: string }) {
  return <option className="quick-add-option" value={`__add_${resource}__`}>＋ Add {resource}</option>;
}
