type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export class InMemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private maxItems: number;
  private defaultTtlMs: number;

  constructor(options?: { maxItems?: number; defaultTtlSeconds?: number }) {
    this.maxItems = options?.maxItems ?? 2000;
    this.defaultTtlMs = (options?.defaultTtlSeconds ?? 60) * 1000;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlSeconds?: number): void {
    if (this.store.size >= this.maxItems) {
      const now = Date.now();
      for (const [k, v] of this.store.entries()) {
        if (now > v.expiresAt || this.store.size >= this.maxItems) {
          this.store.delete(k);
        }
      }
    }
    const ttl =
      ttlSeconds !== undefined ? ttlSeconds * 1000 : this.defaultTtlMs;
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttl,
    });
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  invalidatePattern(pattern: RegExp | string): void {
    const regex = typeof pattern === "string" ? new RegExp(pattern) : pattern;
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }

  async wrap<T>(
    key: string,
    fn: () => Promise<T>,
    ttlSeconds?: number,
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) return cached;
    const fresh = await fn();
    this.set(key, fresh, ttlSeconds);
    return fresh;
  }
}

export const appCache = new InMemoryCache({
  maxItems: 2000,
  defaultTtlSeconds: 60,
});
