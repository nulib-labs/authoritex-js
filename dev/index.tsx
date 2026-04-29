import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Database, Settings2, Trash2, X } from "lucide-react";
import {
  AuthoritexClient,
  AuthorityServiceError,
  BadResponseError,
  HttpStatusError,
  MemoryAuthoritexCache,
  NetworkError,
  NotFoundError,
  UnknownAuthorityError,
  type AuthorityRecord,
  type SearchResult
} from "../src/index.ts";
import "./index.css";

type Tone = "ok" | "warn" | "error";
type StatusMessage = {
  tone: Tone;
  text: string;
};

const SEARCH_DEBOUNCE_MS = 300;
const RESULT_LIMITS = [5, 15, 25, 50] as const;

function isLikelyUri(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function toRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

const proxyFetch: typeof fetch = (input, init) => {
  const targetUrl = toRequestUrl(input);
  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
    return fetch(input, init);
  }

  return fetch(`/__authoritex_proxy?url=${encodeURIComponent(targetUrl)}`, {
    method: "GET",
    headers: init?.headers
  });
};

const metadataClient = new AuthoritexClient({ fetchImpl: proxyFetch, cache: false });
const authorityRows = metadataClient.authorities();
const authorityCodes = authorityRows.map(({ code }) => code);

function authorityOptionLabel(authority: { code: string; description: string }): string {
  return `${authority.description} (${authority.code})`;
}

function describeError(error: unknown): StatusMessage {
  if (error instanceof UnknownAuthorityError) {
    return { tone: "error", text: error.message };
  }
  if (error instanceof NotFoundError) {
    return { tone: "warn", text: `Not found (${error.status}). Check the identifier.` };
  }
  if (error instanceof HttpStatusError) {
    return { tone: "error", text: `HTTP ${error.status}. Endpoint rejected the request.` };
  }
  if (error instanceof BadResponseError) {
    return { tone: "error", text: "Authority returned an unexpected response format." };
  }
  if (error instanceof AuthorityServiceError) {
    return { tone: "error", text: error.message };
  }
  if (error instanceof NetworkError) {
    return { tone: "error", text: "Network request failed." };
  }
  if (error instanceof Error) {
    return { tone: "error", text: error.message };
  }
  return { tone: "error", text: String(error) };
}

function copyToClipboard(value: string): void {
  if (!navigator.clipboard?.writeText) {
    return;
  }
  void navigator.clipboard.writeText(value);
}

