import { describe, expect, it } from "vitest";
import { GettyAATAuthority, GettyAuthority, GettyTGNAuthority, GettyULANAuthority } from "../src/authorities/getty.js";
import { GettyBaseAuthority } from "../src/authorities/getty-base.js";
import {
  AuthorityServiceError,
  BadResponseError,
  HttpStatusError,
  NotFoundError
} from "../src/errors.js";
import type { Authority, AuthorityRecord, HttpResponse, HttpRequester, SearchResult } from "../src/types.js";
import { MockHttpRequester, response } from "./helpers.js";

type GettyBaseInternals = {
  toUri(id: string): string | null;
  parseSparqlResult(response: HttpResponse): Array<{
    id: string;
    label: string;
    hint: string | null;
    variants?: string[];
    replaced_by?: string;
  }>;
  mapSparqlResult(result: string): {
    id: string;
    label: string;
    hint: string | null;
    variants?: string[];
    replaced_by?: string;
  };
  bindingText(content: string): string;
  sanitize(query: string): string;
};

type GettyMethodAccess = {
  sparqlFetch(id: string): string;
  sparqlSearch(query: string, maxResults: number): string;
  processResult(result: {
    id: string;
    label: string;
    hint: string | null;
    variants?: string[];
    replaced_by?: string;
  }): {
    id: string;
    label: string;
    hint: string | null;
    variants?: string[];
    replaced_by?: string;
  };
};

class TestGettyAuthority extends GettyBaseAuthority {
  constructor(subauthority: string | null, http: HttpRequester) {
    super(
      {
        subauthority,
        code: subauthority ?? "test",
        description: "Test Getty authority"
      },
      http
    );
  }

  protected override sparqlFetch(id: string): string {
    return `
      SELECT ?s ?name {
        BIND(<${id}> as ?s)
      }
    `;
  }

  protected override sparqlSearch(query: string, maxResults: number): string {
    return `
      SELECT ?s ?name {
        BIND("${query}" as ?name)
      } LIMIT ${maxResults}
    `;
  }
}

const GETTY_EMPTY_RESULTS_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results></results>
</sparql>
`;

const GETTY_LABELLESS_RESULT_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results>
    <result>
      <binding name='s'><uri>http://vocab.getty.edu/aat/3001</uri></binding>
    </result>
  </results>
</sparql>
`;

const GETTY_REPLACED_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results>
    <result>
      <binding name='s'><uri>http://vocab.getty.edu/aat/3001</uri></binding>
      <binding name='name'><literal>Term</literal></binding>
      <binding name='replacedBy'><uri>http://vocab.getty.edu/aat/3002</uri></binding>
    </result>
  </results>
