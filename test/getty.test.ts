import { describe, expect, it } from "vitest";
import {
  GettyAATAuthority,
  GettyAuthority,
  GettyTGNAuthority,
  GettyULANAuthority
} from "../src/authorities/getty.js";
import { GETTY_FETCH_XML, GETTY_SEARCH_XML, GETTY_TGN_FETCH_XML } from "./fixtures.js";
import { MockHttpRequester, matchesContains, response } from "./helpers.js";

describe("Getty authorities", () => {
  it("parses ULAN fetch responses", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("vocab.getty.edu/sparql.xml"),
        response: response(200, GETTY_FETCH_XML)
      }
    ]);

    const authority = new GettyULANAuthority(http);
    const result = await authority.fetch("http://vocab.getty.edu/ulan/500447664");

    expect(result).toEqual({
      id: "http://vocab.getty.edu/ulan/500447664",
      label: "Palmer, Potter",
      qualified_label: "Palmer, Potter (American businessman, 1826-1902)",
      hint: "American businessman, 1826-1902",
      variants: ["Potter Palmer", "P. Palmer"],
      related: {}
    });
  });

  it("normalizes TGN hints", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("vocab.getty.edu/sparql.xml"),
        response: response(200, GETTY_TGN_FETCH_XML)
      }
    ]);

    const authority = new GettyTGNAuthority(http);
    const result = await authority.fetch("http://vocab.getty.edu/tgn/2236134");

    expect(result.hint).toBe("Cook, Illinois, United States");
    expect(result.qualified_label).toBe("Chicago River (Cook, Illinois, United States)");
  });

  it("delegates getty fetches and throws clear errors for unknown subauthorities", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("vocab.getty.edu/sparql.xml"),
        response: response(200, GETTY_FETCH_XML)
      }
    ]);

    const ulan = new GettyULANAuthority(http);
    const aat = new GettyAATAuthority(http);

    const resolver = (id: string) => {
      if (ulan.canResolve(id)) return ulan;
      if (aat.canResolve(id)) return aat;
      return undefined;
    };

    const getty = new GettyAuthority(resolver, http);

    const delegated = await getty.fetch("http://vocab.getty.edu/ulan/500447664");
    expect(delegated.label).toBe("Palmer, Potter");

    await expect(getty.fetch("http://vocab.getty.edu/unknown/123")).rejects.toMatchObject({
      message: "Cannot determine subauthority for http://vocab.getty.edu/unknown/123"
    });
  });

  it("parses generic getty search results", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("vocab.getty.edu/sparql.xml"),
        response: response(200, GETTY_SEARCH_XML)
      }
    ]);

    const getty = new GettyAuthority(() => undefined, http);
    const result = await getty.search("modern");

    expect(result).toEqual([
      {
        id: "http://vocab.getty.edu/ulan/500311625",
        label: "Museum of Modern Art",
        hint: "Union List of Artist Names"
      }
    ]);
  });
});
