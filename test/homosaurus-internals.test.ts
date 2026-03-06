import { describe, expect, it } from "vitest";
import { HomosaurusAuthority } from "../src/authorities/homosaurus.js";
import {
  AuthorityServiceError,
  BadResponseError,
  HttpStatusError
} from "../src/errors.js";
import type { AuthorityRecord, SearchResult } from "../src/types.js";
import { MockHttpRequester, response } from "./helpers.js";

type HomosaurusInternals = {
  parseSearchResult(response: string | Record<string, unknown>): SearchResult[];
  parseFetchResult(response: string | Record<string, unknown>): AuthorityRecord;
  parseHomosaurusError(error: string | Record<string, unknown>, fallbackStatus: number): Error;
};

describe("HomosaurusAuthority internals", () => {
  it("parses search payload variants and propagates search errors", async () => {
    const http = new MockHttpRequester([
      {
        match: (_url, options) => options.params?.q === "empty*",
        response: response(200, "{}")
      },
      {
        match: (_url, options) => options.params?.q === "broken*",
        response: response(200, "{not-json}")
      },
      {
        match: (_url, options) => options.params?.q === "sparse*",
        response: response(200, JSON.stringify({ "@graph": [{}] }))
      },
      {
        match: (_url, options) => options.params?.q === "error*",
        response: response(503, JSON.stringify({ status: 503, error: "Downstream failure" }))
      }
    ]);
    const authority = new HomosaurusAuthority(http);

    expect(authority.canResolve("https://homosaurus.org/v3/homoit0002336")).toBe(true);
    expect(authority.canResolve("https://example.com/v3/homoit0002336")).toBe(false);

    await expect(authority.search("empty")).resolves.toEqual([]);
    await expect(authority.search("broken")).resolves.toEqual([]);
    await expect(authority.search("sparse")).resolves.toEqual([
      {
        id: "",
        label: "",
        hint: null
      }
    ]);
    await expect(authority.search("error")).rejects.toBeInstanceOf(AuthorityServiceError);
  });

  it("routes non-500 fetch errors through Homosaurus error parsing", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url === "https://api.homosaurus.org/v3/homoit9999999.json",
        response: response(503, JSON.stringify({ status: 503, error: "Downstream failure" }))
      }
    ]);
    const authority = new HomosaurusAuthority(http);

    await expect(authority.fetch("https://homosaurus.org/v3/homoit9999999")).rejects.toBeInstanceOf(
      AuthorityServiceError
    );
  });

  it("parses fetch payload variants and error fallbacks", () => {
    const authority = new HomosaurusAuthority(new MockHttpRequester([]));
    const raw = authority as unknown as HomosaurusInternals;

    expect(
      raw.parseFetchResult({
        "@id": "https://homosaurus.org/v3/test",
        "skos:prefLabel": "Term",
        "skos:altLabel": "Variant"
      })
    ).toEqual({
      id: "https://homosaurus.org/v3/test",
      label: "Term",
      qualified_label: "Term",
      hint: null,
      variants: ["Variant"],
      related: {}
    });

    expect(
      raw.parseFetchResult({
        "@id": "https://homosaurus.org/v3/test",
        "skos:prefLabel": "Term",
        "skos:altLabel": ["Variant", "", 7]
      })
    ).toMatchObject({
      variants: ["Variant", "7"]
    });
    expect(
      raw.parseFetchResult({
        "@id": "https://homosaurus.org/v3/test",
        "skos:prefLabel": "Term",
        "skos:altLabel": { value: "ignored" }
      })
    ).toMatchObject({
      variants: []
    });

    expect(() => raw.parseFetchResult("{not-json}")).toThrow(BadResponseError);
    expect(() => raw.parseFetchResult({})).toThrow(BadResponseError);

    expect(raw.parseHomosaurusError("{not-json}", 502)).toBeInstanceOf(HttpStatusError);
    expect(raw.parseHomosaurusError({ detail: "oops" }, 500)).toBeInstanceOf(BadResponseError);
  });
});
