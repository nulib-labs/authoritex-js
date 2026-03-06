import { NetworkError } from "./errors.js";
import type { HttpRequestOptions, HttpRequester, HttpResponse } from "./types.js";

const DEFAULT_USER_AGENT =
  "AuthoritexJS/0.1.0 (https://github.com/nulib-labs/authoritex-js)";

function toUrl(url: string, params?: HttpRequestOptions["params"]): string {
  if (!params || Object.keys(params).length === 0) {
    return url;
  }

  const target = new URL(url);

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }

    target.searchParams.set(key, String(value));
  }

  return target.toString();
}

export class FetchHttpRequester implements HttpRequester {
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly isBrowserRuntime: boolean;

  constructor(fetchImpl?: typeof fetch, userAgent: string = DEFAULT_USER_AGENT) {
    this.fetchImpl = fetchImpl ?? globalThis.fetch;
    this.userAgent = userAgent;
    this.isBrowserRuntime = typeof window !== "undefined" && typeof window.document !== "undefined";
  }

  async get(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse> {
    const headers = new Headers(options.headers);

    if (!this.isBrowserRuntime && !headers.has("user-agent")) {
      headers.set("user-agent", this.userAgent);
    }

    const target = toUrl(url, options.params);

    try {
      const response = await this.fetchImpl(target, {
        method: "GET",
        headers,
        redirect: options.redirect ?? "follow"
      });

      const body = await response.text();

      return {
        status: response.status,
        body,
        headers: response.headers,
        url: response.url || target
      };
    } catch (error) {
      throw new NetworkError("fetch failed", { cause: error });
    }
  }
}
