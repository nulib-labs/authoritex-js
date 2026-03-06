import type { AuthorityRecord, HttpRequester, SearchResult } from "../types.js";
import { normalizeRecord, normalizeSearchResult } from "../utils.js";

export abstract class BaseAuthority {
  protected readonly http: HttpRequester;

  constructor(http: HttpRequester) {
    this.http = http;
  }

  protected toRecord(record: Partial<AuthorityRecord>): AuthorityRecord {
    return normalizeRecord(record);
  }

  protected toSearchResults(results: Array<Partial<SearchResult>>): SearchResult[] {
    return results.map((result) => normalizeSearchResult(result));
  }
}
