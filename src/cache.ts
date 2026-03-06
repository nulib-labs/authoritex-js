export interface AuthoritexCacheSetOptions {
  ttlMs?: number;
}

export interface AuthoritexCacheStore {
  get<T>(key: string): T | undefined | Promise<T | undefined>;
  set<T>(key: string, value: T, options?: AuthoritexCacheSetOptions): void | Promise<void>;
  delete?(key: string): void | Promise<void>;
  clear?(): void | Promise<void>;
}

export interface AuthoritexCacheConfig {
  store?: AuthoritexCacheStore;
  fetchTtlMs?: number;
  searchTtlMs?: number;
  maxEntries?: number;
}

export interface CachedFetchOptions {
  redirect?: boolean;
}

export interface MemoryAuthoritexCacheOptions {
  maxEntries?: number;
  ttlMs?: number;
  now?: () => number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number | null;
}

export class MemoryAuthoritexCache implements AuthoritexCacheStore {
  private readonly entries = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries: number;
  private readonly ttlMs?: number;
  private readonly now: () => number;

  constructor(options: MemoryAuthoritexCacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 1000;
    this.ttlMs = options.ttlMs;
    this.now = options.now ?? Date.now;
  }

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) {
      return undefined;
    }

    if (this.isExpired(entry)) {
      this.entries.delete(key);
      return undefined;
    }

    this.entries.delete(key);
    this.entries.set(key, entry);

    return entry.value as T;
  }

  set<T>(key: string, value: T, options: AuthoritexCacheSetOptions = {}): void {
    const ttlMs = options.ttlMs ?? this.ttlMs;
    const expiresAt = typeof ttlMs === "number" ? this.now() + ttlMs : null;

    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    this.entries.set(key, { value, expiresAt });
    this.prune();
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }

  private isExpired(entry: CacheEntry<unknown>): boolean {
    return entry.expiresAt !== null && entry.expiresAt <= this.now();
  }

  private prune(): void {
    for (const [key, entry] of this.entries) {
      if (this.isExpired(entry)) {
        this.entries.delete(key);
      }
    }

    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (typeof oldest !== "string") {
        return;
      }

      this.entries.delete(oldest);
    }
  }
}

export function buildCacheKey(operation: string, parts: readonly unknown[]): string {
  return `authoritex:${operation}:${JSON.stringify(parts)}`;
}

export function fetchCacheKey(id: string, options: CachedFetchOptions = {}): string {
  return buildCacheKey("fetch", [id, options.redirect === true]);
}

export function fetchCacheKeys(id: string, options: CachedFetchOptions = {}): string[] {
  if (typeof options.redirect === "boolean") {
    return [fetchCacheKey(id, options)];
  }

  return [fetchCacheKey(id, { redirect: false }), fetchCacheKey(id, { redirect: true })];
}

export function searchCacheKey(
  authorityCode: string,
  query: string,
  maxResults?: number
): string {
  return buildCacheKey("search", [authorityCode, query, maxResults ?? null]);
}