function App() {
  const defaultCode = authorityCodes.includes("fast") ? "fast" : authorityCodes[0] ?? "";
  const lookupRequestIdRef = useRef(0);
  const cacheRef = useRef(new MemoryAuthoritexCache({ maxEntries: 1000 }));
  const [authorityCode, setAuthorityCode] = useState(defaultCode);
  const [authorityModalOpen, setAuthorityModalOpen] = useState(false);
  const [lookupValue, setLookupValue] = useState("");
  const [maxResults, setMaxResults] = useState<(typeof RESULT_LIMITS)[number]>(15);
  const [status, setStatus] = useState<StatusMessage>({ tone: "ok", text: "" });
  const [results, setResults] = useState<SearchResult[]>([]);
  const [redirect, setRedirect] = useState(true);
  const [cacheEnabled, setCacheEnabled] = useState(true);
  const [cacheClearedAt, setCacheClearedAt] = useState<string | null>(null);
  const [record, setRecord] = useState<AuthorityRecord | null>(null);
  const client = useMemo(
    () =>
      new AuthoritexClient({
        fetchImpl: proxyFetch,
        cache: cacheEnabled
          ? {
              store: cacheRef.current,
              fetchTtlMs: 24 * 60 * 60 * 1000,
              searchTtlMs: 5 * 60 * 1000
            }
          : false
      }),
    [cacheEnabled]
  );

  const selectedAuthority =
    authorityRows.find(({ code }) => code === authorityCode) ?? authorityRows[0];
  const selectedAuthorityDescription =
    selectedAuthority?.description ?? "Searchable authority description unavailable.";
  const selectedAuthorityLabel = selectedAuthority
    ? authorityOptionLabel(selectedAuthority)
    : authorityCode;
  const trimmedLookup = lookupValue.trim();
  const isUriMode = isLikelyUri(trimmedLookup);
  const resolvedInputAuthority = isUriMode ? metadataClient.authorityFor(trimmedLookup) : null;
  const resolvedInputAuthorityCode = resolvedInputAuthority?.code ?? "";
  const resolvedRecordAuthority = record ? metadataClient.authorityFor(record.id) : null;
  const canResetLookup =
    lookupValue.length > 0 || results.length > 0 || record !== null || status.text.length > 0;

  useEffect(() => {
    if (!authorityModalOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAuthorityModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [authorityModalOpen]);

  useEffect(() => {
    const requestId = lookupRequestIdRef.current + 1;
    lookupRequestIdRef.current = requestId;

    if (!trimmedLookup) {
      setResults([]);
      setRecord(null);
      setStatus({ tone: "ok", text: "" });
      return;
    }

    setResults([]);
    setRecord(null);
    setStatus({ tone: "ok", text: "" });

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        if (isUriMode) {
          setStatus({ tone: "ok", text: "Fetching record..." });

          try {
            const next = await client.fetch(trimmedLookup, { redirect });
            if (lookupRequestIdRef.current !== requestId) {
              return;
            }

            setRecord(next);
            setStatus({
              tone: "ok",
              text: resolvedInputAuthorityCode
                ? `Fetched record from ${resolvedInputAuthorityCode}.`
                : "Record fetched successfully."
            });
          } catch (error) {
            if (lookupRequestIdRef.current !== requestId) {
              return;
            }

            setRecord(null);
            setStatus(describeError(error));
          }

          return;
        }

        setStatus({ tone: "ok", text: "Searching..." });

        try {
          const items = await client.search(authorityCode, trimmedLookup, maxResults);
          if (lookupRequestIdRef.current !== requestId) {
            return;
          }

          setResults(items);
          setStatus({
            tone: "ok",
            text:
              items.length === 0
                ? `No matches returned from ${authorityCode}.`
                : `Found ${items.length} result(s) from ${authorityCode}.`
          });
        } catch (error) {
          if (lookupRequestIdRef.current !== requestId) {
            return;
          }

          setResults([]);
          setStatus(describeError(error));
        }
      })();
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [authorityCode, client, isUriMode, maxResults, redirect, resolvedInputAuthorityCode, trimmedLookup]);

  function resetLookup() {
    setLookupValue("");
    setResults([]);
    setRecord(null);
    setStatus({ tone: "ok", text: "" });
  }

  function openRecord(id: string) {
    setLookupValue(id);
  }

  function chooseAuthority(code: string) {
    setAuthorityCode(code);
    setAuthorityModalOpen(false);
  }

  async function clearCache() {
    const cleared = await client.clearCache();
    const clearedAt = new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit"
    });
    setCacheClearedAt(clearedAt);
    setStatus({
      tone: cleared ? "ok" : "warn",
      text: cleared ? `Memory cache cleared at ${clearedAt}.` : "Memory cache is disabled."
    });
  }

  return (
    <div className="workbench">
      <header className="masthead">
        <div className="masthead-copy">
          <p className="tag">AuthoritexJS metadata lab</p>
          <h1>Authority workbench</h1>
          <p className="lead">
            Search a controlled vocabulary or paste a known URI to inspect the normalized record through the local
            proxy-backed workbench.
          </p>
        </div>

        <div className="masthead-stats">
          <div className="stat-card">
            <span className="stat-label">Authorities loaded</span>
            <strong>{authorityRows.length}</strong>
            <span>FAST, LOC, GeoNames, Homosaurus, and more in one place.</span>
          </div>

          <div className="stat-card stat-card-active">
            <span className="stat-label">Search authority</span>
            <strong className="authority-stat-name">{selectedAuthorityLabel}</strong>
            <span>{selectedAuthorityDescription}</span>
          </div>
        </div>
      </header>

      <main className="content-grid">
        <section className="panel panel-search">
          <div className="panel-header">
            <div>
              <h2>Lookup</h2>
              <p className="muted">Type terms to search or paste a known authority URI to open the record.</p>
            </div>
          </div>

          <div className="search-shell">
            <div className={`search-bar search-bar-main ${isUriMode ? "is-uri" : ""}`}>
              <label className="field query-field">
                <span>Search Terms or URI</span>
                <span className="query-input-shell">
                  <input
                    value={lookupValue}
                    onChange={(event) => setLookupValue(event.target.value)}
                    placeholder="Search terms or paste a known URI"
                  />
                  {canResetLookup ? (
                    <button
                      className="query-clear-button"
                      type="button"
                      onClick={resetLookup}
                      aria-label="Clear lookup"
                    >
                      <X size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              </label>

              {!isUriMode ? (
                <button
                  className="secondary authority-launcher"
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={authorityModalOpen}
                  onClick={() => setAuthorityModalOpen(true)}
                >
                  <span className="authority-launcher-copy">
                    <strong>{selectedAuthorityLabel}</strong>
                  </span>
                  <Settings2
                    className="authority-toggle-icon"
                    size={18}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </button>
              ) : null}
            </div>

            <div className="search-tools">
              {isUriMode ? (
                <div className="lookup-tools">
                  <span className="record-badge">{resolvedInputAuthority?.code ?? "Direct URI"}</span>
                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={redirect}
                      onChange={(event) => setRedirect(event.target.checked)}
                    />
                    Follow replacements
                  </label>
                </div>
              ) : (
                <div className="limit-inline">
                  <span className="eyebrow">Max results</span>
                  <div className="limit-options">
                    {RESULT_LIMITS.map((limit) => (
                      <button
                        key={limit}
                        className={`limit-button ${limit === maxResults ? "is-active" : ""}`}
                        type="button"
                        aria-pressed={limit === maxResults}
                        onClick={() => setMaxResults(limit)}
                      >
                        {limit}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="cache-tools" aria-label="Cache controls">
                <span className={`cache-badge ${cacheEnabled ? "is-on" : "is-off"}`}>
                  <Database size={14} strokeWidth={1.8} aria-hidden="true" />
                  {cacheEnabled ? "Memory cache on" : "Memory cache off"}
                </span>
                <label className="toggle cache-toggle">
                  <input
                    type="checkbox"
                    checked={cacheEnabled}
                    onChange={(event) => setCacheEnabled(event.target.checked)}
                  />
                  Cache requests
                </label>
                <button
                  className="secondary cache-clear-button"
                  type="button"
                  onClick={() => void clearCache()}
                  disabled={!cacheEnabled}
                >
                  <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" />
                  Clear cache
                </button>
                {cacheClearedAt ? <span className="cache-note">Last cleared {cacheClearedAt}</span> : null}
              </div>
            </div>
          </div>

          <p className={`status ${status.tone}`}>{status.text}</p>

          {record ? (
            <article className="record-card">
              <div className="record-top">
                <div>
                  <h3>{record.label || "(blank)"}</h3>
                  <p className="subtle">{record.qualified_label || "(blank)"}</p>
                </div>
                {resolvedRecordAuthority ? (
                  <span className="record-badge">{resolvedRecordAuthority.code}</span>
                ) : null}
              </div>

              <p className="mono">{record.id}</p>

              <div className="record-grid">
                <div>
                  <h4>Hint</h4>
                  <p>{record.hint || "No hint"}</p>
                </div>

                <div>
                  <h4>Variants</h4>
                  <div className="chip-row">
                    {record.variants.length === 0 ? (
                      <span className="chip alt">No variants</span>
                    ) : (
                      record.variants.map((variant) => (
                        <span className="chip" key={variant}>
                          {variant}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <h4>Related</h4>
                  <div className="chip-row">
                    {Object.entries(record.related).length === 0 ? (
                      <span className="chip alt">No related links</span>
                    ) : (
                      Object.entries(record.related).map(([key, value]) => (
                        <span className="chip alt" key={`${key}:${value}`}>
                          {key}: {value}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </article>
          ) : null}

          {results.length > 0 ? (
            <div className="result-list">
              {results.map((item) => (
                <article className="result-card" key={item.id}>
                  <div className="result-head">
                    <div className="result-copy">
                      <h3>{item.label}</h3>
                      <p className="hint">{item.hint ?? "No hint provided."}</p>
                    </div>

                    <div className="action-row compact">
                      <button className="primary inline-primary" type="button" onClick={() => openRecord(item.id)}>
                        Open record
                      </button>
                      <button
                        className="secondary"
                        type="button"
                        onClick={() => {
                          copyToClipboard(item.id);
                          setStatus({ tone: "ok", text: "URI copied to clipboard." });
                        }}
                      >
                        Copy URI
                      </button>
                    </div>
                  </div>

                  <p className="mono">{item.id}</p>
                </article>
              ))}
            </div>
          ) : (
            null
          )}
        </section>
      </main>

      {authorityModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setAuthorityModalOpen(false)}>
          <section
            className="authority-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="authority-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="authority-modal-head">
              <div>
                <p className="eyebrow">Authorities</p>
                <h3 id="authority-modal-title">Choose a source</h3>
                <p className="muted">
                  Select the authority for term searches. Pasted URIs bypass this setting.
                </p>
              </div>

              <button
                className="secondary modal-close"
                type="button"
                aria-label="Close authorities"
                onClick={() => setAuthorityModalOpen(false)}
              >
                <X size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>

            <div className="authority-grid authority-grid-modal">
              {authorityRows.map(({ code, description }) => (
                <button
                  key={code}
                  className={`authority-card ${code === authorityCode ? "is-active" : ""}`}
                  type="button"
                  aria-pressed={code === authorityCode}
                  aria-label={authorityOptionLabel({ code, description })}
                  onClick={() => chooseAuthority(code)}
                >
                  <span className="authority-card-name">
                    {authorityOptionLabel({ code, description })}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root element");
}

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
