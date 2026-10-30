import { AsyncLocalStorage } from "node:async_hooks";

export type RequestPerformance = { queries: number; dbMs: number };
export const requestPerformance = new AsyncLocalStorage<RequestPerformance>();

export function recordDatabaseQuery(durationMs: number) {
  const current = requestPerformance.getStore();
  if (!current) return;
  current.queries += 1;
  current.dbMs += durationMs;
}
