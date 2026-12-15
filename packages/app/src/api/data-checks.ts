/** `Values` when it names every member of `T`, otherwise `never`. */
export type Every<T, Values extends readonly T[]> = [T] extends [Values[number]]
  ? Values
  : never;

/** An object from the API before any of its values is trusted. */
export type Fields = Readonly<Record<string, unknown>>;

export function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A list from the API before any of its items is trusted. */
export function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

/** Nonempty text, as every identifier and slug the API sends is. */
export function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Whether a value is one this build knows, rather than one it assumes. */
export function isOneOf<T>(known: readonly T[], value: unknown): value is T {
  return known.some((item) => item === value);
}
