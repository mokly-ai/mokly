import { types } from "node:util";

/** The built-in iterator of arrays and the `next` of the iterators that it makes. */
const arrayValues = Array.prototype[Symbol.iterator];
const arrayIterators: { next: unknown } = Object.getPrototypeOf(
  [][Symbol.iterator](),
);
const arrayIteratorNext = arrayIterators.next;

/** A longer list of keys keeps the sort of the original encoder. */
const INSERTION_SORT_LIMIT = 16;

/**
 * NDJSON keeps negative zero, which the data-prop contract treats as material.
 * Object keys sort in UTF-16 order. Each object is read once, as
 * `Object.entries` reads it, and each array as `Array.from` reads it.
 */
export function jsonText(
  value: unknown,
  replacements?: ReadonlyMap<object, string>,
): string {
  if (replacements && value !== null && typeof value === "object") {
    const replacement = replacements.get(value);
    if (replacement !== undefined) return replacement;
  }
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean")
    return JSON.stringify(value);
  if (typeof value === "number")
    return Object.is(value, -0) ? "-0" : String(value);
  if (Array.isArray(value)) return arrayText(value, replacements);
  return objectText(value!, replacements);
}

/**
 * A plain array is read as its built-in iterator reads it: the length before
 * each element and once at the end. The text grows without a joined copy for
 * each array. Any other array keeps `Array.from`, which follows its iterator.
 */
function arrayText(
  value: unknown[],
  replacements: ReadonlyMap<object, string> | undefined,
): string {
  if (!plainArray(value))
    return `[${Array.from(value, (item) => (item === undefined ? "null" : jsonText(item, replacements))).join(",")}]`;
  let text = "[";
  for (let index = 0; index < value.length; index++) {
    const item = value[index];
    if (index > 0) text += ",";
    text += item === undefined ? "null" : jsonText(item, replacements);
  }
  return text + "]";
}

/**
 * Not a proxy, so no check calls a trap, with the built-in iterator. Such an
 * array has a data `length`, so a read of it calls nothing.
 */
function plainArray(value: unknown[]): boolean {
  return (
    !types.isProxy(value) &&
    Object.getPrototypeOf(value) === Array.prototype &&
    !Object.hasOwn(value, Symbol.iterator) &&
    Array.prototype[Symbol.iterator] === arrayValues &&
    arrayIterators.next === arrayIteratorNext
  );
}

function objectText(
  value: object,
  replacements: ReadonlyMap<object, string> | undefined,
): string {
  const entries: Array<[string, unknown]> = Object.entries(value);
  sortEntries(entries);
  let text = "{";
  let separator = "";
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]!;
    if (entry[1] === undefined) continue;
    text +=
      separator +
      JSON.stringify(entry[0]) +
      ":" +
      jsonText(entry[1], replacements);
    separator = ",";
  }
  return text + "}";
}

/** Keys are unique, so each sort gives the one UTF-16 order of the entries. */
function sortEntries(entries: Array<[string, unknown]>): void {
  if (entries.length > INSERTION_SORT_LIMIT) {
    for (let index = 1; index < entries.length; index++) {
      if (entries[index - 1]![0] > entries[index]![0]) {
        entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return;
      }
    }
    return;
  }
  for (let index = 1; index < entries.length; index++) {
    const entry = entries[index]!;
    let at = index - 1;
    while (at >= 0 && entries[at]![0] > entry[0]) {
      entries[at + 1] = entries[at]!;
      at -= 1;
    }
    entries[at + 1] = entry;
  }
}
