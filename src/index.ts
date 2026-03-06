import { UnknownAuthorityError } from "./errors.js";
import { FetchHttpRequester } from "./http.js";
import {
  fetchCacheKey,
  fetchCacheKeys,
  MemoryAuthoritexCache,
  searchCacheKey,
  type AuthoritexCacheConfig,
  type AuthoritexCacheStore
} from "./cache.js";
import type {
  Authority,
  AuthorityCode,
  AuthorityInfo,
  AuthorityRecord,
  AuthoritexOptions,
  FetchOptions,
  SearchResult
} from "./types.js";
import {
  FASTAuthority,
  FASTCorporateNameAuthority,
  FASTEventNameAuthority,
  FASTFormAuthority,
  FASTGeographicAuthority,
  FASTPersonalAuthority,
  FASTTopicalAuthority,
  FASTUniformTitleAuthority
} from "./authorities/fast.js";
import { GeoNamesAuthority } from "./authorities/geonames.js";
import {
  GettyAATAuthority,
  GettyAuthority,
  GettyTGNAuthority,
  GettyULANAuthority
} from "./authorities/getty.js";
import { HomosaurusAuthority } from "./authorities/homosaurus.js";
import {
  LOCAuthority,
  LOCGenreFormsAuthority,
  LOCLanguagesAuthority,
  LOCNamesAuthority,
  LOCSubjectHeadingsAuthority
} from "./authorities/loc.js";

export * from "./errors.js";
export * from "./types.js";
export * from "./cache.js";
export * from "./authorities/mock.js";

const DEFAULT_FETCH_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

interface ResolvedCacheConfig {
  store: AuthoritexCacheStore;
  fetchTtlMs: number;
  searchTtlMs: number;
}

export class AuthoritexClient {
  private readonly authoritiesList: readonly Authority[];
  private readonly cacheConfig?: ResolvedCacheConfig;
  private readonly pendingFetches = new Map<string, Promise<AuthorityRecord>>();
  private readonly pendingSearches = new Map<string, Promise<SearchResult[]>>();
  private cacheGeneration = 0;
  private readonly cacheKeyGenerations = new Map<string, number>();

  constructor(options: AuthoritexOptions = {}) {
    this.cacheConfig = this.resolveCacheConfig(options.cache ?? true);

    if (options.authorities) {
      this.authoritiesList = options.authorities;
      return;
    }

    const http = new FetchHttpRequester(options.fetchImpl);
    const authorities: Authority[] = [];
    const authorityFor = (id: string): Authority | undefined =>
      authorities.find((authority) => authority.canResolve(id));

    authorities.push(
      new FASTCorporateNameAuthority(http),
      new FASTEventNameAuthority(http),
      new FASTFormAuthority(http),
      new FASTGeographicAuthority(http),
      new FASTPersonalAuthority(http),
      new FASTTopicalAuthority(http),
      new FASTUniformTitleAuthority(http),
      new FASTAuthority(http),
      new GeoNamesAuthority(options.geonamesUsername, http),
      new GettyAATAuthority(http),
      new GettyTGNAuthority(http),
      new GettyULANAuthority(http),
      new GettyAuthority(authorityFor, http),
      new HomosaurusAuthority(http),
      new LOCGenreFormsAuthority(http),
      new LOCLanguagesAuthority(http),
      new LOCNamesAuthority(http),
      new LOCSubjectHeadingsAuthority(http),
      new LOCAuthority(http)
    );

    this.authoritiesList = authorities;
  }

  authorities(): AuthorityInfo[] {
    return this.authoritiesList.map((authority) => ({
      authority,
      code: authority.code(),
      description: authority.description()
    }));
  }

  authorityFor(id: string): AuthorityInfo | undefined {
    const authority = this.authoritiesList.find((candidate) => candidate.canResolve(id));
    if (!authority) {
      return undefined;
    }

    return {
      authority,
      code: authority.code(),
      description: authority.description()
    };
  }

  async fetch(id: string, options: FetchOptions = {}): Promise<AuthorityRecord> {
    const cacheKey = fetchCacheKey(id, options);
    const pending = this.pendingFetches.get(cacheKey);
    if (pending) {
      return pending;
    }

    const request = this.fetchCached(cacheKey, id, options);
    this.pendingFetches.set(cacheKey, request);

    try {
      return await request;
    } finally {
      this.pendingFetches.delete(cacheKey);
    }
  }

  private async fetchCached(
    cacheKey: string,
    id: string,
    options: FetchOptions = {}
  ): Promise<AuthorityRecord> {
    const generation = this.cacheFingerprint(cacheKey);
    const cached = await this.cacheConfig?.store.get<AuthorityRecord>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.fetchUncached(id, options);
    if (this.cacheConfig && this.cacheFingerprint(cacheKey) === generation) {
      await this.cacheConfig.store.set(cacheKey, result, {
        ttlMs: this.cacheConfig.fetchTtlMs
      });
    }

    return result;
  }

  private async fetchUncached(id: string, options: FetchOptions = {}): Promise<AuthorityRecord> {
    const authority = this.authoritiesList.find((candidate) => candidate.canResolve(id));

    if (!authority) {
      throw new UnknownAuthorityError({ id });
    }

    const result = await authority.fetch(id);
    if (!options.redirect) {
      return result;
    }

    const replacement = result.related.replaced_by;
    if (!replacement) {
      return result;
    }

    const redirected = await this.fetch(replacement, { redirect: true });

    return {
      ...redirected,
      related: {
        ...redirected.related,
        replaces: result.id
      }
    };
  }

