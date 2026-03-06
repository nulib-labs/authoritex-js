import { BadResponseError, HttpStatusError, NotFoundError } from "../errors.js";
import type { Authority, AuthorityRecord, HttpRequester, SearchResult } from "../types.js";
import { captureAll, captureFirst } from "../xml.js";
import { normalizeRecord, parseJson } from "../utils.js";
import { BaseAuthority } from "./base.js";

const FAST_HTTP_URI = "http://id.worldcat.org/fast";
const FAST_ASSIGN_ID = "fs";

export interface FastAuthorityConfig {
  subauthority: string;
  code: string;
  description: string;
}

export class FastAuthority extends BaseAuthority implements Authority {
  private readonly subauthority: string;
  private readonly authorityCode: string;
  private readonly authorityDescription: string;

  constructor(config: FastAuthorityConfig, http: HttpRequester) {
    super(http);
    this.subauthority = config.subauthority;
    this.authorityCode = config.code;
    this.authorityDescription = config.description;
  }

  canResolve(id: string): boolean {
    if (id.startsWith(`${FAST_HTTP_URI}/`)) {
      return true;
    }

    if (id.startsWith(FAST_ASSIGN_ID)) {
      return /^fst?0*\d*$/.test(id);
    }

    return false;
  }

  code(): string {
    return this.authorityCode;
  }

  description(): string {
    return this.authorityDescription;
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    if (id.startsWith(FAST_ASSIGN_ID)) {
      return this.fetch(this.uriIdForFastId(id));
    }

    const prefix = `${FAST_HTTP_URI}/`;
    if (!id.startsWith(prefix)) {
      throw new NotFoundError();
    }

    const fastId = id.slice(prefix.length);
    const response = await this.http.get(`https://fast.oclc.org/fast/${fastId}`, {
      headers: {
        Accept: "application/rdf+xml",
        "Content-Type": "application/json;"
      }
    });

    if (response.status === 404) {
      throw new NotFoundError();
    }

    if (response.status !== 200) {
      throw new HttpStatusError(response.status, response.body);
    }

    const parsed = this.parseFetchResponse(response.body);
    const normalized = this.maybeAddReplacedBy(normalizeRecord(parsed), id);
    return this.toRecord(normalized);
  }

  async search(query: string, maxResults = 20): Promise<SearchResult[]> {
    const url =
      "https://fast.oclc.org/fastsuggest?" +
      `query=${this.conformQueryToSpec(query)}` +
      `&query_index=${this.subauthority}` +
      "&suggest=autoSubject" +
      `&queryReturn=${this.subauthority},idroot,auth,type` +
      `&rows=${maxResults}`;

    const response = await this.http.get(url, {
      headers: {
        "Content-Type": "application/json;"
      }
    });

    if (response.status !== 200) {
      throw new HttpStatusError(response.status, response.body);
    }

    const parsed = this.parseSearchResponse(response.body);
    return this.toSearchResults(parsed);
  }

  private parseFetchResponse(xml: string): AuthorityRecord {
    const description = xml.match(
      /<rdf:Description\b[^>]*rdf:about="([^"]+)"[^>]*>([\s\S]*?)<\/rdf:Description>/
    );

    if (!description) {
      throw new BadResponseError("PROBLEM", "FAST fetch response missing RDF description");
    }

    const resultId = description[1];
    const inner = description[2];

    const label = captureFirst(inner, /<skos:prefLabel[^>]*>([\s\S]*?)<\/skos:prefLabel>/);
    const variants = captureAll(inner, /<skos:altLabel[^>]*>([\s\S]*?)<\/skos:altLabel>/g);

    if (!resultId || !label) {
      throw new BadResponseError("OTHER PROBLEM", "FAST fetch response missing id or label");
    }

    return this.toRecord({
      id: `${FAST_HTTP_URI}/${resultId}`,
      label,
      qualified_label: label,
      hint: null,
      variants,
      related: {}
    });
  }

  private parseSearchResponse(body: string): SearchResult[] {
    let parsed: unknown;
    try {
      parsed = parseJson(body);
    } catch (error) {
      throw new BadResponseError(body, "FAST search response is not valid JSON");
    }

    const docs =
      (parsed as { response?: { docs?: Array<Record<string, unknown>> } }).response?.docs ?? [];

    return docs.map((result) => this.handleSearchResult(result));
  }

  private handleSearchResult(result: Record<string, unknown>): SearchResult {
    if (result.type === "auth") {
      return {
        id: this.uriIdForFastId(String(result.idroot ?? "")),
        label: String(result.auth ?? ""),
        hint: null
      };
    }

    const hintSource = result[this.subauthority];
    const hint = Array.isArray(hintSource)
      ? String(hintSource[0] ?? "")
      : typeof hintSource === "string"
        ? hintSource
        : null;

    return {
      id: this.uriIdForFastId(String(result.idroot ?? "")),
      label: String(result.auth ?? ""),
      hint: hint && hint.length > 0 ? hint : null
    };
  }

  private conformQueryToSpec(query: string): string {
    return encodeURIComponent(query.replace(/-|\(|\)|:/g, ""));
  }

  private uriIdForFastId(fastId: string): string {
    const normalized = fastId.replace(/^fst?0*/, "");
    return `${FAST_HTTP_URI}/${normalized}`;
  }

  private maybeAddReplacedBy(result: AuthorityRecord, originalId: string): AuthorityRecord {
    if (result.id === originalId) {
      return result;
    }

    return {
      ...result,
      id: originalId,
      related: {
        ...result.related,
        replaced_by: result.id
      }
    };
  }
}
