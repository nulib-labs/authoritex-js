import { describe, expect, it } from "vitest";
import { FASTAuthority } from "../src/authorities/fast.js";
import { BadResponseError, HttpStatusError, NotFoundError } from "../src/errors.js";
import { MockHttpRequester, response } from "./helpers.js";

const FAST_MISSING_DESCRIPTION_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
</rdf:RDF>
`;

const FAST_MISSING_LABEL_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="123"></rdf:Description>
</rdf:RDF>
`;

describe("FastAuthority base behavior", () => {
  it("rejects invalid identifiers and upstream error statuses", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url === "https://fast.oclc.org/fast/404",
        response: response(404, "missing")
      },
      {
        match: (url) => url === "https://fast.oclc.org/fast/500",
        response: response(500, "boom")
      }
    ]);
    const authority = new FASTAuthority(http);

    expect(authority.canResolve("http://example.com/fast/1")).toBe(false);
    expect(authority.canResolve("fs-not-a-fast-id")).toBe(false);

    await expect(authority.fetch("not-a-fast-id")).rejects.toBeInstanceOf(NotFoundError);
    await expect(authority.fetch("http://id.worldcat.org/fast/404")).rejects.toBeInstanceOf(NotFoundError);
    await expect(authority.fetch("http://id.worldcat.org/fast/500")).rejects.toBeInstanceOf(HttpStatusError);
  });

  it("raises parse errors for malformed FAST fetch payloads", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url === "https://fast.oclc.org/fast/missing-description",
        response: response(200, FAST_MISSING_DESCRIPTION_XML)
      },
      {
        match: (url) => url === "https://fast.oclc.org/fast/missing-label",
        response: response(200, FAST_MISSING_LABEL_XML)
      }
    ]);
    const authority = new FASTAuthority(http);

    await expect(authority.fetch("http://id.worldcat.org/fast/missing-description")).rejects.toBeInstanceOf(
      BadResponseError
    );
    await expect(authority.fetch("http://id.worldcat.org/fast/missing-label")).rejects.toBeInstanceOf(
      BadResponseError
    );
  });

  it("handles sparse FAST search payloads and query normalization", async () => {
    const http = new MockHttpRequester([
      {
        match: (url) => url.includes("query=empty"),
        response: response(200, JSON.stringify({ response: {} }))
      },
      {
        match: (url) => url.includes("query=AlphaBetaTerm"),
        response: response(
          200,
          JSON.stringify({
            response: {
              docs: [
                { type: "auth" },
                { type: "alt", suggestall: "Alias" },
                { type: "alt", suggestall: [] },
                { type: "alt" }
              ]
            }
          })
        )
      },
      {
        match: (url) => url.includes("query=broken"),
        response: response(200, "{not-json}")
      }
    ]);
    const authority = new FASTAuthority(http);

    await expect(authority.search("empty")).resolves.toEqual([]);

    await expect(authority.search("Alpha-(Beta):Term")).resolves.toEqual([
      {
        id: "http://id.worldcat.org/fast/",
        label: "",
        hint: null
      },
      {
        id: "http://id.worldcat.org/fast/",
        label: "",
        hint: "Alias"
      },
      {
        id: "http://id.worldcat.org/fast/",
        label: "",
        hint: null
      },
      {
        id: "http://id.worldcat.org/fast/",
        label: "",
        hint: null
      }
    ]);

    await expect(authority.search("broken")).rejects.toBeInstanceOf(BadResponseError);
  });
});
