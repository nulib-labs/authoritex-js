import { describe, expect, it } from "vitest";
import { AuthoritexClient, MockAuthority } from "../src/index.js";
const record = {
  id: "placeholder:1",
  label: "Placeholder term",
  qualified_label: "Placeholder term",
  hint: null,
  variants: [],
  related: {}
};

describe("MockAuthority", () => {
  it("can be used directly in custom clients without an HTTP requester", async () => {
    const mock = new MockAuthority([record], {
      code: "placeholder",
      description: "Placeholder authority",
      canResolve: (id) => id.startsWith("placeholder:")
    });
    const client = new AuthoritexClient({ authorities: [mock] });

    expect(mock.code()).toBe("placeholder");
    expect(mock.description()).toBe("Placeholder authority");
    expect(client.authorityFor("placeholder:1")).toMatchObject({
      code: "placeholder",
      description: "Placeholder authority"
    });
    await expect(client.fetch("placeholder:1")).resolves.toEqual(record);
  });

  it("normalizes records and search results", async () => {
    const mock = new MockAuthority();
    mock.setData([{ id: "mock:1", label: "Mock term" }]);

    await expect(mock.fetch("mock:1")).resolves.toEqual({
      id: "mock:1",
      label: "Mock term",
      qualified_label: "Mock term",
      hint: null,
      variants: [],
      related: {}
    });
    await expect(mock.search("Mock")).resolves.toEqual([
      {
        id: "mock:1",
        label: "Mock term",
        hint: null
      }
    ]);
    await expect(mock.search("__authoritex_mock_no_results__")).resolves.toEqual([]);
    await expect(mock.search("__authoritex_mock_error__")).rejects.toThrow("500");
  });

  it("preserves optional mock record metadata", async () => {
    const mock = new MockAuthority([
      {
        id: "mock:2",
        label: "Detailed term",
        qualified_label: "Detailed term (Example)",
        hint: "Example hint",
        variants: ["Alternate term"],
        related: {
          replaced_by: "mock:3"
        }
      }
    ]);

    await expect(mock.fetch("mock:2")).resolves.toEqual({
      id: "mock:2",
      label: "Detailed term",
      qualified_label: "Detailed term (Example)",
      hint: "Example hint",
      variants: ["Alternate term"],
      related: {
        replaced_by: "mock:3"
      }
    });
    await expect(mock.search("Detailed")).resolves.toEqual([
      {
        id: "mock:2",
        label: "Detailed term",
        hint: "Example hint"
      }
    ]);
  });
});
