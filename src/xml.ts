const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'"
};

export function decodeXml(input: string): string {
  return input
    .replace(
      /&(amp|lt|gt|quot|apos);/g,
      (entity) => XML_ENTITIES[entity as keyof typeof XML_ENTITIES]
    )
    .replace(/&#(\d+);/g, (_entity, code) => String.fromCodePoint(Number(code)));
}

export function stripTags(input: string): string {
  return decodeXml(input.replace(/<[^>]+>/g, "").trim());
}

export function captureFirst(input: string, pattern: RegExp): string | null {
  const match = pattern.exec(input);
  if (!match) {
    return null;
  }

  return stripTags(match[1] ?? "");
}

export function captureAll(input: string, pattern: RegExp): string[] {
  const matches = Array.from(input.matchAll(pattern), (match) => stripTags(match[1] ?? ""));
  return matches.filter((value) => value.length > 0);
}
