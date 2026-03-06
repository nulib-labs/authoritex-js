import { describe, expect, it } from "vitest";
import { normalizeRecord, normalizeSearchResult, parseJson } from "../src/utils.js";
import { captureAll, captureFirst, decodeXml, stripTags } from "../src/xml.js";

describe("utils", () => {
  it("parses JSON payloads", () => {
    expect(parseJson('{"ok":true,"count":2}')).toEqual({ ok: true, count: 2 });
  });

  it("normalizes records with missing fields and empty hints", () => {
    expect(
      normalizeRecord({
        label: "Primary label",
        hint: ""
      })
    ).toEqual({
      id: "",
      label: "Primary label",
      qualified_label: "Primary label",
      hint: null,
      variants: [],
      related: {}
    });
  });

  it("preserves explicit qualified labels and non-empty hints", () => {
    expect(
      normalizeRecord({
        id: "https://example.com/record/1",
        label: "Primary label",
        qualified_label: "Qualified label",
        hint: "Scope note",
        variants: ["Variant"],
        related: { replaces: "old-id" }
      })
    ).toEqual({
      id: "https://example.com/record/1",
      label: "Primary label",
      qualified_label: "Qualified label",
      hint: "Scope note",
      variants: ["Variant"],
      related: { replaces: "old-id" }
    });
  });

  it("uses an explicit qualified label even when the base label is missing", () => {
    expect(
      normalizeRecord({
        qualified_label: "Qualified only",
        hint: null
      })
    ).toEqual({
      id: "",
      label: "",
      qualified_label: "Qualified only",
      hint: null,
      variants: [],
      related: {}
    });
  });

  it("falls back to empty strings when both record labels are missing", () => {
    expect(normalizeRecord({})).toEqual({
      id: "",
      label: "",
      qualified_label: "",
      hint: null,
      variants: [],
      related: {}
    });
  });

  it("normalizes search results with missing fields", () => {
    expect(
      normalizeSearchResult({
        hint: undefined
      })
    ).toEqual({
      id: "",
      label: "",
      hint: null
    });
  });

  it("keeps non-empty search result hints", () => {
    expect(
      normalizeSearchResult({
        id: "https://example.com/result/1",
        label: "Result label",
        hint: "Context"
      })
    ).toEqual({
      id: "https://example.com/result/1",
      label: "Result label",
      hint: "Context"
    });
  });
});

describe("xml", () => {
  it("decodes named and numeric XML entities", () => {
    expect(decodeXml("&lt;tag&gt;Tom &amp; Jerry&#33;&lt;/tag&gt;")).toBe("<tag>Tom & Jerry!</tag>");
  });

  it("strips tags and decodes entities", () => {
    expect(stripTags("  <p>Alpha &amp; <strong>Beta</strong></p>  ")).toBe("Alpha & Beta");
  });

  it("returns null when captureFirst does not match", () => {
    expect(captureFirst("<label>Alpha</label>", /<title>([\s\S]*?)<\/title>/)).toBeNull();
  });

  it("returns an empty string when captureFirst matches without a capture group", () => {
    expect(captureFirst("<label>Alpha</label>", /<label>Alpha<\/label>/)).toBe("");
  });

  it("captures all matching groups and strips empty results", () => {
    expect(
      captureAll(
        "<item><value>Alpha</value></item><item><value><b>Beta</b></value></item><item><value> </value></item>",
        /<value>([\s\S]*?)<\/value>/g
      )
    ).toEqual(["Alpha", "Beta"]);
  });

  it("returns an empty array when matches have no capture group", () => {
    expect(captureAll("<item>Alpha</item><item>Beta</item>", /<item>[\s\S]*?<\/item>/g)).toEqual([]);
  });
});
