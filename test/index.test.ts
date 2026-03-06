import { afterEach, describe, expect, it, vi } from "vitest";
import * as authoritex from "../src/index.js";
import type { Authority, AuthorityInfo, AuthorityRecord, SearchResult } from "../src/types.js";

function makeAuthority(params: {
  code?: string;
  description?: string;
  id?: string;
  record?: AuthorityRecord;
  results?: SearchResult[];
}) {
  const code = params.code ?? "stub";
  const description = params.description ?? "Stub authority";
  const id = params.id ?? "https://example.com/authority/1";
  const record =
    params.record ??
    ({
      id,
      label: "Stub label",
      qualified_label: "Stub label",
      hint: null,
      variants: [],
      related: {}
    } satisfies AuthorityRecord);
  const results =
    params.results ??
    ([{ id, label: "Stub label", hint: null }] satisfies SearchResult[]);

  const fetch = vi.fn(async () => record);
  const search = vi.fn(async (_query: string, _maxResults?: number) => results);

  const authority: Authority = {
    canResolve: (candidate) => candidate === id,
    code: () => code,
    description: () => description,
    fetch,
    search
  };

  return { authority, fetch, search, record, results, id, code, description };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("index module helpers", () => {
  it("resolves known authorities from the default client list", () => {
    const client = new authoritex.AuthoritexClient();

    const resolved = client.authorityFor("http://id.loc.gov/authorities/names/n79021164");

    expect(resolved?.code).toBe("lcnaf");
    expect(resolved?.description).toBe("Library of Congress Name Authority File");
    expect(client.authorityFor("https://example.com/unknown")).toBeUndefined();
  });

  it("routes generic Getty fetches through the matching subauthority", async () => {
    const client = new authoritex.AuthoritexClient();
    const genericGetty = client.authorities().find(({ code }) => code === "getty")?.authority;
    const aat = client.authorities().find(({ code }) => code === "aat")?.authority;
    const record: AuthorityRecord = {
      id: "http://vocab.getty.edu/aat/300011914",
      label: "etching",
      qualified_label: "etching",
      hint: null,
      variants: [],
      related: {}
    };

    expect(genericGetty).toBeDefined();
    expect(aat).toBeDefined();

    const fetchSpy = vi.spyOn(aat!, "fetch").mockResolvedValue(record);

    await expect(genericGetty!.fetch("aat:300011914")).resolves.toEqual(record);
    expect(fetchSpy).toHaveBeenCalledWith("aat:300011914");
  });

  it("returns the fetched record when redirect is requested without a replacement id", async () => {
    const fixture = makeAuthority({});
    const client = new authoritex.AuthoritexClient({ authorities: [fixture.authority] });

    await expect(client.fetch(fixture.id, { redirect: true })).resolves.toEqual(fixture.record);
    expect(fixture.fetch).toHaveBeenCalledWith(fixture.id);
  });

  it("delegates search calls with and without maxResults", async () => {
    const fixture = makeAuthority({
      code: "searchable",
      results: [{ id: "https://example.com/result/1", label: "Result", hint: "Hint" }]
    });
    const client = new authoritex.AuthoritexClient({ authorities: [fixture.authority] });

    await expect(client.search("searchable", "query")).resolves.toEqual(fixture.results);
    await expect(client.search("searchable", "query", 5)).resolves.toEqual(fixture.results);

    expect(fixture.search).toHaveBeenNthCalledWith(1, "query");
    expect(fixture.search).toHaveBeenNthCalledWith(2, "query", 5);
  });

  it("delegates top-level helpers to the default client", async () => {
    const fixture = makeAuthority({});
    const info = {
      authority: fixture.authority,
      code: fixture.code,
      description: fixture.description
    } satisfies AuthorityInfo;

    vi.spyOn(authoritex.defaultClient, "authorities").mockReturnValue([info]);
    vi.spyOn(authoritex.defaultClient, "authorityFor").mockReturnValue(info);
    vi.spyOn(authoritex.defaultClient, "fetch").mockResolvedValue(fixture.record);
    vi.spyOn(authoritex.defaultClient, "search").mockResolvedValue(fixture.results);

    expect(authoritex.authorities()).toEqual([info]);
    expect(authoritex.authorityFor(fixture.id)).toEqual(info);
    await expect(authoritex.fetch(fixture.id, { redirect: true })).resolves.toEqual(fixture.record);
    await expect(authoritex.search(fixture.code, "query", 7)).resolves.toEqual(fixture.results);
  });
});
