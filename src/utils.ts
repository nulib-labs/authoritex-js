import type { AuthorityRecord, SearchResult } from "./types.js";

export function parseJson(input: string): unknown {
  return JSON.parse(input);
}

export function normalizeRecord(record: Partial<AuthorityRecord>): AuthorityRecord {
  return {
    id: record.id ?? "",
    label: record.label ?? "",
    qualified_label: record.qualified_label ?? record.label ?? "",
    hint: normalizeHint(record.hint),
    variants: record.variants ?? [],
    related: record.related ?? {}
  };
}

export function normalizeSearchResult(result: Partial<SearchResult>): SearchResult {
  return {
    id: result.id ?? "",
    label: result.label ?? "",
    hint: normalizeHint(result.hint)
  };
}

function normalizeHint(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return value;
}
