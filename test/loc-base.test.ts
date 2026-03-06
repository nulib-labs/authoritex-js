import { describe, expect, it } from "vitest";
import { LOCAuthority, LOCNamesAuthority, LOCSubjectHeadingsAuthority } from "../src/authorities/loc.js";
import { BadResponseError, HttpStatusError } from "../src/errors.js";
import type { AuthorityRecord, SearchResult } from "../src/types.js";
import { LOC_FETCH_XML } from "./fixtures.js";
import { MockHttpRequester, response } from "./helpers.js";

type LOCInternals = {
  parseFetchResponse(xml: string): AuthorityRecord;
  parseSearchResponse(body: string): SearchResult[];
};

const LOC_MISSING_NODE_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:madsrdf="http://www.loc.gov/mads/rdf/v1#">
</rdf:RDF>
`;

describe("LOCBaseAuthority internals", () => {
  it("follows redirects and builds the root LOC search path", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url === "https://id.loc.gov/authorities/subjects/shold.madsrdf.rdf",
        response: response(302, "", { location: "https://id.loc.gov/authorities/subjects/shnew.rdf" })
      },
      {
        match: (url) => url === "https://id.loc.gov/authorities/subjects/shnew.madsrdf.rdf",
        response: response(200, LOC_FETCH_XML)
      },
      {
        match: (url) => url === "https://id.loc.gov/suggest2",
        response: response(
          200,
          JSON.stringify({
            hits: [{}]
          })
        )
      }
    ]);

    const subjectAuthority = new LOCSubjectHeadingsAuthority(http);
    const locAuthority = new LOCAuthority(http);

    expect(subjectAuthority.canResolve("info:lc/authorities/subjects/sh85009792")).toBe(true);
    expect(subjectAuthority.canResolve("https://example.com/sh85009792")).toBe(false);

    await expect(subjectAuthority.fetch("http://id.loc.gov/authorities/subjects/shold")).resolves.toMatchObject({
      id: "http://id.loc.gov/authorities/subjects/sh85009792"
    });

    await expect(locAuthority.search("anything")).resolves.toEqual([
      {
        id: "",
        label: "",
        hint: null
      }
    ]);
  });

  it("surfaces LOC fetch and search transport errors", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url === "https://id.loc.gov/authorities/subjects/shnoloc.madsrdf.rdf",
        response: response(302, "redirected")
      },
      {
        match: (url) => url === "https://id.loc.gov/authorities/subjects/sh500.madsrdf.rdf",
        response: response(500, "boom")
      },
      {
        match: (url) => url === "https://id.loc.gov/authorities/names/suggest2",
        response: response(500, "boom")
      }
    ]);

    const subjectAuthority = new LOCSubjectHeadingsAuthority(http);
    const namesAuthority = new LOCNamesAuthority(http);

    await expect(subjectAuthority.fetch("http://id.loc.gov/authorities/subjects/shnoloc")).rejects.toBeInstanceOf(
      HttpStatusError
    );
    await expect(subjectAuthority.fetch("http://id.loc.gov/authorities/subjects/sh500")).rejects.toBeInstanceOf(
      HttpStatusError
    );
    await expect(namesAuthority.search("broken")).rejects.toBeInstanceOf(HttpStatusError);
  });

  it("parses LOC payload edge cases", () => {
    const authority = new LOCSubjectHeadingsAuthority(new MockHttpRequester([]));
    const raw = authority as unknown as LOCInternals;

    expect(() => raw.parseFetchResponse("not rdf")).toThrow(BadResponseError);
    expect(() => raw.parseFetchResponse(LOC_MISSING_NODE_XML)).toThrow(BadResponseError);
    expect(() => raw.parseSearchResponse("{not-json}")).toThrow(BadResponseError);
    expect(() => raw.parseSearchResponse(JSON.stringify({ count: 0 }))).toThrow(BadResponseError);

    expect(raw.parseSearchResponse(JSON.stringify({ hits: [{}] }))).toEqual([
      {
        id: "",
        label: "",
        hint: null
      }
    ]);
  });
});
