import { AuthorityServiceError, NotFoundError, UnknownAuthorityError } from "../errors.js";
import type { Authority, AuthorityCode, AuthorityRecord, SearchResult } from "../types.js";
import { normalizeRecord, normalizeSearchResult } from "../utils.js";

export type MockAuthorityRecord = Partial<AuthorityRecord> & Pick<AuthorityRecord, "id" | "label">;

export interface MockAuthorityOptions {
  code?: AuthorityCode;
  description?: string;
  canResolve?: (id: string) => boolean;
}

export class MockAuthority implements Authority {
  private data: AuthorityRecord[];
  private readonly authorityCode: AuthorityCode;
  private readonly authorityDescription: string;
  private readonly canResolveId: (id: string) => boolean;

  constructor(data: MockAuthorityRecord[] = [], options: MockAuthorityOptions = {}) {
    this.data = data.map((record) => normalizeRecord(record));
    this.authorityCode = options.code ?? "mock";
    this.authorityDescription = options.description ?? "Authoritex Mock Authority";
    this.canResolveId = options.canResolve ?? (() => true);
  }

  canResolve(id: string): boolean {
    return this.canResolveId(id);
  }

  code(): AuthorityCode {
    return this.authorityCode;
  }

  description(): string {
    return this.authorityDescription;
  }

  setData(data: MockAuthorityRecord[]): void {
    this.data = data.map((record) => normalizeRecord(record));
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    if (id.startsWith("missing_id_authority:")) {
      throw new NotFoundError();
    }

    const record = this.data.find((item) => item.id === id);
    if (!record) {
      throw new UnknownAuthorityError({ id });
    }

    return normalizeRecord(record);
  }

  async search(query: string, maxResults = 5): Promise<SearchResult[]> {
    if (query === "__authoritex_mock_no_results__") {
      return [];
    }

    if (query === "__authoritex_mock_error__") {
      throw new AuthorityServiceError("500");
    }

    const items: SearchResult[] = this.data.map((item) => ({
      id: item.id,
      label: item.label,
      hint: item.hint
    }));

    return items.slice(0, maxResults).map((item) => normalizeSearchResult(item));
  }
}
