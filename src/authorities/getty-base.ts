import { BadResponseError, HttpStatusError, NotFoundError } from "../errors.js";
import type {
  Authority,
  AuthorityRecord,
  HttpResponse,
  HttpRequester,
  SearchResult
} from "../types.js";
import { stripTags } from "../xml.js";
import { BaseAuthority } from "./base.js";

interface GettyResult {
  id: string;
  label: string;
  hint: string | null;
  variants?: string[];
  replaced_by?: string;
}

export interface GettyAuthorityConfig {
  subauthority: string | null;
  code: string;
  description: string;
}

export abstract class GettyBaseAuthority
  extends BaseAuthority
  implements Authority
{
  private readonly subauthority: string | null;
  private readonly authorityCode: string;
  private readonly authorityDescription: string;

  constructor(config: GettyAuthorityConfig, http: HttpRequester) {
    super(http);
    this.subauthority = config.subauthority;
    this.authorityCode = config.code;
    this.authorityDescription = config.description;
  }

  canResolve(id: string): boolean {
    if (
      this.subauthority &&
      id.startsWith(`http://vocab.getty.edu/${this.subauthority}/`)
    ) {
      return true;
    }

    if (!this.subauthority) {
      return false;
    }

    return id.startsWith(`${this.subauthority}:`);
  }

  code(): string {
    return this.authorityCode;
  }

  description(): string {
    return this.authorityDescription;
  }

  async fetch(id: string): Promise<AuthorityRecord> {
    const uri = this.toUri(id);
    if (!uri) {
      throw new NotFoundError();
    }

    const query = this.sparqlFetch(uri);
    const response = await this.send(query);
    const parsed = this.parseSparqlResult(response);

    const [first] = parsed;
    if (!first || first.label === "") {
      throw new NotFoundError();
    }

    const withVariants: GettyResult = first.variants
      ? first
      : { ...first, variants: [] };
    const qualifiedLabel =
      withVariants.hint && withVariants.hint.length > 0
        ? `${withVariants.label} (${withVariants.hint})`
        : withVariants.label;

    const related: Record<string, string> = {};
    if (withVariants.replaced_by && withVariants.replaced_by.length > 0) {
      related.replaced_by = withVariants.replaced_by;
    }

    return this.toRecord({
      id: withVariants.id,
      label: withVariants.label,
      qualified_label: qualifiedLabel,
      hint: withVariants.hint,
      variants: withVariants.variants,
      related
    });
  }

  async search(query: string, maxResults = 30): Promise<SearchResult[]> {
    const sparql = this.sparqlSearch(query, maxResults);
    const response = await this.send(sparql);
    const parsed = this.parseSparqlResult(response);

    return this.toSearchResults(
      parsed.map((result) => ({
        id: result.id,
        label: result.label,
        hint: result.hint
      }))
    );
  }

  protected sanitize(query: string): string {
    return query.replace(/[^\w\s-]/g, "");
  }

  protected abstract sparqlFetch(id: string): string;
  protected abstract sparqlSearch(query: string, maxResults: number): string;

  protected processResult(result: GettyResult): GettyResult {
    return result;
  }

  private toUri(id: string): string | null {
    if (id.startsWith("http://vocab.getty.edu/")) {
      return id;
    }

    if (this.subauthority && id.startsWith(`${this.subauthority}:`)) {
      return `http://vocab.getty.edu/${this.subauthority}/${id.slice(`${this.subauthority}:`.length)}`;
    }

    return null;
  }

  private async send(query: string): Promise<HttpResponse> {
    return this.http.get("https://vocab.getty.edu/sparql.xml", {
      headers: {
        accept: "application/sparql-results+xml;charset=UTF-8"
      },
      params: {
        query: query.replace(/\n\s*/g, " ").trim()
      }
    });
  }

  private parseSparqlResult(response: HttpResponse): GettyResult[] {
    if (response.status !== 200) {
      throw new HttpStatusError(response.status, response.body);
    }

    if (!response.body.includes("<results")) {
      throw new BadResponseError(
        response.body,
        "Getty SPARQL response missing <results>"
      );
    }

    const results: GettyResult[] = [];
    for (const match of response.body.matchAll(
      /<result>([\s\S]*?)<\/result>/g
    )) {
      const mapped = this.mapSparqlResult(match[1]);
      if (mapped) {
        results.push(this.processResult(mapped));
      }
    }

    return results;
  }

  private mapSparqlResult(result: string): GettyResult | null {
    const values = new Map<string, string>();

    for (const binding of result.matchAll(
      /<binding[^>]*name=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/binding>/g
    )) {
      const name = binding[1];
      const content = binding[2];
      const value = this.bindingText(content);
      values.set(name, value);
    }

    const id = values.get("s") ?? "";
    const label = values.get("name") ?? "";
    const hint = values.get("hint") ?? "";
    const replacedBy = values.get("replacedBy") ?? "";
    const variantsValue = values.get("variants") ?? "";

    const mapped: GettyResult = {
      id,
      label,
      hint: hint.length > 0 ? hint : null
    };

    if (replacedBy.length > 0) {
      mapped.replaced_by = replacedBy;
    }

    if (variantsValue.length > 0) {
      mapped.variants = variantsValue
        .split("|")
        .filter((item) => item.length > 0);
    }

    return mapped;
  }

  private bindingText(content: string): string {
    const uri = content.match(/<uri[^>]*>([\s\S]*?)<\/uri>/);
    if (uri) {
      return stripTags(uri[1]);
    }

    const literal = content.match(/<literal[^>]*>([\s\S]*?)<\/literal>/);
    if (literal) {
      return stripTags(literal[1]);
    }

    return stripTags(content);
  }
}
