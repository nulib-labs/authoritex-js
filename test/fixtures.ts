export const FAST_FETCH_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:skos="http://www.w3.org/2004/02/skos/core#">
  <rdf:Description rdf:about="521479">
    <skos:prefLabel>Melville J. Herskovits Library of African Studies</skos:prefLabel>
    <skos:altLabel>Herskovits Library of African Studies</skos:altLabel>
    <skos:altLabel>Northwestern University (Evanston, Ill.). Africana Library</skos:altLabel>
  </rdf:Description>
</rdf:RDF>
`;

export const FAST_OBSOLETE_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:skos="http://www.w3.org/2004/02/skos/core#">
  <rdf:Description rdf:about="1205331">
    <skos:prefLabel>Liberia</skos:prefLabel>
  </rdf:Description>
</rdf:RDF>
`;

export const FAST_SEARCH_JSON = JSON.stringify({
  response: {
    docs: [
      {
        type: "auth",
        idroot: "fst00521479",
        auth: "Melville J. Herskovits Library of African Studies"
      },
      {
        type: "alt",
        idroot: "fst00521479",
        auth: "Melville J. Herskovits Library of African Studies",
        suggestall: ["Herskovits Library of African Studies"]
      }
    ]
  }
});

export const LOC_FETCH_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:madsrdf="http://www.loc.gov/mads/rdf/v1#">
  <madsrdf:Topic rdf:about="http://id.loc.gov/authorities/subjects/sh85009792">
    <madsrdf:authoritativeLabel>Authority files (Information retrieval)</madsrdf:authoritativeLabel>
    <madsrdf:hasVariant>
      <madsrdf:Variant>
        <madsrdf:variantLabel>Authority control (Information retrieval)</madsrdf:variantLabel>
      </madsrdf:Variant>
    </madsrdf:hasVariant>
    <madsrdf:useInstead rdf:resource="http://id.loc.gov/authorities/names/n2017065815" />
  </madsrdf:Topic>
</rdf:RDF>
`;

export const LOC_FETCH_NO_LABEL_XML = `
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:madsrdf="http://www.loc.gov/mads/rdf/v1#">
  <madsrdf:Topic rdf:about="http://id.loc.gov/authorities/subjects/sh00000001">
    <madsrdf:hasVariant>
      <madsrdf:Variant>
        <madsrdf:variantLabel>Fallback Variant Label</madsrdf:variantLabel>
      </madsrdf:Variant>
    </madsrdf:hasVariant>
  </madsrdf:Topic>
</rdf:RDF>
`;

export const LOC_SEARCH_JSON = JSON.stringify({
  count: 1,
  hits: [
    {
      uri: "http://id.loc.gov/authorities/names/n79091588",
      aLabel: "Dewey, Melvil, 1851-1931"
    }
  ]
});

export const GETTY_FETCH_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results>
    <result>
      <binding name='s'><uri>http://vocab.getty.edu/ulan/500447664</uri></binding>
      <binding name='name'><literal>Palmer, Potter</literal></binding>
      <binding name='hint'><literal>American businessman, 1826-1902</literal></binding>
      <binding name='variants'><literal>Potter Palmer|P. Palmer</literal></binding>
    </result>
  </results>
</sparql>
`;

export const GETTY_TGN_FETCH_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results>
    <result>
      <binding name='s'><uri>http://vocab.getty.edu/tgn/2236134</uri></binding>
      <binding name='name'><literal>Chicago River</literal></binding>
      <binding name='hint'><literal>Cook, Illinois, United States, North and Central America, World</literal></binding>
      <binding name='variants'><literal></literal></binding>
    </result>
  </results>
</sparql>
`;

export const GETTY_SEARCH_XML = `
<?xml version='1.0' encoding='UTF-8'?>
<sparql xmlns='http://www.w3.org/2005/sparql-results#'>
  <results>
    <result>
      <binding name='s'><uri>http://vocab.getty.edu/ulan/500311625</uri></binding>
      <binding name='name'><literal>Museum of Modern Art</literal></binding>
      <binding name='hint'><literal>Union List of Artist Names</literal></binding>
    </result>
  </results>
</sparql>
`;

export const GEONAMES_FETCH_JSON = JSON.stringify({
  geonameId: 4299276,
  name: "Louisville",
  fcode: "PPLA2",
  countryName: "United States",
  adminName1: "Kentucky"
});

export const GEONAMES_SEARCH_JSON = JSON.stringify({
  geonames: [
    {
      geonameId: 4299276,
      name: "Louisville",
      fcode: "PPLA2",
      countryName: "United States",
      adminName1: "Kentucky"
    }
  ]
});

export const GEONAMES_ERROR_JSON = JSON.stringify({
  status: {
    message: "Internal Server Error.",
    value: 22
  }
});

export const GEONAMES_INVALID_PARAMETER_JSON = JSON.stringify({
  status: {
    message: 'For input string: "wrong"',
    value: 14
  }
});

export const HOMOSAURUS_FETCH_JSON = JSON.stringify({
  "@id": "https://homosaurus.org/v3/homoit0002336",
  "skos:prefLabel": "Adopted LGBTQ+ people",
  "skos:altLabel": ["Adopted people (LGBTQ)", "LGBTQ+ adopted people"]
});

export const HOMOSAURUS_SEARCH_JSON = JSON.stringify({
  "@graph": [
    {
      "@id": "https://homosaurus.org/v3/homoit0002336",
      "skos:prefLabel": "Adopted LGBTQ+ people"
    }
  ]
});
