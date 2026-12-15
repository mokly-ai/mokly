import type { ElementMapV1 } from "@mokly/model";

export const mapFields = {
  schemaVersion: true,
  count: true,
  tagChecksum: true,
  strings: true,
  regions: true,
  rows: true,
} satisfies Record<keyof ElementMapV1, true>;

/** Check the top-level keys of an object whose JSON syntax has passed. */
export function scanElementMapKeys(
  text: string,
): { hasVersion: boolean; complete: boolean } | undefined {
  const seen = new Set<string>();
  let repeated = false;
  let depth = 0;
  let atKey = false;
  for (let index = 0; index < text.length; index++) {
    switch (text[index]) {
      case "{":
        if (++depth === 1) atKey = true;
        break;
      case "[":
        depth++;
        break;
      case "}":
      case "]":
        depth--;
        break;
      case ",":
        if (depth === 1) atKey = true;
        break;
      case '"': {
        const end = stringEnd(text, index + 1);
        if (atKey) {
          const key: unknown = JSON.parse(text.slice(index, end + 1));
          if (!isWellFormedString(key)) return undefined;
          if (Object.hasOwn(mapFields, key)) {
            if (seen.has(key)) {
              if (key === "schemaVersion") return undefined;
              repeated = true;
            }
            seen.add(key);
          }
          atKey = false;
        }
        index = end;
        break;
      }
    }
  }
  return {
    hasVersion: seen.has("schemaVersion"),
    complete: !repeated && seen.size === Object.keys(mapFields).length,
  };
}

function stringEnd(text: string, index: number): number {
  while (text[index] !== '"') {
    if (text[index] === "\\") index++;
    index++;
  }
  return index;
}

/** A decoded string with no unpaired UTF-16 surrogates. */
export function isWellFormedString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  for (let index = 0; index < value.length; index++) {
    const unit = value.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(++index);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false;
    }
  }
  return true;
}
