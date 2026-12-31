import type { RemovedField } from "../generated/sidecar/RemovedField.js";

export const brand = Symbol.for("mokly.definition");
export const wrapperBrand = Symbol.for("mokly.component");

const removedFieldNames: Readonly<Record<RemovedField, true>> = {
  rationale: true,
  relatedDocs: true,
};

export function declaredRemovedFields(input: object): RemovedField[] {
  return Object.keys(removedFieldNames).filter((field): field is RemovedField =>
    Object.hasOwn(input, field),
  );
}

export function isRemovedField(key: PropertyKey): boolean {
  return Object.hasOwn(removedFieldNames, key);
}

export function definitionFields(input: object, kind: string): object {
  if (kind === "folder" || declaredRemovedFields(input).length === 0)
    return input;
  return Object.fromEntries(
    Reflect.ownKeys(input).flatMap((key) => {
      if (
        isRemovedField(key) ||
        !Object.prototype.propertyIsEnumerable.call(input, key)
      )
        return [];
      const value: unknown = Reflect.get(input, key);
      return [[key, value] as const];
    }),
  );
}
