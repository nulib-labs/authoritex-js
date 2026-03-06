import { describe, expect, it, vi } from "vitest";
import {
  AuthoritexClient,
  fetchCacheKey,
  fetchCacheKeys,
  MemoryAuthoritexCache,
  searchCacheKey
} from "../src/index.js";
import type { Authority, AuthoritexCacheStore, AuthorityRecord, SearchResult } from "../src/index.js";

function makeAuthority() {
  const id = "https://example.com/authority/1";
  const record: AuthorityRecord = {
    id,
    label: "Cached label",
    qualified_label: "Cached label",
    hint: null,
    variants: [],
    related: {}
  };
  const results: SearchResult[] = [{ id, label: "Cached label", hint: null }];
  const fetch = vi.fn(async () => record);
  const search = vi.fn(async () => results);
  const authority: Authority = {
    canResolve: (candidate) => candidate === id,
    code: () => "cacheable",
    description: () => "Cacheable authority",
    fetch,
    search
  };

  return { authority, fetch, search, id, record, results };
}

describe("MemoryAuthoritexCache", () => {
  it("stores values until their ttl expires", () => {
    let now = 1000;
    const cache = new MemoryAuthoritexCache({ now: () => now });

    cache.set("key", "value", { ttlMs: 500 });

    expect(cache.get("key")).toBe("value");

    now = 1500;
    expect(cache.get("key")).toBeUndefined();
  });

  it("prunes the least recently used entry when maxEntries is exceeded", () => {
    const cache = new MemoryAuthoritexCache({ maxEntries: 2 });

    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);

    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });

  it("deletes individual keys and clears all entries", () => {
    const cache = new MemoryAuthoritexCache();

    cache.set("a", 1);
    cache.set("b", 2);
    cache.delete("a");

    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe(2);

    cache.clear();
    expect(cache.get("b")).toBeUndefined();
  });
});

describe("cache keys", () => {
  it("builds semantic keys for fetch and search operations", () => {
    expect(fetchCacheKey("id:1")).toBe('authoritex:fetch:["id:1",false]');
    expect(fetchCacheKey("id:1", { redirect: true })).toBe(
      'authoritex:fetch:["id:1",true]'
    );
    expect(fetchCacheKeys("id:1")).toEqual([
      'authoritex:fetch:["id:1",false]',
      'authoritex:fetch:["id:1",true]'
    ]);
    expect(searchCacheKey("fast", "query", 5)).toBe(
      'authoritex:search:["fast","query",5]'
    );
    expect(searchCacheKey("fast", "query")).toBe(
      'authoritex:search:["fast","query",null]'
    );
  });
});

describe("AuthoritexClient caching", () => {
  it("uses the built-in memory cache when cache is true", async () => {
    const fixture = makeAuthority();
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: true });

    await expect(client.fetch(fixture.id)).resolves.toEqual(fixture.record);
    await expect(client.fetch(fixture.id)).resolves.toEqual(fixture.record);
    await expect(client.search("cacheable", "query", 5)).resolves.toEqual(fixture.results);
    await expect(client.search("cacheable", "query", 5)).resolves.toEqual(fixture.results);

    expect(fixture.fetch).toHaveBeenCalledTimes(1);
    expect(fixture.search).toHaveBeenCalledTimes(1);
  });

  it("passes operation ttls to a custom cache store", async () => {
    const fixture = makeAuthority();
    const set = vi.fn();
    const store: AuthoritexCacheStore = {
      get: vi.fn(() => undefined),
      set
    };
    const client = new AuthoritexClient({
      authorities: [fixture.authority],
      cache: {
        store,
        fetchTtlMs: 123,
        searchTtlMs: 456
      }
    });

    await client.fetch(fixture.id);
    await client.search("cacheable", "query");

    expect(set).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("authoritex:fetch:"),
      fixture.record,
      { ttlMs: 123 }
    );
    expect(set).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("authoritex:search:"),
      fixture.results,
      { ttlMs: 456 }
    );
  });

  it("deduplicates concurrent fetches without requiring persistent caching", async () => {
    const fixture = makeAuthority();
    let resolveRecord: (record: AuthorityRecord) => void = () => undefined;
    fixture.fetch.mockImplementationOnce(
      () =>
        new Promise<AuthorityRecord>((resolve) => {
          resolveRecord = resolve;
        })
    );
    fixture.fetch.mockResolvedValue(fixture.record);
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: false });

    const first = client.fetch(fixture.id);
    const second = client.fetch(fixture.id);
    await Promise.resolve();
    resolveRecord(fixture.record);

    await expect(Promise.all([first, second])).resolves.toEqual([
      fixture.record,
      fixture.record
    ]);
    expect(fixture.fetch).toHaveBeenCalledTimes(1);

    await client.fetch(fixture.id);
    expect(fixture.fetch).toHaveBeenCalledTimes(2);
  });

  it("deletes cached fetch records semantically", async () => {
    const fixture = makeAuthority();
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: true });

    await client.fetch(fixture.id);
    await client.fetch(fixture.id);
    expect(fixture.fetch).toHaveBeenCalledTimes(1);

    await expect(client.deleteCachedFetch(fixture.id)).resolves.toBe(true);

    await client.fetch(fixture.id);
    expect(fixture.fetch).toHaveBeenCalledTimes(2);
  });

  it("deletes cached search results semantically", async () => {
    const fixture = makeAuthority();
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: true });

    await client.search("cacheable", "query", 5);
    await client.search("cacheable", "query", 5);
    expect(fixture.search).toHaveBeenCalledTimes(1);

    await expect(client.deleteCachedSearch("cacheable", "query", 5)).resolves.toBe(true);

    await client.search("cacheable", "query", 5);
    expect(fixture.search).toHaveBeenCalledTimes(2);
  });

  it("clears all cached entries", async () => {
    const fixture = makeAuthority();
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: true });

    await client.fetch(fixture.id);
    await client.search("cacheable", "query");

    expect(client.cacheEnabled()).toBe(true);
    expect(client.cacheDeletionSupported()).toBe(true);
    expect(client.cacheClearSupported()).toBe(true);
    await expect(client.clearCache()).resolves.toBe(true);

    await client.fetch(fixture.id);
    await client.search("cacheable", "query");

    expect(fixture.fetch).toHaveBeenCalledTimes(2);
    expect(fixture.search).toHaveBeenCalledTimes(2);
  });

  it("reports unsupported cache operations", async () => {
    const fixture = makeAuthority();
    const store: AuthoritexCacheStore = {
      get: vi.fn(() => undefined),
      set: vi.fn()
    };
    const client = new AuthoritexClient({ authorities: [fixture.authority], cache: store });

    expect(client.cacheEnabled()).toBe(true);
    expect(client.cacheDeletionSupported()).toBe(false);
    expect(client.cacheClearSupported()).toBe(false);
    await expect(client.deleteCachedFetch(fixture.id)).resolves.toBe(false);
    await expect(client.deleteCachedSearch("cacheable", "query")).resolves.toBe(false);
    await expect(client.clearCache()).resolves.toBe(false);
  });
});
