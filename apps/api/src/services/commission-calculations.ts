export function dateBoundary(date: string, timezone: string, nextDay = false) {
  const parts = date.split("-").map(Number);
  const nominal = Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + Number(nextDay));
  const format = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  let instant = nominal;
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(format.formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]));
    const zoned = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    instant += nominal - zoned;
  }
  return new Date(instant);
}

export function allocate(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum || total <= 0) return weights.map(() => 0);
  const divisor = BigInt(sum);
  const floors = weights.map((w) => Number(BigInt(total) * BigInt(w) / divisor));
  let rest = total - floors.reduce((a, b) => a + b, 0);
  const ranked = weights.map((w, i) => ({ i, remainder: BigInt(total) * BigInt(w) % divisor })).sort((a, b) => a.remainder === b.remainder ? a.i - b.i : a.remainder > b.remainder ? -1 : 1);
  for (const row of ranked) { if (rest-- <= 0) break; floors[row.i]! += 1; }
  return floors;
}

export function commissionTarget(baseCents: number, mode: "PERCENTAGE" | "AMOUNT", value: number) {
  if (mode === "AMOUNT") return Math.round(value * 100);
  const basisPoints = Math.round(value * 100);
  return Number((BigInt(baseCents) * BigInt(basisPoints) + 5000n) / 10000n);
}

export function eligibleBase(totalCents: number, taxCents: number, refundCents: number, cancelled: boolean, feeCents: number) {
  const bookedBase = Math.max(0, totalCents - taxCents - refundCents);
  return cancelled ? Math.min(bookedBase, Math.max(0, feeCents)) : bookedBase;
}

export function payoutPlan(
  rows: { branchId: string; target: number; earned: number; paid: number }[],
  overallBalance: number,
  branchBalances: Map<string, number>,
  payout = 0,
) {
  const branches = new Map<string, { indexes: number[]; target: number; earned: number; paid: number }>();
  rows.forEach((row, index) => {
    const group = branches.get(row.branchId) ?? { indexes: [], target: 0, earned: 0, paid: 0 };
    group.indexes.push(index);
    group.target += row.target;
    group.earned += row.earned;
    group.paid += row.paid;
    branches.set(row.branchId, group);
  });
  const grouped = [...branches].map(([branchId, group]) => ({ branchId, ...group, capacity: Math.max(0, Math.min(group.target - group.paid, (branchBalances.get(branchId) ?? 0) + group.target - group.earned)) }));
  const target = rows.reduce((sum, row) => sum + row.target, 0);
  const earned = rows.reduce((sum, row) => sum + row.earned, 0);
  const paid = rows.reduce((sum, row) => sum + row.paid, 0);
  const available = Math.max(0, Math.min(target - paid, overallBalance + target - earned, grouped.reduce((sum, group) => sum + group.capacity, 0)));
  if (payout < 0 || payout > available) throw new Error("Payout exceeds available commission");
  const perBooking = rows.map(() => 0);
  const perBranch = allocate(payout, grouped.map((group) => group.capacity));
  grouped.forEach((group, branchIndex) => {
    const weights = group.indexes.map((index) => Math.max(0, rows[index]!.target - rows[index]!.paid));
    const allocated = allocate(perBranch[branchIndex]!, weights);
    group.indexes.forEach((index, i) => { perBooking[index] = allocated[i]!; });
  });
  return { available, perBooking };
}
