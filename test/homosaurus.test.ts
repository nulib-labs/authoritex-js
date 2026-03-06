import { describe, expect, it } from "vitest";
import { HomosaurusAuthority } from "../src/authorities/homosaurus.js";
import { NotFoundError } from "../src/errors.js";
import { HOMOSAURUS_FETCH_JSON, HOMOSAURUS_SEARCH_JSON } from "./fixtures.js";
import { MockHttpRequester, matchesContains, response } from "./helpers.js";

describe("HomosaurusAuthority", () => {
  it("parses fetch and search responses", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://api.homosaurus.org/v3/homoit0002336.json"),
        response: response(200, HOMOSAURUS_FETCH_JSON)
      },
      {
        match: matchesContains("https://api.homosaurus.org/search/v3.jsonld"),
        response: response(200, HOMOSAURUS_SEARCH_JSON)
      }
    ]);

    const authority = new HomosaurusAuthority(http);

    const fetched = await authority.fetch("https://homosaurus.org/v3/homoit0002336");
    expect(fetched).toEqual({
      id: "https://homosaurus.org/v3/homoit0002336",
      label: "Adopted LGBTQ+ people",
      qualified_label: "Adopted LGBTQ+ people",
      hint: null,
      variants: ["Adopted people (LGBTQ)", "LGBTQ+ adopted people"],
      related: {}
    });

    const searched = await authority.search("adop");
    expect(searched).toEqual([
      {
        id: "https://homosaurus.org/v3/homoit0002336",
        label: "Adopted LGBTQ+ people",
        hint: null
      }
    ]);
  });

  it("maps homosaurus 500 fetch responses to 404", async () => {
    const http = new MockHttpRequester([
      {
        match: matchesContains("https://api.homosaurus.org/v3/not-a-real-thing.json"),
        response: response(500, '{"status":500,"error":"Internal Server Error"}')
      }
    ]);

    const authority = new HomosaurusAuthority(http);

    await expect(authority.fetch("https://homosaurus.org/v3/not-a-real-thing")).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});
