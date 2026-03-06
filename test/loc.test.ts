import { describe, expect, it } from "vitest";
import { LOCNamesAuthority, LOCSubjectHeadingsAuthority } from "../src/authorities/loc.js";
import { LOC_FETCH_NO_LABEL_XML, LOC_FETCH_XML, LOC_SEARCH_JSON } from "./fixtures.js";
import { MockHttpRequester, matchesContains, response } from "./helpers.js";

describe("LOC authorities", () => {
  it("parses fetch responses and supports info:lc ids", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://id.loc.gov/authorities/subjects/sh85009792.madsrdf.rdf"),
        response: response(200, LOC_FETCH_XML)
      }
    ]);

    const authority = new LOCSubjectHeadingsAuthority(http);
    const result = await authority.fetch("info:lc/authorities/subjects/sh85009792");

    expect(result).toEqual({
      id: "http://id.loc.gov/authorities/subjects/sh85009792",
      label: "Authority files (Information retrieval)",
      qualified_label: "Authority files (Information retrieval)",
      hint: null,
      variants: ["Authority control (Information retrieval)"],
      related: {
        replaced_by: "http://id.loc.gov/authorities/names/n2017065815"
      }
    });
  });

  it("falls back to first variant label when authoritative label is missing", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://id.loc.gov/authorities/subjects/sh00000001.madsrdf.rdf"),
        response: response(200, LOC_FETCH_NO_LABEL_XML)
      }
    ]);

    const authority = new LOCSubjectHeadingsAuthority(http);
    const result = await authority.fetch("http://id.loc.gov/authorities/subjects/sh00000001");

    expect(result.label).toBe("Fallback Variant Label");
    expect(result.qualified_label).toBe("Fallback Variant Label");
  });

  it("parses search responses", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://id.loc.gov/authorities/names/suggest2"),
        response: response(200, LOC_SEARCH_JSON)
      }
    ]);

    const authority = new LOCNamesAuthority(http);
    const result = await authority.search("valim");

    expect(result).toEqual([
      {
        id: "http://id.loc.gov/authorities/names/n79091588",
        label: "Dewey, Melvil, 1851-1931",
        hint: null
      }
    ]);
  });
});
