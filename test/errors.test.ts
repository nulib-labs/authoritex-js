import { describe, expect, it } from "vitest";
import { BadResponseError } from "../src/errors.js";

describe("BadResponseError", () => {
  it("uses the default message and stores the response payload", () => {
    const response = { status: 500, body: "broken" };
    const error = new BadResponseError(response);

    expect(error.name).toBe("BadResponseError");
    expect(error.message).toBe("Bad authority response");
    expect(error.response).toBe(response);
  });

  it("accepts a custom message", () => {
    const error = new BadResponseError("<xml />", "Invalid XML payload");

    expect(error.message).toBe("Invalid XML payload");
    expect(error.response).toBe("<xml />");
  });
});
