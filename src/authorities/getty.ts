import { AuthorityServiceError } from "../errors.js";
import type { Authority, AuthorityRecord, HttpRequester } from "../types.js";
import { GettyBaseAuthority } from "./getty-base.js";

export class GettyAATAuthority extends GettyBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "aat",
        code: "aat",
        description: "Getty Art & Architecture Thesaurus (AAT)"
      },
      http
    );
  }

  protected sparqlFetch(id: string): string {
    return `
      SELECT DISTINCT ?s ?name ?replacedBy (group_concat(?alt; separator="|") AS ?variants) {
        BIND(<${id}> as ?s)
        OPTIONAL {?s gvp:prefLabelGVP/xl:literalForm ?prefLabel}
        OPTIONAL {
          ?s dcterms:isReplacedBy ?replacedBy .
          ?s rdfs:label ?obsoleteLabel
        }
        OPTIONAL {?s xl:altLabel/xl:literalForm ?alt}
        BIND(COALESCE(?prefLabel, ?obsoleteLabel) AS ?name)
      }
      GROUP BY ?s ?name ?replacedBy
      LIMIT 1
    `;
  }

  protected sparqlSearch(query: string, maxResults: number): string {
    const q = this.sanitize(query);
    const filter = q
      .split(" ")
      .filter((item: string) => item.length > 0)
      .map((term: string) => `regex(?name, "${term}", "i")`)
      .join(" && ");

    return `
      SELECT ?s ?name {
        ?s a skos:Concept; luc:term "${q}";
           skos:inScheme <http://vocab.getty.edu/aat/> ;
           gvp:prefLabelGVP [skosxl:literalForm ?name] .
        FILTER (${filter}) .
      } ORDER BY DESC(IF(REGEX(?name, "^${q}$", "i"), 2, IF(REGEX(?name, "^${q}", "i"), 1, 0))) LIMIT ${maxResults}
    `;
  }
}

export class GettyTGNAuthority extends GettyBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "tgn",
        code: "tgn",
        description: "Getty Thesaurus of Geographic Names (TGN)"
      },
      http
    );
  }

  protected sparqlFetch(id: string): string {
    return `
      SELECT DISTINCT ?s ?name ?hint ?replacedBy (group_concat(?alt; separator="|") AS ?variants) {
        BIND(<${id}> as ?s)
        OPTIONAL {?s gvp:prefLabelGVP/xl:literalForm ?prefLabel}
        OPTIONAL {?s gvp:parentString ?hint}
        OPTIONAL {
          ?s dcterms:isReplacedBy ?replacedBy .
          ?s rdfs:label ?obsoleteLabel
        }
        OPTIONAL {?s xl:altLabel/xl:literalForm ?alt}
        BIND(COALESCE(?prefLabel, ?obsoleteLabel) AS ?name)
      }
      GROUP BY ?s ?name ?hint ?replacedBy
      LIMIT 1
    `;
  }

  protected sparqlSearch(query: string, maxResults: number): string {
    const q = this.sanitize(query);
    const filter = q
      .split(" ")
      .filter((item: string) => item.length > 0)
      .map((term: string) => `regex(?name, "${term}", "i")`)
      .join(" && ");

    return `
      SELECT ?s ?name ?hint {
        ?s a skos:Concept; luc:term "${q}";
          skos:inScheme <http://vocab.getty.edu/tgn/> ;
          gvp:prefLabelGVP [skosxl:literalForm ?name] ;
          gvp:parentString ?hint .
        FILTER (${filter}) .
      } ORDER BY DESC(IF(REGEX(?name, "^${q}$", "i"), 2, IF(REGEX(?name, "^${q}", "i"), 1, 0))) LIMIT ${maxResults}
    `;
  }

  protected override processResult(result: {
    id: string;
    label: string;
    hint: string | null;
    variants?: string[];
    replaced_by?: string;
  }) {
    if (!result.hint) {
      return result;
    }

    const parts = result.hint.split(/,\s*/);
    const trimmed = parts.slice(0, -2).join(", ");

    return {
      ...result,
      hint: trimmed.length > 0 ? trimmed : null
    };
  }
}

export class GettyULANAuthority extends GettyBaseAuthority {
  constructor(http: HttpRequester) {
    super(
      {
        subauthority: "ulan",
        code: "ulan",
        description: "Getty Union List of Artist Names (ULAN)"
      },
      http
    );
  }

  protected sparqlFetch(id: string): string {
    return `
      SELECT DISTINCT ?s ?name ?hint ?replacedBy (group_concat(?alt; separator="|") AS ?variants) {
        BIND(<${id}> as ?s)
        OPTIONAL {?s gvp:prefLabelGVP [skosxl:literalForm ?prefLabel]}
        OPTIONAL {?s foaf:focus/gvp:biographyPreferred [schema:description ?hint]}
        OPTIONAL {
          ?s dcterms:isReplacedBy ?replacedBy .
          ?s rdfs:label ?obsoleteLabel
        }
        OPTIONAL {?s xl:altLabel/xl:literalForm ?alt}
        BIND(COALESCE(?prefLabel, ?obsoleteLabel) AS ?name)
      }
      GROUP BY ?s ?name ?hint ?replacedBy
      LIMIT 1
    `;
  }

  protected sparqlSearch(query: string, maxResults: number): string {
    const q = this.sanitize(query);

    const filter = q.includes(" ")
      ? q
          .split(" ")
          .filter((item: string) => item.length > 0)
          .map((term: string) => `(regex(?name, "${term}", "i") || regex(?alt, "${term}", "i"))`)
          .join(" && ")
      : `regex(?name, "${q}", "i")`;

    return `
      SELECT DISTINCT ?s ?name ?hint {
        ?s a skos:Concept;
            luc:term "${q}" ;
            skos:inScheme <http://vocab.getty.edu/ulan/> ;
            gvp:prefLabelGVP [skosxl:literalForm ?name] ;
            foaf:focus/gvp:biographyPreferred [schema:description ?hint] ;
            skos:altLabel ?alt .
        FILTER (${filter}) .
      } ORDER BY DESC(IF(REGEX(?name, "^${q}$", "i"), 2, IF(REGEX(?name, "^${q}", "i"), 1, 0))) LIMIT ${maxResults}
    `;
  }
}

export class GettyAuthority extends GettyBaseAuthority {
  private readonly resolveAuthority: (id: string) => Authority | undefined;

  constructor(resolveAuthority: (id: string) => Authority | undefined, http: HttpRequester) {
    super(
      {
        subauthority: null,
        code: "getty",
        description: "Getty Vocabularies"
      },
      http
    );

    this.resolveAuthority = resolveAuthority;
  }

  override canResolve(): boolean {
    return false;
  }

  override async fetch(id: string): Promise<AuthorityRecord> {
    const authority = this.resolveAuthority(id);

    if (!authority || authority.code() === this.code()) {
      throw new AuthorityServiceError(`Cannot determine subauthority for ${id}`);
    }

    return authority.fetch(id);
  }

  protected sparqlFetch(_id: string): string {
    return "";
  }

  protected sparqlSearch(query: string, maxResults: number): string {
    const q = this.sanitize(query);

    return `
      SELECT ?s ?name ?hint {
        ?s a skos:Concept; luc:term "${q}";
           skos:inScheme [rdfs:label ?hint] ;
           gvp:prefLabelGVP [skosxl:literalForm ?name] .
      } LIMIT ${maxResults}
    `;
  }
}
