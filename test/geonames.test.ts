import { describe, expect, it } from "vitest";
import { GeoNamesAuthority } from "../src/authorities/geonames.js";
import { NotFoundError } from "../src/errors.js";
import {
  GEONAMES_ERROR_JSON,
  GEONAMES_FETCH_JSON,
  GEONAMES_INVALID_PARAMETER_JSON,
  GEONAMES_SEARCH_JSON
} from "./fixtures.js";
import { MockHttpRequester, response } from "./helpers.js";

describe("GeoNamesAuthority", () => {
  it("parses fetch and search responses", async () => {
    const http = new MockHttpRequester([
      {
        match: (url, options) =>
          url === "http://api.geonames.org/getJSON" && options.params?.geonameId === "4299276",
        response: response(200, GEONAMES_FETCH_JSON)
      },
      {
        match: (url, options) =>
          url === "http://api.geonames.org/searchJSON" && options.params?.q === "Kentucky",
        response: response(200, GEONAMES_SEARCH_JSON)
      }
    ]);

    const authority = new GeoNamesAuthority("tester", http);

    const fetched = await authority.fetch("https://sws.geonames.org/4299276/");
    expect(fetched).toEqual({
      id: "https://sws.geonames.org/4299276/",
      label: "Louisville",
      qualified_label: "Louisville, Kentucky, United States",
      hint: "Kentucky, United States",
      variants: [],
      related: {}
    });

    const searched = await authority.search("Kentucky");
    expect(searched[0]).toEqual({
      id: "https://sws.geonames.org/4299276/",
      label: "Louisville",
      hint: "Kentucky, United States"
    });
  });

  it("validates URI format", async () => {
    const authority = new GeoNamesAuthority("tester", new MockHttpRequester([]));
    await expect(authority.fetch("https://sws.geonames.org/4299276")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("parses geonames error payloads", async () => {
    const http = new MockHttpRequester([
      {
        match: (url, options) =>
          url === "http://api.geonames.org/getJSON" && options.params?.geonameId === "wrong",
        response: response(200, GEONAMES_INVALID_PARAMETER_JSON)
      },
      {
        match: (url) => url === "http://api.geonames.org/searchJSON",
        response: response(500, GEONAMES_ERROR_JSON)
      }
    ]);

    const authority = new GeoNamesAuthority("tester", http);

    await expect(authority.fetch("https://sws.geonames.org/wrong/")).rejects.toMatchObject({
      message: 'invalid parameter (14). For input string: "wrong"'
    });

    await expect(authority.search("Authority Down")).rejects.toMatchObject({
      message: "Status 500: server overloaded exception (22). Internal Server Error."
    });
  });
});