  async search(authorityCode: AuthorityCode, query: string, maxResults?: number): Promise<SearchResult[]> {
    const cacheKey = searchCacheKey(authorityCode, query, maxResults);
    const pending = this.pendingSearches.get(cacheKey);
    if (pending) {
      return pending;
    }

    const request = this.searchCached(cacheKey, authorityCode, query, maxResults);
    this.pendingSearches.set(cacheKey, request);

    try {
      return await request;
    } finally {
      this.pendingSearches.delete(cacheKey);
    }
  }

  private async searchCached(
    cacheKey: string,
    authorityCode: AuthorityCode,
    query: string,
    maxResults?: number
  ): Promise<SearchResult[]> {
    const generation = this.cacheFingerprint(cacheKey);
    const cached = await this.cacheConfig?.store.get<SearchResult[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.searchUncached(authorityCode, query, maxResults);
    if (this.cacheConfig && this.cacheFingerprint(cacheKey) === generation) {
      await this.cacheConfig.store.set(cacheKey, result, {
        ttlMs: this.cacheConfig.searchTtlMs
      });
    }

    return result;
  }

  private async searchUncached(
    authorityCode: AuthorityCode,
    query: string,
    maxResults?: number
  ): Promise<SearchResult[]> {
    const authority = this.authoritiesList.find((candidate) => candidate.code() === authorityCode);
    if (!authority) {
      throw new UnknownAuthorityError({ authorityCode });
    }

    if (typeof maxResults === "number") {
      return authority.search(query, maxResults);
    }

    return authority.search(query);
  }

  cacheEnabled(): boolean {
    return Boolean(this.cacheConfig);
  }

  cacheDeletionSupported(): boolean {
    return typeof this.cacheConfig?.store.delete === "function";
  }

  cacheClearSupported(): boolean {
    return typeof this.cacheConfig?.store.clear === "function";
  }

  async deleteCachedFetch(id: string, options: FetchOptions = {}): Promise<boolean> {
    const keys = fetchCacheKeys(id, options);
    return this.deleteCacheKeys(keys);
  }

  async deleteCachedSearch(
    authorityCode: AuthorityCode,
    query: string,
    maxResults?: number
  ): Promise<boolean> {
    return this.deleteCacheKeys([searchCacheKey(authorityCode, query, maxResults)]);
  }

  async clearCache(): Promise<boolean> {
    if (!this.cacheConfig?.store.clear) {
      return false;
    }

    this.cacheGeneration += 1;
    this.cacheKeyGenerations.clear();
    this.pendingFetches.clear();
    this.pendingSearches.clear();
    await this.cacheConfig.store.clear();

    return true;
  }

  private resolveCacheConfig(
    cache: AuthoritexOptions["cache"]
  ): ResolvedCacheConfig | undefined {
    if (!cache) {
      return undefined;
    }

    if (cache === true) {
      return {
        store: new MemoryAuthoritexCache(),
        fetchTtlMs: DEFAULT_FETCH_CACHE_TTL_MS,
        searchTtlMs: DEFAULT_SEARCH_CACHE_TTL_MS
      };
    }

    if (this.isCacheStore(cache)) {
      return {
        store: cache,
        fetchTtlMs: DEFAULT_FETCH_CACHE_TTL_MS,
        searchTtlMs: DEFAULT_SEARCH_CACHE_TTL_MS
      };
    }

    const config: AuthoritexCacheConfig = cache;

    return {
      store: config.store ?? new MemoryAuthoritexCache({ maxEntries: config.maxEntries }),
      fetchTtlMs: config.fetchTtlMs ?? DEFAULT_FETCH_CACHE_TTL_MS,
      searchTtlMs: config.searchTtlMs ?? DEFAULT_SEARCH_CACHE_TTL_MS
    };
  }

  private isCacheStore(cache: AuthoritexCacheStore | AuthoritexCacheConfig): cache is AuthoritexCacheStore {
    return typeof (cache as AuthoritexCacheStore).get === "function";
  }

  private async deleteCacheKeys(keys: readonly string[]): Promise<boolean> {
    if (!this.cacheConfig?.store.delete) {
      return false;
    }

    for (const key of keys) {
      this.bumpCacheKeyGeneration(key);
      this.pendingFetches.delete(key);
      this.pendingSearches.delete(key);
      await this.cacheConfig.store.delete(key);
    }

    return true;
  }

  private bumpCacheKeyGeneration(key: string): void {
    this.cacheKeyGenerations.set(key, (this.cacheKeyGenerations.get(key) ?? 0) + 1);
  }

  private cacheFingerprint(key: string): string {
    return `${this.cacheGeneration}:${this.cacheKeyGenerations.get(key) ?? 0}`;
  }
}

export const defaultClient = new AuthoritexClient();

export function authorities(): AuthorityInfo[] {
  return defaultClient.authorities();
}

export function authorityFor(id: string): AuthorityInfo | undefined {
  return defaultClient.authorityFor(id);
}

export async function fetch(id: string, options: FetchOptions = {}): Promise<AuthorityRecord> {
  return defaultClient.fetch(id, options);
}

export async function search(
  authorityCode: AuthorityCode,
  query: string,
  maxResults?: number
): Promise<SearchResult[]> {
  return defaultClient.search(authorityCode, query, maxResults);
}
