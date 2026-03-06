import { describe, expect, it } from "vitest";
import { FASTAuthority } from "../src/authorities/fast.js";
import { HttpStatusError } from "../src/errors.js";
import { FAST_FETCH_XML, FAST_OBSOLETE_XML, FAST_SEARCH_JSON } from "./fixtures.js";
import { MockHttpRequester, matchesContains, response } from "./helpers.js";

describe("FASTAuthority", () => {
  it("resolves FAST identifiers and parses fetch results", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("/fast/521479"),
        response: response(200, FAST_FETCH_XML)
      }
    ]);

    const authority = new FASTAuthority(http);

    expect(authority.canResolve("http://id.worldcat.org/fast/521479")).toBe(true);
    expect(authority.canResolve("fst00521479")).toBe(true);

    const result = await authority.fetch("fst00521479");

    expect(result).toEqual({
      id: "http://id.worldcat.org/fast/521479",
      label: "Melville J. Herskovits Library of African Studies",
      qualified_label: "Melville J. Herskovits Library of African Studies",
      hint: null,
      variants: [
        "Herskovits Library of African Studies",
        "Northwestern University (Evanston, Ill.). Africana Library"
      ],
      related: {}
    });
  });

  it("captures replaced_by when canonical FAST id differs", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("/fast/fst01205331"),
        response: response(200, FAST_OBSOLETE_XML)
      }
    ]);

    const authority = new FASTAuthority(http);
    const result = await authority.fetch("http://id.worldcat.org/fast/fst01205331");

    expect(result.id).toBe("http://id.worldcat.org/fast/fst01205331");
    expect(result.related.replaced_by).toBe("http://id.worldcat.org/fast/1205331");
  });

  it("parses search responses", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://fast.oclc.org/fastsuggest"),
        response: response(200, FAST_SEARCH_JSON)
      }
    ]);

    const authority = new FASTAuthority(http);
    const result = await authority.search("herskovits");

    expect(result).toEqual([
      {
        id: "http://id.worldcat.org/fast/521479",
        label: "Melville J. Herskovits Library of African Studies",
        hint: null
      },
      {
        id: "http://id.worldcat.org/fast/521479",
        label: "Melville J. Herskovits Library of African Studies",
        hint: "Herskovits Library of African Studies"
      }
    ]);
  });

  it("throws on non-200 search responses", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://fast.oclc.org/fastsuggest"),
        response: response(500, "oops")
      }
    ]);

    const authority = new FASTAuthority(http);

    await expect(authority.search("test")).rejects.toBeInstanceOf(HttpStatusError);
  });
});
