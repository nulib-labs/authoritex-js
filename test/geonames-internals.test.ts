import { afterEach, describe, expect, it } from "vitest";
import { GeoNamesAuthority } from "../src/authorities/geonames.js";
import { AuthorityServiceError, BadResponseError, NotFoundError } from "../src/errors.js";
import type { AuthorityRecord } from "../src/types.js";
import { MockHttpRequester, response } from "./helpers.js";

type GeoNamesInternals = {
  parseFetchResult(response: string | Record<string, unknown>): AuthorityRecord;
  parseGeonamesError(error: string | Record<string, unknown>, status: number): Error;
  parseGeonamesUri(uri: string): string | null;
  parseHint(response: Record<string, unknown>): string | null;
  errorDescription(code: string): string;
  username(): string | undefined;
};

const originalGeonamesUsername = process.env.GEONAMES_USERNAME;

afterEach(() => {
  process.env.GEONAMES_USERNAME = originalGeonamesUsername;
});

describe("GeoNamesAuthority internals", () => {
  it("uses configured or environment usernames and validates GeoNames URIs", async () => {
    const configured = new GeoNamesAuthority("configured-user", new MockHttpRequester([]));
    const rawConfigured = configured as unknown as GeoNamesInternals;

    process.env.GEONAMES_USERNAME = "env-user";
    const envBackedHttp = new MockHttpRequester([
      {
        match: (url, options) =>
          url === "http://api.geonames.org/searchJSON" &&
          options.params?.q === "mixed" &&
          options.params?.username === "env-user",
        response: response(
          200,
          JSON.stringify({
            geonames: [
              { geonameId: 1, name: "Country", fcode: "PCLI", countryName: "Freedonia" },
              { geonameId: 2, name: "Region", fcode: "ADM1", countryName: "Freedonia" },
              { geonameId: 3, fcode: "PPLA2" }
            ]
          })
        )
      },
      {
        match: (url, options) =>
          url === "http://api.geonames.org/searchJSON" &&
          options.params?.q === "empty" &&
          options.params?.username === "env-user",
        response: response(200, JSON.stringify({}))
      },
      {
        match: (url, options) =>
          url === "http://api.geonames.org/searchJSON" &&
          options.params?.q === "broken" &&
          options.params?.username === "env-user",
        response: response(200, "{not-json}")
      }
    ]);
    const envBacked = new GeoNamesAuthority(undefined, envBackedHttp);
    const rawEnvBacked = envBacked as unknown as GeoNamesInternals;

    expect(configured.canResolve("https://sws.geonames.org/123/")).toBe(true);
    expect(configured.canResolve("https://example.com/123/")).toBe(false);
    expect(rawConfigured.username()).toBe("configured-user");

    expect(rawEnvBacked.username()).toBe("env-user");
    expect(rawEnvBacked.parseGeonamesUri("https://sws.geonames.org/123/")).toBe("123");
    expect(rawEnvBacked.parseGeonamesUri("https://sws.geonames.org/123")).toBeNull();
    expect(rawEnvBacked.parseGeonamesUri("https://example.com/123/")).toBeNull();

    await expect(envBacked.search("mixed")).resolves.toEqual([
      {
        id: "https://sws.geonames.org/1/",
        label: "Country",
        hint: null
      },
      {
        id: "https://sws.geonames.org/2/",
        label: "Region",
        hint: "Freedonia"
      },
      {
        id: "https://sws.geonames.org/3/",
        label: "",
        hint: null
      }
    ]);
    await expect(envBacked.search("empty")).resolves.toEqual([]);
    await expect(envBacked.search("broken")).rejects.toBeInstanceOf(BadResponseError);
  });

  it("routes non-200 fetch responses through GeoNames error parsing", async () => {
    const http = new MockHttpRequester([
      {
        match: (url, options) =>
          url === "http://api.geonames.org/getJSON" && options.params?.geonameId === "500",
        response: response(
          500,
          JSON.stringify({
            status: {
              value: 22,
              message: "Internal Server Error."
            }
          })
        )
      }
    ]);
    const authority = new GeoNamesAuthority("tester", http);

    await expect(authority.fetch("https://sws.geonames.org/500/")).rejects.toBeInstanceOf(AuthorityServiceError);
  });

  it("parses fetch payloads across success and failure variants", () => {
    const authority = new GeoNamesAuthority("tester", new MockHttpRequester([]));
    const raw = authority as unknown as GeoNamesInternals;

    expect(
      raw.parseFetchResult({
        geonameId: 10,
        name: "Freedonia",
        fcode: "PCLI",
        countryName: "Freedonia"
      })
    ).toEqual({
      id: "https://sws.geonames.org/10/",
      label: "Freedonia",
      qualified_label: "Freedonia",
      hint: null,
      variants: [],
      related: {}
    });

    expect(
      raw.parseFetchResult({
        geonameId: 11,
        name: "Northern Area",
        fcode: "RGN",
        countryName: "Freedonia"
      })
    ).toMatchObject({
      hint: "Freedonia",
      qualified_label: "Northern Area, Freedonia"
    });

    expect(() => raw.parseFetchResult("{not-json}")).toThrow(BadResponseError);
    expect(() => raw.parseFetchResult({ status: {} })).toThrow(AuthorityServiceError);
    expect(() => raw.parseFetchResult({ geonameId: 12 })).toThrow(BadResponseError);
  });

  it("parses GeoNames error payloads across fallback branches", () => {
    const authority = new GeoNamesAuthority("tester", new MockHttpRequester([]));
    const raw = authority as unknown as GeoNamesInternals;

    expect(raw.parseHint({ fcode: "PCLI", countryName: "Freedonia" })).toBeNull();
    expect(raw.parseHint({ fcode: "ADM1", countryName: "Freedonia" })).toBe("Freedonia");
    expect(raw.parseHint({ fcode: "ADM1" })).toBeNull();
    expect(raw.parseHint({})).toBeNull();
    expect(raw.parseHint({ fcode: "PPLA2" })).toBeNull();
    expect(raw.errorDescription("999")).toBe("unknown error");

    expect(raw.parseGeonamesError("{not-json}", 500)).toBeInstanceOf(BadResponseError);
    expect(raw.parseGeonamesError({}, 500)).toBeInstanceOf(BadResponseError);
    expect(raw.parseGeonamesError({ status: { value: 11, message: "missing" } }, 404)).toBeInstanceOf(
      NotFoundError
    );

    const unknownError = raw.parseGeonamesError({ status: { value: 999 } }, 503);
    expect(unknownError).toBeInstanceOf(AuthorityServiceError);
    expect(unknownError.message).toContain("unknown error (999)");
  });
});
