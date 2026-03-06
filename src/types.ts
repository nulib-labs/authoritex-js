import type { AuthoritexCacheConfig, AuthoritexCacheStore } from "./cache.js";

export const AUTHORITY_CODES = [
  "fast",
  "fast-corporate-name",
  "fast-event-name",
  "fast-form",
  "fast-geographic",
  "fast-personal",
  "fast-topical",
  "fast-uniform-title",
  "geonames",
  "aat",
  "tgn",
  "ulan",
  "getty",
  "homosaurus",
  "lclang",
  "lcnaf",
  "lcsh",
  "lcgft",
  "loc"
] as const;

export type BuiltInAuthorityCode = (typeof AUTHORITY_CODES)[number];
export type AuthorityCode = BuiltInAuthorityCode | (string & {});

export interface AuthorityRelations {
  replaced_by?: string;
  replaces?: string;
  [relation: string]: string | undefined;
}

export interface AuthorityRecord {
  id: string;
  label: string;
  qualified_label: string;
  hint: string | null;
  variants: string[];
  related: AuthorityRelations;
}

export interface SearchResult {
  id: string;
  label: string;
  hint: string | null;
}

export interface Authority {
  canResolve(id: string): boolean;
  code(): AuthorityCode;
  description(): string;
  fetch(id: string): Promise<AuthorityRecord>;
  search(query: string, maxResults?: number): Promise<SearchResult[]>;
}

export interface AuthorityInfo {
  authority: Authority;
  code: AuthorityCode;
  description: string;
}

export interface HttpResponse {
  status: number;
  body: string;
  headers: Headers;
  url: string;
}

export interface HttpRequestOptions {
  params?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  redirect?: RequestRedirect;
}

export interface HttpRequester {
  get(url: string, options?: HttpRequestOptions): Promise<HttpResponse>;
}

export interface AuthoritexOptions {
  fetchImpl?: typeof fetch;
  geonamesUsername?: string;
  authorities?: readonly Authority[];
  cache?: boolean | AuthoritexCacheStore | AuthoritexCacheConfig;
}

export interface FetchOptions {
  redirect?: boolean;
}
