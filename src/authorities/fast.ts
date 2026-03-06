import type { HttpRequester } from "../types.js";
import { FastAuthority } from "./fast-base.js";

export class FASTAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggestall",
        code: "fast",
        description: "Faceted Application of Subject Terminology"
      },
      http
    );
  }
}

export class FASTCorporateNameAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest10",
        code: "fast-corporate-name",
        description: "Faceted Application of Subject Terminology -- Corporate Name"
      },
      http
    );
  }
}

export class FASTEventNameAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest11",
        code: "fast-event-name",
        description: "Faceted Application of Subject Terminology -- Event Name"
      },
      http
    );
  }
}

export class FASTFormAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest55",
        code: "fast-form",
        description: "Faceted Application of Subject Terminology -- Form/Genre"
      },
      http
    );
  }
}

export class FASTGeographicAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest51",
        code: "fast-geographic",
        description: "Faceted Application of Subject Terminology -- Geographic"
      },
      http
    );
  }
}

export class FASTPersonalAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest00",
        code: "fast-personal",
        description: "Faceted Application of Subject Terminology -- Personal"
      },
      http
    );
  }
}

export class FASTTopicalAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest50",
        code: "fast-topical",
        description: "Faceted Application of Subject Terminology -- Topical"
      },
      http
    );
  }
}

export class FASTUniformTitleAuthority extends FastAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "suggest30",
        code: "fast-uniform-title",
        description: "Faceted Application of Subject Terminology -- Uniform Title"
      },
      http
    );
  }
}
