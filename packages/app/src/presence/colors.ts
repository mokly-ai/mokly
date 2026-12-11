import type { tokens } from "@mokly-cloud/tokens/tokens";

import type { PersonColorIndex } from "@mokly/viewer";

/** The name of one people colour, as the palette's roles name it. */
export type PersonColorName = keyof (typeof tokens.color)["light"]["people"];

/** `Values` when it names every member of `T`, otherwise `never`. */
type Every<T, Values extends readonly T[]> = [T] extends [Values[number]]
  ? Values
  : never;

const colorNames = [
  "pink",
  "blue",
  "orange",
  "violet",
  "cyan",
  "red",
  "yellow",
  "fuchsia",
] as const satisfies readonly PersonColorName[];

/**
 * The eight people colours in the order of their index. The viewer draws a
 * person's cursor, selection and row avatar in the colour of the index, and
 * the bar draws their avatar in the colour of the name at that index, so the
 * two agree.
 */
export const personColors: Every<PersonColorName, typeof colorNames> =
  colorNames;

const indexes = [
  0, 1, 2, 3, 4, 5, 6, 7,
] as const satisfies readonly PersonColorIndex[];

/** The 32-bit FNV-1a hash of the UTF-16 code units of the text. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The 32-bit finalizer of MurmurHash3, which makes each bit of the result
 * depend on every bit of the input. FNV-1a alone leaves its top bits nearly
 * the same for user IDs that differ only in their last characters.
 */
function mixed(hash: number): number {
  let value = hash;
  value ^= value >>> 16;
  value = Math.imul(value, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  value ^= value >>> 16;
  return value >>> 0;
}

/**
 * A person's colour, the same in every tab and for every reader: the top
 * three bits of the mixed FNV-1a hash of their user ID.
 */
export function personColor(user: string): PersonColorIndex {
  return indexes[mixed(fnv1a(user)) >>> 29];
}
