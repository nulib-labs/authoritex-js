import { BadResponseError, HttpStatusError } from "../errors.js";
import type { Authority, AuthorityRecord, HttpRequester, SearchResult } from "../types.js";
import { captureAll, captureFirst, stripTags } from "../xml.js";
import { parseJson } from "../utils.js";
import { BaseAuthority } from "./base.js";

export interface LOCAuthorityConfig {
  subauthority: string | null;
  code: string;
  description: string;
}

export class LOCBaseAuthority extends BaseAuthority implements Authority {
  private readonly subauthority: string | null;
  private readonly authorityCode: string;
  private readonly authorityDescription: string;
  private readonly httpUri: string;
  private readonly infoUri: string;

  constructor(config: LOCAuthorityConfig, http: HttpRequester) {
    super(http);
    this.subauthority = config.subauthority;
    this.authorityCode = config.code;
    this.authorityDescription = config.description;

    const suffix = this.subauthority ? `/${this.subauthority}` : "";
    this.httpUri = `http://id.loc.gov${suffix}`;
    this.infoUri = `info:lc${suffix}`;
  }

  canResolve(id: string): boolean {
    return id.startsWith(`${this.httpUri}/`) || id.startsWith(`${this.infoUri}/`);
  }

  code(): string {
    return this.authorityCode;
  }

  description(): string {
    return this.authorityDescription;
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    const resolved = id.startsWith(`${this.infoUri}/`)
      ? `${this.httpUri}/${id.slice(`${this.infoUri}/`.length)}`
      : id;

    const url = `${resolved.replace(/^http:/, "https:")}.madsrdf.rdf`;

    const response = await this.http.get(url);

    if (response.status >= 300 && response.status <= 399) {
      const location = response.headers.get("Location") ?? response.headers.get("location");
      if (!location) {
        throw new HttpStatusError(response.status, response.body);
      }

      const nextId = location.replace(/\.rdf$/, "");
      return this.fetch(nextId);
    }

    if (response.status !== 200) {
      throw new HttpStatusError(response.status, response.body);
    }

    return this.parseFetchResponse(response.body);
  }

  async search(query: string, maxResults = 30): Promise<SearchResult[]> {
    const path = [this.subauthority, "suggest2"].filter((item): item is string => Boolean(item)).join("/");

    const response = await this.http.get(`https://id.loc.gov/${path}`, {
      headers: {
        accept: "application/ld+json"
      },
      params: {
        q: query,
        count: maxResults,
        searchtype: "keyword"
      }
    });

    if (response.status !== 200) {
      throw new HttpStatusError(response.status, response.body);
    }

    return this.parseSearchResponse(response.body);
  }

  private parseFetchResponse(xml: string): AuthorityRecord {
    if (!xml.includes("<rdf:RDF")) {
      throw new BadResponseError(xml, "LOC fetch response is not RDF XML");
    }

    const authorityMatch = xml.match(
      /<(madsrdf:[^\s>]+)\b[^>]*rdf:about="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/
    );

    if (!authorityMatch) {
      throw new BadResponseError(xml, "LOC fetch response missing authority node");
    }

    const id = authorityMatch[2];
    const body = authorityMatch[3];

    const label = captureFirst(
      body,
      /<madsrdf:authoritativeLabel[^>]*>([\s\S]*?)<\/madsrdf:authoritativeLabel>/
    );

    const variants = [
      ...new Set(
        captureAll(body, /<madsrdf:variantLabel[^>]*>([\s\S]*?)<\/madsrdf:variantLabel>/g)
      )
    ];

    const replacedBy = stripTags(
      body.match(/<madsrdf:useInstead\b[^>]*rdf:resource="([^"]+)"/)?.[1] ?? ""
    );

    const related: Record<string, string> = {};
    if (replacedBy.length > 0) {
      related.replaced_by = replacedBy;
    }

    let finalLabel = label ?? "";
    let qualified = label ?? "";

    if (!finalLabel && !qualified && variants.length > 0) {
      qualified = variants[0];
      finalLabel = qualified;
    }

    return this.toRecord({
      id,
      label: finalLabel,
      qualified_label: qualified,
      hint: null,
      variants,
      related
    });
  }

  private parseSearchResponse(body: string): SearchResult[] {
    let parsed: unknown;
    try {
      parsed = parseJson(body);
    } catch {
      throw new BadResponseError(body, "LOC search response is not valid JSON");
    }

    const decoded = parsed as { hits?: Array<{ uri?: string; aLabel?: string }> };
    if (!Array.isArray(decoded.hits)) {
      throw new BadResponseError(body, "LOC search response missing hits array");
    }

    return this.toSearchResults(
      decoded.hits.map((hit) => ({
        id: hit.uri ?? "",
        label: hit.aLabel ?? "",
        hint: null
      }))
    );
  }
}
