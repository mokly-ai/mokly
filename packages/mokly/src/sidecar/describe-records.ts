import { copyData } from "../authoring/data.js";
import { removedRationaleField } from "../authoring/runtime.js";
import type { DefinitionData } from "../authoring/runtime.js";
import type { Definition } from "../generated/sidecar/Definition.js";
import type { EntryReference } from "../generated/sidecar/EntryReference.js";
import type { Variant } from "../generated/sidecar/Variant.js";

import type { Generation } from "./bundle.js";
import { dataProps, metadataFields } from "./definition-fields.js";
import { handleLocation } from "./errors.js";
import { unknownLinkDefinition } from "./render-session.js";

function reference(
  generation: Generation,
  value: unknown,
  location: string,
  folder: string,
): EntryReference {
  if (typeof value === "string") return value;
  const registered = generation.registrations.get(value, folder);
  if (!registered) {
    throw unknownLinkDefinition(generation, folder, value, location);
  }
  return { handle: registered.handle };
}

export function serialize(
  generation: Generation,
  value: object,
  data: DefinitionData,
  folder: string,
  invalidMetadata = false,
): Definition {
  const input = data.input;
  const record: Definition = {
    handle: generation.registrations.get(value, folder)!.handle,
    relatedDocs: [],
    tags: [],
    props: {},
    excludedProps: [],
    variants: [],
    slots: [],
    stylesheets: [],
    useCasePaths: [],
    steps: [],
    controlOrder: [],
  };
  if (data.source) record.sourcePath = data.source;
  if (data.kind !== "folder" && Object.hasOwn(input, removedRationaleField))
    record.removedRationale = true;
  for (const key of metadataFields)
    if (input[key] !== undefined)
      Object.assign(record, { [key]: copyData(input[key], true) });
  if (Object.hasOwn(input, "propSchema"))
    record.propSchema = copyData(input.propSchema, true) as NonNullable<
      Definition["propSchema"]
    >;
  record.props = invalidMetadata
    ? {}
    : (dataProps(
        input.props,
        Object.hasOwn(input, "propSchema"),
        record.excludedProps,
      ) as Definition["props"]);
  record.useCasePaths = ((input.useCasePaths ?? []) as unknown[]).map((item) =>
    reference(generation, item, handleLocation(record.handle), folder),
  );
  record.steps = ((input.steps ?? []) as Record<string, unknown>[]).map(
    (step) => ({
      screenPath: reference(
        generation,
        step.screenPath,
        handleLocation(record.handle),
        folder,
      ),
      ...(step.title !== undefined ? { title: step.title as string } : {}),
      ...(step.description !== undefined
        ? { description: step.description as string }
        : {}),
    }),
  );
  record.variants = (Array.isArray(input.variants) ? input.variants : []).map(
    (variant, index) => {
      const { slots, useCasePaths } = variant;
      const excludedProps: string[] = [];
      const output = {
        ...Object.fromEntries(
          Object.keys(variant)
            .filter(
              (key) =>
                ["slug", "title", "description", "tags", "movedFrom"].includes(
                  key,
                ) ||
                (data.kind === "screen" &&
                  ["colorSchemes", "address", "relatedDocs"].includes(key)),
            )
            .map((key) => [key, variant[key]]),
        ),
        props: invalidMetadata
          ? {}
          : dataProps(
              variant.props,
              Object.hasOwn(input, "propSchema"),
              excludedProps,
            ),
        excludedProps,
        slots: {},
      } as Variant;
      if (
        data.kind === "screen" &&
        Object.hasOwn(variant, removedRationaleField)
      )
        output.removedRationale = true;
      if (useCasePaths)
        output.useCasePaths = useCasePaths.map((item: unknown) =>
          reference(generation, item, handleLocation(record.handle), folder),
        );
      for (const [name, node] of Object.entries(slots ?? {})) {
        const handle = `${record.handle}:slot:${index}:${name}`;
        generation.savedSlots.set(handle, node);
        output.slots[name] = handle;
      }
      return output;
    },
  );
  record.controlOrder = controlOrder(record);
  return record;
}

function controlOrder(record: Definition): string[] {
  if (record.controls !== undefined) return Object.keys(record.controls);
  const schema = record.propSchema;
  if (schema && typeof schema === "object" && !Array.isArray(schema)) {
    const properties = schema.properties;
    if (
      properties &&
      typeof properties === "object" &&
      !Array.isArray(properties)
    )
      return Object.keys(properties);
  }
  return [
    ...new Set([
      ...Object.keys(record.props),
      ...record.variants.flatMap((variant) => Object.keys(variant.props)),
    ]),
  ];
}