</sparql>
`;

describe("GettyBaseAuthority internals", () => {
  it("resolves Getty ids, normalizes bindings, and parses SPARQL rows", () => {
    const authority = new TestGettyAuthority("aat", new MockHttpRequester([]));
    const raw = authority as unknown as GettyBaseInternals;
    const rootAuthority = new TestGettyAuthority(null, new MockHttpRequester([]));

    expect(authority.canResolve("http://vocab.getty.edu/aat/3001")).toBe(true);
    expect(authority.canResolve("aat:3001")).toBe(true);
    expect(authority.canResolve("ulan:3001")).toBe(false);
    expect(rootAuthority.canResolve("http://vocab.getty.edu/aat/3001")).toBe(false);

    expect(raw.toUri("http://vocab.getty.edu/aat/3001")).toBe("http://vocab.getty.edu/aat/3001");
    expect(raw.toUri("aat:3001")).toBe("http://vocab.getty.edu/aat/3001");
    expect(raw.toUri("ulan:3001")).toBeNull();
    expect(raw.sanitize("Modern & Art!")).toBe("Modern  Art");

    expect(raw.bindingText("<uri>http://vocab.getty.edu/aat/3001</uri>")).toBe("http://vocab.getty.edu/aat/3001");
    expect(raw.bindingText("<literal>Potter &amp; Palmer</literal>")).toBe("Potter & Palmer");
    expect(raw.bindingText("<span>Fallback</span>")).toBe("Fallback");

    expect(
      raw.mapSparqlResult(
        "<binding name='s'><uri>http://vocab.getty.edu/aat/3001</uri></binding>" +
          "<binding name='name'><literal>Term</literal></binding>" +
          "<binding name='hint'><literal>Scope</literal></binding>" +
          "<binding name='replacedBy'><uri>http://vocab.getty.edu/aat/3002</uri></binding>" +
          "<binding name='variants'><literal>One|Two</literal></binding>"
      )
    ).toEqual({
      id: "http://vocab.getty.edu/aat/3001",
      label: "Term",
      hint: "Scope",
      variants: ["One", "Two"],
      replaced_by: "http://vocab.getty.edu/aat/3002"
    });

    expect(raw.mapSparqlResult("")).toEqual({
      id: "",
      label: "",
      hint: null
    });
  });

  it("surfaces Getty fetch and search edge cases", async () => {
    const http = new MockHttpRequester([
      {
        match: (_url, options) => options.params?.query === 'SELECT ?s ?name { BIND("ok" as ?name) } LIMIT 2',
        response: response(
          200,
          "<?xml version='1.0' encoding='UTF-8'?><sparql xmlns='http://www.w3.org/2005/sparql-results#'><results><result><binding name='s'><uri>http://vocab.getty.edu/aat/3001</uri></binding><binding name='name'><literal>ok</literal></binding></result></results></sparql>"
        )
      },
      {
        match: (_url, options) => options.params?.query === "SELECT ?s ?name { BIND(<http://vocab.getty.edu/aat/500> as ?s) }",
        response: response(500, "boom")
      },
      {
        match: (_url, options) => options.params?.query === "SELECT ?s ?name { BIND(<http://vocab.getty.edu/aat/501> as ?s) }",
        response: response(200, "<sparql></sparql>")
      },
      {
        match: (_url, options) => options.params?.query === "SELECT ?s ?name { BIND(<http://vocab.getty.edu/aat/502> as ?s) }",
        response: response(200, GETTY_EMPTY_RESULTS_XML)
      },
      {
        match: (_url, options) => options.params?.query === "SELECT ?s ?name { BIND(<http://vocab.getty.edu/aat/503> as ?s) }",
        response: response(200, GETTY_LABELLESS_RESULT_XML)
      },
      {
        match: (_url, options) => options.params?.query === "SELECT ?s ?name { BIND(<http://vocab.getty.edu/aat/504> as ?s) }",
        response: response(200, GETTY_REPLACED_XML)
      }
    ]);
    const authority = new TestGettyAuthority("aat", http);

    await expect(authority.fetch("ulan:500")).rejects.toBeInstanceOf(NotFoundError);
    await expect(authority.fetch("aat:500")).rejects.toBeInstanceOf(HttpStatusError);
    await expect(authority.fetch("aat:501")).rejects.toBeInstanceOf(BadResponseError);
    await expect(authority.fetch("aat:502")).rejects.toBeInstanceOf(NotFoundError);
    await expect(authority.fetch("aat:503")).rejects.toBeInstanceOf(NotFoundError);

    await expect(authority.fetch("aat:504")).resolves.toEqual({
      id: "http://vocab.getty.edu/aat/3001",
      label: "Term",
      qualified_label: "Term",
      hint: null,
      variants: [],
      related: {
        replaced_by: "http://vocab.getty.edu/aat/3002"
      }
    });

    await expect(authority.search("ok", 2)).resolves.toEqual([
      {
        id: "http://vocab.getty.edu/aat/3001",
        label: "ok",
        hint: null
      }
    ]);
  });
});

describe("Getty authority query builders", () => {
  it("builds AAT, TGN, ULAN, and generic Getty queries across their branches", async () => {
    const http = new MockHttpRequester([]);
    const aat = new GettyAATAuthority(http) as unknown as GettyMethodAccess;
    const tgn = new GettyTGNAuthority(http) as unknown as GettyMethodAccess;
    const ulan = new GettyULANAuthority(http) as unknown as GettyMethodAccess;
    const resolver = (id: string): Authority | undefined =>
      id === "self" ? ({ code: () => "getty", canResolve: () => false, description: () => "", fetch: async () => ({ id, label: "", qualified_label: "", hint: null, variants: [], related: {} }), search: async () => [] } satisfies Authority) : undefined;
    const getty = new GettyAuthority(resolver, http) as unknown as GettyMethodAccess & GettyAuthority;

    expect(aat.sparqlFetch("http://vocab.getty.edu/aat/3001")).toContain("dcterms:isReplacedBy");
    expect(aat.sparqlSearch("Modern & Art", 5)).toContain('regex(?name, "Modern", "i") && regex(?name, "Art", "i")');

    expect(tgn.sparqlFetch("http://vocab.getty.edu/tgn/3001")).toContain("gvp:parentString");
    expect(tgn.sparqlSearch("River Delta", 3)).toContain('regex(?name, "River", "i") && regex(?name, "Delta", "i")');
    expect(
      tgn.processResult({ id: "1", label: "River", hint: null, variants: [], related: {} } as never)
    ).toEqual({
      id: "1",
      label: "River",
      hint: null,
      variants: [],
      related: {}
    });
    expect(
      tgn.processResult({ id: "1", label: "River", hint: "World, Universe", variants: [] } as never)
    ).toMatchObject({
      hint: null
    });

    expect(ulan.sparqlFetch("http://vocab.getty.edu/ulan/3001")).toContain("biographyPreferred");
    expect(ulan.sparqlSearch("Palmer", 4)).toContain('FILTER (regex(?name, "Palmer", "i"))');
    expect(ulan.sparqlSearch("Potter Palmer", 4)).toContain('regex(?alt, "Palmer", "i")');

    expect(getty.canResolve("http://vocab.getty.edu/aat/3001")).toBe(false);
    expect(getty.sparqlFetch("http://vocab.getty.edu/aat/3001")).toBe("");
    expect(getty.sparqlSearch("Modern & Art", 2)).toContain('luc:term "Modern  Art"');
    await expect(getty.fetch("self")).rejects.toBeInstanceOf(AuthorityServiceError);
  });
});
