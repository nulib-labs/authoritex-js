export class AuthoritexError extends Error {
  readonly cause?: unknown;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = new.target.name;
    this.cause = options?.cause;
  }
}

export class UnknownAuthorityError extends AuthoritexError {
  readonly authorityCode?: string;
  readonly id?: string;

  constructor(params: { authorityCode?: string; id?: string }) {
    const message = params.authorityCode
      ? `Unknown authority: ${params.authorityCode}`
      : `Unknown authority for id: ${params.id ?? "<unknown>"}`;

    super(message);
    this.authorityCode = params.authorityCode;
    this.id = params.id;
  }
}

export class NotFoundError extends AuthoritexError {
  readonly status: number;

  constructor(message = "Not found", status = 404) {
    super(message);
    this.status = status;
  }
}

export class HttpStatusError extends AuthoritexError {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body = "") {
    super(`HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

export class BadResponseError extends AuthoritexError {
  readonly response: unknown;

  constructor(response: unknown, message = "Bad authority response") {
    super(message);
    this.response = response;
  }
}

export class AuthorityServiceError extends AuthoritexError {}

export class NetworkError extends AuthoritexError {}
