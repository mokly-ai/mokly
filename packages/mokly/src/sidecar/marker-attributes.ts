import { parseFragment } from "parse5";

/**
 * One attribute of the strict form: a lowercase ASCII name, and a double-quoted
 * value of printable ASCII other than `"` and `&`, or one of the entities that
 * the slot name escape writes. parse5 reads such a value literally, apart from
 * these entities.
 */
const STRICT_ATTRIBUTE = /([a-z]+)="((?:[ !#-%'-~]|&(?:amp|quot|lt|gt);)*)"/y;
const ENTITY = /&(amp|quot|lt|gt);/g;
const ENTITY_TEXT: Readonly<Record<string, string>> = {
  amp: "&",
  quot: '"',
  lt: "<",
  gt: ">",
};

/**
 * The attributes of the text of a generated marker comment, as parse5 reads
 * them from the start tag `<i {text}>`. The authoring API writes them in the
 * strict form, `name="value"` pairs with one space between them, so this reads
 * that form directly. Any other text goes to parse5: a repeated name, other
 * whitespace, another entity, or any character outside printable ASCII.
 */
export function markerAttributes(text: string): Record<string, string> {
  return strictAttributes(text) ?? parsedAttributes(text);
}

function strictAttributes(text: string): Record<string, string> | undefined {
  const pairs: [string, string][] = [];
  let at = 0;
  for (;;) {
    STRICT_ATTRIBUTE.lastIndex = at;
    const match = STRICT_ATTRIBUTE.exec(text);
    if (!match) return undefined;
    const name = match[1]!;
    if (pairs.some(([other]) => other === name)) return undefined;
    const value = match[2]!;
    pairs.push([
      name,
      value.includes("&")
        ? value.replace(ENTITY, (_, entity: string) => ENTITY_TEXT[entity]!)
        : value,
    ]);
    at = STRICT_ATTRIBUTE.lastIndex;
    if (at === text.length) return Object.fromEntries(pairs);
    if (text.charCodeAt(at) !== 0x20) return undefined;
    at += 1;
  }
}

function parsedAttributes(text: string): Record<string, string> {
  const node = parseFragment(`<i ${text}></i>`).childNodes[0];
  if (!node || !("attrs" in node)) throw new Error("invalid marker");
  return Object.fromEntries(
    node.attrs.map((attribute) => [attribute.name, attribute.value]),
  );
}
