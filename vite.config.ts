import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

const ALLOWED_PROXY_HOSTS = new Set([
  "id.loc.gov",
  "fast.oclc.org",
  "vocab.getty.edu",
  "api.homosaurus.org",
  "api.geonames.org",
  "sws.geonames.org"
]);

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade"
]);

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function isAllowedTarget(url: URL): boolean {
  return ["http:", "https:"].includes(url.protocol) && ALLOWED_PROXY_HOSTS.has(url.hostname);
}

function normalizeTarget(url: URL): URL {
  // Most authority endpoints expect HTTPS and may reject plain HTTP clients.
  if (url.protocol === "http:") {
    const upgraded = new URL(url.toString());
    upgraded.protocol = "https:";
    return upgraded;
  }

  return url;
}

function forwardRequest(target: URL, req: IncomingMessage, res: ServerResponse, redirectsLeft = 4): void {
  const normalizedTarget = normalizeTarget(target);
  const requester = normalizedTarget.protocol === "https:" ? httpsRequest : httpRequest;
  const upstream = requester(
    {
      protocol: normalizedTarget.protocol,
      hostname: normalizedTarget.hostname,
      port: normalizedTarget.port || undefined,
      path: `${normalizedTarget.pathname}${normalizedTarget.search}`,
      method: "GET",
      headers: {
        accept: firstHeaderValue(req.headers.accept) ?? "*/*",
        "accept-language": firstHeaderValue(req.headers["accept-language"]) ?? "en-US,en;q=0.9",
        "accept-encoding": firstHeaderValue(req.headers["accept-encoding"]) ?? "gzip, deflate, br",
        "user-agent":
          firstHeaderValue(req.headers["user-agent"]) ??
          "Mozilla/5.0 (compatible; AuthoritexDevProxy/1.0)"
      }
    },
    (upstreamRes) => {
      const status = upstreamRes.statusCode ?? 502;
      const locationHeader = firstHeaderValue(upstreamRes.headers.location);

      if (REDIRECT_STATUS_CODES.has(status) && locationHeader && redirectsLeft > 0) {
        upstreamRes.resume();
        const nextTarget = new URL(locationHeader, normalizedTarget);
        if (!isAllowedTarget(nextTarget)) {
          res.statusCode = 403;
          res.end("Redirect target not allowed.");
          return;
        }
        forwardRequest(nextTarget, req, res, redirectsLeft - 1);
        return;
      }

      res.statusCode = status;
      for (const [header, value] of Object.entries(upstreamRes.headers)) {
        if (!value || HOP_BY_HOP_HEADERS.has(header.toLowerCase())) {
          continue;
        }
        res.setHeader(header, value);
      }
      upstreamRes.pipe(res);
    }
  );

  upstream.on("error", (error) => {
    res.statusCode = 502;
    res.end(`Proxy request failed: ${error.message}`);
  });

  upstream.end();
}

function proxyAuthorityRequest(req: IncomingMessage, res: ServerResponse): void {
  const origin = `http://${req.headers.host ?? "127.0.0.1"}`;
  const requestUrl = new URL(req.url ?? "/", origin);
  const targetRaw = requestUrl.searchParams.get("url");

  if (!targetRaw) {
    res.statusCode = 400;
    res.end("Missing url query parameter.");
    return;
  }

  let target: URL;
  try {
    target = new URL(targetRaw);
  } catch {
    res.statusCode = 400;
    res.end("Invalid proxy url.");
    return;
  }

  if (!isAllowedTarget(target)) {
    res.statusCode = 403;
    res.end("Proxy target not allowed.");
    return;
  }

  forwardRequest(target, req, res);
}

function authoritexProxyPlugin() {
  return {
    name: "authoritex-proxy",
    configureServer(server: { middlewares: { use: (path: string, handler: (req: IncomingMessage, res: ServerResponse) => void) => void } }) {
      server.middlewares.use("/__authoritex_proxy", proxyAuthorityRequest);
    },
    configurePreviewServer(server: {
      middlewares: { use: (path: string, handler: (req: IncomingMessage, res: ServerResponse) => void) => void };
    }) {
      server.middlewares.use("/__authoritex_proxy", proxyAuthorityRequest);
    }
  };
}

export default defineConfig({
  plugins: [react(), authoritexProxyPlugin()],
  root: "dev",
  server: {
    host: "127.0.0.1",
    port: 3003
  }
});
