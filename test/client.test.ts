import { describe, expect, it } from "vitest";
import { AuthoritexClient, UnknownAuthorityError } from "../src/index.js";
import type { Authority } from "../src/types.js";

describe("AuthoritexClient", () => {
  it("returns configured authorities metadata", () => {
    const client = new AuthoritexClient();

    expect(
      client.authorities().map(({ code, description }) => [code, description])
    ).toEqual([
      ["fast-corporate-name", "Faceted Application of Subject Terminology -- Corporate Name"],
      ["fast-event-name", "Faceted Application of Subject Terminology -- Event Name"],
      ["fast-form", "Faceted Application of Subject Terminology -- Form/Genre"],
      ["fast-geographic", "Faceted Application of Subject Terminology -- Geographic"],
      ["fast-personal", "Faceted Application of Subject Terminology -- Personal"],
      ["fast-topical", "Faceted Application of Subject Terminology -- Topical"],
      ["fast-uniform-title", "Faceted Application of Subject Terminology -- Uniform Title"],
      ["fast", "Faceted Application of Subject Terminology"],
      ["geonames", "GeoNames geographical database"],
      ["aat", "Getty Art & Architecture Thesaurus (AAT)"],
      ["tgn", "Getty Thesaurus of Geographic Names (TGN)"],
      ["ulan", "Getty Union List of Artist Names (ULAN)"],
      ["getty", "Getty Vocabularies"],
      ["homosaurus", "Homosaurus International LGBTQ+ Linked Data Vocabulary"],
      ["lcgft", "Library of Congress Genre/Form Terms"],
      ["lclang", "Library of Congress MARC List for Languages"],
      ["lcnaf", "Library of Congress Name Authority File"],
      ["lcsh", "Library of Congress Subject Headings"],
      ["loc", "Library of Congress Linked Data"]
    ]);
  });

  it("throws unknown authority errors for missing authority codes and ids", async () => {
    const client = new AuthoritexClient({ authorities: [] });

    await expect(client.search("missing", "query")).rejects.toBeInstanceOf(UnknownAuthorityError);
    await expect(client.fetch("missing:id")).rejects.toBeInstanceOf(UnknownAuthorityError);
  });

  it("supports optional redirect behavior", async () => {
    const oldId = "http://id.loc.gov/authorities/subjects/sh87003768";
    const newId = "http://id.loc.gov/authorities/names/n2017065815";

    const oldAuthority: Authority = {
      canResolve: (id) => id === oldId,
      code: () => "old",
      description: () => "old authority",
      fetch: async () => ({
        id: oldId,
        label: "Gaṇeśa (Hindu deity)",
        qualified_label: "Gaṇeśa (Hindu deity)",
        hint: null,
        variants: ["Gaṇeśa (Hindu deity)"],
        related: {
          replaced_by: newId
        }
      }),
      search: async () => []
    };

    const newAuthority: Authority = {
      canResolve: (id) => id === newId,
      code: () => "new",
      description: () => "new authority",
      fetch: async () => ({
        id: newId,
        label: "Gaṇeśa (Hindu deity)",
        qualified_label: "Gaṇeśa (Hindu deity)",
        hint: null,
        variants: ["Gaṇeśa (Hindu deity)"],
        related: {}
      }),
      search: async () => []
    };

    const client = new AuthoritexClient({ authorities: [oldAuthority, newAuthority] });

    const withoutRedirect = await client.fetch(oldId);
    expect(withoutRedirect.id).toBe(oldId);
    expect(withoutRedirect.related.replaced_by).toBe(newId);

    const withRedirect = await client.fetch(oldId, { redirect: true });
    expect(withRedirect.id).toBe(newId);
    expect(withRedirect.related.replaces).toBe(oldId);
  });
});
