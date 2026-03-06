import {
  AuthorityServiceError,
  BadResponseError,
  HttpStatusError,
  NotFoundError
} from "../errors.js";
import type { Authority, AuthorityRecord, SearchResult } from "../types.js";
import { parseJson } from "../utils.js";
import { BaseAuthority } from "./base.js";

const HOMOSAURUS_API_HOST = "api.homosaurus.org";
const HOMOSAURUS_HTTP_URI = "https://homosaurus.org/v3/";

export class HomosaurusAuthority extends BaseAuthority implements Authority {
  canResolve(id: string): boolean {
    return id.startsWith(HOMOSAURUS_HTTP_URI);
  }

  code(): string {
    return "homosaurus";
  }

  description(): string {
    return "Homosaurus International LGBTQ+ Linked Data Vocabulary";
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    const url = new URL(id);
    url.host = HOMOSAURUS_API_HOST;
    url.pathname = `${url.pathname}.json`;

    const response = await this.http.get(url.toString());

    if (response.status === 200) {
      return this.parseFetchResult(response.body);
    }

    if (response.status === 500) {
      throw new NotFoundError();
    }

    throw this.parseHomosaurusError(response.body, response.status);
  }

  async search(query: string, _maxResults = 30): Promise<SearchResult[]> {
    const response = await this.http.get(`https://${HOMOSAURUS_API_HOST}/search/v3.jsonld`, {
      params: {
        q: `${query}*`
      }
    });

    if (response.status !== 200) {
      throw this.parseHomosaurusError(response.body, response.status);
    }

    const parsed = this.parseSearchResult(response.body);
    return this.toSearchResults(parsed);
  }

  private parseSearchResult(response: string | Record<string, unknown>): SearchResult[] {
    if (typeof response === "string") {
      try {
        const parsed = parseJson(response);
        return this.parseSearchResult(parsed as Record<string, unknown>);
      } catch {
        return [];
      }
    }

    const graph = response["@graph"];
    if (!Array.isArray(graph)) {
      return [];
    }

    return graph.map((entry) => {
      const item = entry as Record<string, unknown>;
      return {
        id: String(item["@id"] ?? ""),
        label: String(item["skos:prefLabel"] ?? ""),
        hint: null
      };
    });
  }

  private parseFetchResult(response: string | Record<string, unknown>): AuthorityRecord {
    if (typeof response === "string") {
      let parsed: unknown;
      try {
        parsed = parseJson(response);
      } catch (error) {
        throw new BadResponseError(error, "Homosaurus fetch response is not valid JSON");
      }
      return this.parseFetchResult(parsed as Record<string, unknown>);
    }

    const id = response["@id"];
    const label = response["skos:prefLabel"];

    if (typeof id !== "string" || typeof label !== "string") {
      throw new BadResponseError(response, "Homosaurus fetch response missing expected keys");
    }

    const altLabel = response["skos:altLabel"];
    const variants = Array.isArray(altLabel)
      ? altLabel.map((item) => String(item)).filter((item) => item.length > 0)
      : typeof altLabel === "string"
        ? [altLabel]
        : [];

    return this.toRecord({
      id,
      label,
      qualified_label: label,
      hint: null,
      variants,
      related: {}
    });
  }

  private parseHomosaurusError(error: string | Record<string, unknown>, fallbackStatus: number): Error {
    if (typeof error === "string") {
      try {
        const parsed = parseJson(error);
        return this.parseHomosaurusError(parsed as Record<string, unknown>, fallbackStatus);
      } catch {
        return new HttpStatusError(fallbackStatus, error);
      }
    }

    if (typeof error.status !== "undefined" && typeof error.error !== "undefined") {
      return new AuthorityServiceError(`Status ${error.status}: ${String(error.error)}`);
    }

    return new BadResponseError(error);
  }
}
