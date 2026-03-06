import type { HttpRequester } from "../types.js";
import { LOCBaseAuthority } from "./loc-base.js";

export class LOCLanguagesAuthority extends LOCBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "vocabulary/languages",
        code: "lclang",
        description: "Library of Congress MARC List for Languages"
      },
      http
    );
  }
}

export class LOCNamesAuthority extends LOCBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "authorities/names",
        code: "lcnaf",
        description: "Library of Congress Name Authority File"
      },
      http
    );
  }
}

export class LOCSubjectHeadingsAuthority extends LOCBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "authorities/subjects",
        code: "lcsh",
        description: "Library of Congress Subject Headings"
      },
      http
    );
  }
}

export class LOCGenreFormsAuthority extends LOCBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "authorities/genreForms",
        code: "lcgft",
        description: "Library of Congress Genre/Form Terms"
      },
      http
    );
  }
}

export class LOCAuthority extends LOCBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: null,
        code: "loc",
        description: "Library of Congress Linked Data"
      },
      http
    );
  }
}
