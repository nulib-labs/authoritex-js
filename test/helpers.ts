import type { HttpRequestOptions, HttpRequester, HttpResponse } from "../src/types.js";

type Matcher = (url: string, options: HttpRequestOptions) => boolean;

type Route = {
  match: Matcher;
  response: HttpResponse | (() => HttpResponse);
};

export class MockHttpRequester implements HttpRequester {
  private readonly routes: Route[];

  constructor(routes: Route[]) {
    this.routes = routes;
  }

  async get(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse> {
    const route = this.routes.find((candidate) => candidate.match(url, options));
    if (!route) {
      throw new Error(`No route for ${url}`);
    }

    return typeof route.response === "function" ? route.response() : route.response;
  }
}

export function response(status: number, body: string, headers: Record<string, string> = {}, url = ""): HttpResponse {
  return {
    status,
    body,
    headers: new Headers(headers),
    url
  };
}

export function matchesUrl(expected: string): Matcher {
  return (url) => url === expected;
}

export function matchesContains(expected: string): Matcher {
  return (url) => url.includes(expected);
}
