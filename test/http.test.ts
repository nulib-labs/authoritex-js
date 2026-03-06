import { afterEach, describe, expect, it, vi } from "vitest";
import { NetworkError } from "../src/errors.js";
import { FetchHttpRequester } from "../src/http.js";

type BrowserWindow = Window & typeof globalThis;

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;

function installBrowserWindow(): void {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { document: {} } as BrowserWindow
  });
}

function restoreWindow(): void {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
    return;
  }

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow
  });
}

afterEach(() => {
  restoreWindow();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("FetchHttpRequester", () => {
  it("builds query strings, defaults redirect follow, and adds a user-agent outside browsers", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("ok", {
        status: 200,
        headers: {
          "content-type": "text/plain"
        }
      })
    );
    const requester = new FetchHttpRequester(fetchImpl, "AuthoritexJS/Test");

    const response = await requester.get("https://example.com/search", {
      params: {
        q: "term",
        max: 0,
        exact: false,
        skip: null,
        missing: undefined
      }
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [target, init] = fetchImpl.mock.calls[0] ?? [];
    expect(target).toBe("https://example.com/search?q=term&max=0&exact=false");
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("follow");
    expect(init?.headers).toBeInstanceOf(Headers);
    expect((init?.headers as Headers).get("user-agent")).toBe("AuthoritexJS/Test");

    expect(response.status).toBe(200);
    expect(response.body).toBe("ok");
    expect(response.url).toBe("https://example.com/search?q=term&max=0&exact=false");
    expect(response.headers.get("content-type")).toBe("text/plain");
  });

  it("preserves explicit headers and redirect mode outside browsers", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      status: 202,
      headers: new Headers({
        "x-test": "1"
      }),
      url: "https://example.com/final",
      text: async () => "accepted"
    } as Response);
    const requester = new FetchHttpRequester(fetchImpl);

    const response = await requester.get("https://example.com/items", {
      headers: {
        "user-agent": "CustomAgent/1.0",
        accept: "application/json"
      },
      params: {},
      redirect: "manual"
    });

    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect(init?.redirect).toBe("manual");
    expect((init?.headers as Headers).get("user-agent")).toBe("CustomAgent/1.0");
    expect((init?.headers as Headers).get("accept")).toBe("application/json");
    expect(response.url).toBe("https://example.com/final");
  });

  it("does not inject a user-agent in browser runtimes", async () => {
    installBrowserWindow();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("browser", {
        status: 200
      })
    );
    const requester = new FetchHttpRequester(fetchImpl);

    await requester.get("https://example.com/browser", {
      headers: {
        accept: "application/json"
      }
    });

    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect((init?.headers as Headers).get("accept")).toBe("application/json");
    expect((init?.headers as Headers).has("user-agent")).toBe(false);
  });

  it("uses global fetch when no implementation is provided", async () => {
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("global", {
        status: 200
      })
    );
    globalThis.fetch = fetchSpy;

    const requester = new FetchHttpRequester();

    await requester.get("https://example.com/global");

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://example.com/global",
      expect.objectContaining({
        method: "GET",
        redirect: "follow"
      })
    );
  });

  it("wraps fetch failures as NetworkError", async () => {
    const cause = new Error("socket hang up");
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(cause);
    const requester = new FetchHttpRequester(fetchImpl);

    await expect(requester.get("https://example.com/fail")).rejects.toEqual(
      expect.objectContaining({
        name: "NetworkError",
        message: "fetch failed",
        cause
      })
    );
    await expect(requester.get("https://example.com/fail")).rejects.toBeInstanceOf(NetworkError);
  });
});
