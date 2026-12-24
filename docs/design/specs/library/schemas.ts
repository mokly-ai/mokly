import type { PropSchema, SchemaProps, SlotProps } from "@mokly/mokly";

import {
  PEOPLE_COLORS,
  type PersonColorIndex,
  type PersonColorName,
} from "../../../../packages/ui/src/palette/palette.js";
import { CANVAS_PAGES } from "../canvas/parts/destinations.js";

/** The data and slot props that a library component's view receives. */
export type LibraryProps<
  S extends PropSchema,
  Names extends readonly string[] = readonly [],
> = SchemaProps<S> & SlotProps<Names>;

/** The options of a select control for every value of an `enum` schema. */
export function enumOptions<const V extends string>(schema: {
  readonly enum: readonly V[];
}) {
  return schema.enum.map((value) => ({ label: value, value }));
}

export const text = { type: "string" } as const;
export const flag = { type: "boolean" } as const;
/** One of the eight people colours of the Canvas palette, by its name. */
export const personColor = { enum: PEOPLE_COLORS } as const;

/** Each people colour's index, in the order of the palette's names. */
const PERSON_COLOR_INDEXES: readonly PersonColorIndex[] = [
  0, 1, 2, 3, 4, 5, 6, 7,
];

/** The index by which a host names a people colour that a sample names. */
export function personColorIndex(color: PersonColorName): PersonColorIndex {
  const index = PERSON_COLOR_INDEXES[PEOPLE_COLORS.indexOf(color)];
  if (index === undefined) throw new Error(`${color} is no people colour`);
  return index;
}
export const destination = { enum: Object.values(CANVAS_PAGES) } as const;
export const changeStatus = {
  enum: ["unmodified", "added", "changed", "removed"],
} as const;
export const tagRecords = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["id", "label"],
    properties: { id: text, label: text, destination },
  },
} as const;
/**
 * The platform whose key names a key cap draws: Apple's ⌘, ⌃ and ⇧, or Ctrl
 * and Shift on the other platforms.
 */
export const keyPlatform = { enum: ["apple", "other"] } as const;
/**
 * One chord of a key: its modifiers, `mod` for ⌘ or Ctrl, `ctrl` for the
 * Control key and `shift`, then the key as its cap shows it, such as
 * `["shift", "N"]`.
 */
export const keyChord = {
  type: "array",
  minItems: 1,
  maxItems: 4,
  items: text,
} as const;
