import {
  AuthorityServiceError,
  BadResponseError,
  HttpStatusError,
  NotFoundError
} from "../errors.js";
import type { Authority, AuthorityRecord, HttpRequester, SearchResult } from "../types.js";
import { parseJson } from "../utils.js";
import { BaseAuthority } from "./base.js";

const GEONAMES_HTTP_URI = "https://sws.geonames.org/";

const ERROR_CODES: Record<string, string> = {
  "10": "Authorization Exception",
  "11": "record does not exist",
  "12": "other error",
  "13": "database timeout",
  "14": "invalid parameter",
  "15": "no result found",
  "16": "duplicate exception",
  "17": "postal code not found",
  "18": "daily limit of credits exceeded",
  "19": "hourly limit of credits exceeded",
  "20": "weekly limit of credits exceeded",
  "21": "invalid input",
  "22": "server overloaded exception",
  "23": "service not implemented",
  "24": "radius too large",
  "27": "maxRows too large"
};

export class GeoNamesAuthority extends BaseAuthority implements Authority {
  private readonly geonamesUsername?: string;

  constructor(geonamesUsername: string | undefined, http: HttpRequester) {
    super(http);
    this.geonamesUsername = geonamesUsername;
  }

  canResolve(id: string): boolean {
    return id.startsWith(GEONAMES_HTTP_URI);
  }

  code(): string {
    return "geonames";
  }

  description(): string {
    return "GeoNames geographical database";
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    const geonameId = this.parseGeonamesUri(id);
    if (!geonameId) {
      throw new NotFoundError();
    }

    const response = await this.http.get("http://api.geonames.org/getJSON", {
      params: {
        geonameId,
        username: this.username()
      }
    });

    if (response.status === 200) {
      return this.parseFetchResult(response.body);
    }

    throw this.parseGeonamesError(response.body, response.status);
  }

  async search(query: string, maxResults = 30): Promise<SearchResult[]> {
    const response = await this.http.get("http://api.geonames.org/searchJSON", {
      params: {
        q: query,
        username: this.username(),
        maxRows: maxResults
      }
    });

    if (response.status !== 200) {
      throw this.parseGeonamesError(response.body, response.status);
    }

    let parsed: unknown;
    try {
      parsed = parseJson(response.body);
    } catch (error) {
      throw new BadResponseError(error, "GeoNames search response is not valid JSON");
    }

    const geonames =
      (parsed as { geonames?: Array<Record<string, unknown>> }).geonames ?? [];

    return this.toSearchResults(
      geonames.map((entry) => ({
        id: this.makeGeonamesUri(entry.geonameId),
        label: String(entry.name ?? ""),
        hint: this.parseHint(entry)
      }))
    );
  }

  private parseFetchResult(response: string | Record<string, unknown>): AuthorityRecord {
    if (typeof response === "string") {
      let parsed: unknown;
      try {
        parsed = parseJson(response);
      } catch (error) {
        throw new BadResponseError(error, "GeoNames fetch response is not valid JSON");
      }
      return this.parseFetchResult(parsed as Record<string, unknown>);
    }

    const status = response.status;
    if (status && typeof status === "object") {
      const message = String((status as Record<string, unknown>).message ?? "");
      const code = String((status as Record<string, unknown>).value ?? "");
      throw new AuthorityServiceError(`${this.errorDescription(code)} (${code}). ${message}`);
    }

    const geonameId = response.geonameId;
    const name = response.name;
    if (geonameId === undefined || name === undefined) {
      throw new BadResponseError(response, "GeoNames fetch response missing expected keys");
    }

    const hint = this.parseHint(response);

    return this.toRecord({
      id: this.makeGeonamesUri(geonameId),
      label: String(name),
      qualified_label: [String(name), hint].filter(Boolean).join(", "),
      hint,
      variants: [],
      related: {}
    });
  }

  private parseGeonamesError(error: string | Record<string, unknown>, status: number): Error {
    if (typeof error === "string") {
      let parsed: unknown;
      try {
        parsed = parseJson(error);
      } catch {
        return new BadResponseError(error);
      }
      return this.parseGeonamesError(parsed as Record<string, unknown>, status);
    }

    const payload = error.status;
    if (!payload || typeof payload !== "object") {
      return new BadResponseError(error);
    }

    const code = Number((payload as Record<string, unknown>).value);
    if (code === 11) {
      return new NotFoundError("record does not exist", status);
    }

    const codeString = String(code);
    const message = String((payload as Record<string, unknown>).message ?? "");

    return new AuthorityServiceError(
      `Status ${status}: ${this.errorDescription(codeString)} (${codeString}). ${message}`
    );
  }

  private parseHint(response: Record<string, unknown>): string | null {
    const fcode = String(response.fcode ?? "");
    const countryName = String(response.countryName ?? "");
    const adminName = String(response.adminName1 ?? "");

    if (fcode === "PCLI") {
      return null;
    }

    if (fcode === "RGN" || fcode === "ADM1") {
      return countryName || null;
    }

    const hint = [adminName, countryName].filter((value) => value.length > 0).join(", ");
    return hint.length > 0 ? hint : null;
  }

  private parseGeonamesUri(uri: string): string | null {
    if (!uri.startsWith(GEONAMES_HTTP_URI)) {
      return null;
    }

    const suffix = uri.slice(GEONAMES_HTTP_URI.length);
    if (!suffix.endsWith("/")) {
      return null;
    }

    return suffix.slice(0, -1);
  }

  private makeGeonamesUri(geonameId: unknown): string {
    return `${GEONAMES_HTTP_URI}${String(geonameId)}/`;
  }

  private errorDescription(code: string): string {
    return ERROR_CODES[code] ?? "unknown error";
  }

  private username(): string | undefined {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
    return this.geonamesUsername || env?.GEONAMES_USERNAME;
  }
}
