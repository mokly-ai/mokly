import type { ReactNode } from "react";

import { componentWrapper } from "./components.js";
import { linkHelpers } from "./links.js";
import { markerHelpers } from "./markers.js";
import {
  brand,
  declaredRemovedFields,
  defaultRuntime,
  definitions,
  isRemovedField,
} from "./runtime.js";
import type { AuthoringRuntime, DefinitionData } from "./runtime.js";
import type {
  ComponentDefinition,
  ComponentInput,
  FolderDefinition,
  FolderInput,
  PageDefinition,
  PageInput,
  PropSchema,
  SchemaProps,
  ScreenDefinition,
  ScreenInput,
  ScreenVariantInput,
  UseCaseDefinition,
  UseCaseInput,
} from "./types.js";

export function defineScreen<
  P extends Record<string, unknown> = Record<string, never>,
>(
  input: Omit<ScreenInput<P>, "variants"> & {
    propSchema?: never;
    variants?: readonly ScreenVariantInput<NoInfer<P>>[];
  },
): ScreenDefinition<P>;
export function defineScreen<const S extends PropSchema, P = SchemaProps<S>>(
  input: ScreenInput<NoInfer<P>> & { propSchema: S },
): ScreenDefinition<SchemaProps<S>>;
export function defineScreen(input: object): unknown {
  return makeDefinition("screen", input, defaultRuntime);
}

export function defineComponent<
  const S extends PropSchema,
  const Names extends readonly string[] = readonly [],
  P = SchemaProps<S>,
>(input: ComponentInput<S, Names, NoInfer<P>>): ComponentDefinition<S, Names> {
  return makeDefinition(
    "component",
    input,
    defaultRuntime,
  ) as ComponentDefinition<S, Names>;
}

export function definePage(input: PageInput): PageDefinition {
  return makeDefinition("page", input, defaultRuntime) as PageDefinition;
}
export function defineUseCase(input: UseCaseInput): UseCaseDefinition {
  return makeDefinition("useCase", input, defaultRuntime) as UseCaseDefinition;
}
export function defineFolder(input: FolderInput): FolderDefinition {
  return makeDefinition("folder", input, defaultRuntime) as FolderDefinition;
}

function makeDefinition(
  kind: string,
  input: object,
  runtime: AuthoringRuntime,
  source?: string,
  definingModule?: string,
): object {
  const data: DefinitionData = {
    kind,
    input: input as Record<string, unknown>,
    runtime,
  };
  if (source !== undefined) data.source = source;
  if (definingModule !== undefined) data.definingModule = definingModule;
  const definition = {
    ...definitionFields(input, kind),
    kind,
    [brand]: true,
    ...(source !== undefined ? { sourcePath: source } : {}),
  };
  definitions.set(definition, data);
  if (kind === "component") {
    let Component: ((props: Record<string, unknown>) => ReactNode) | undefined;
    Object.defineProperty(definition, "Component", {
      enumerable: true,
      get: () => (Component ??= componentWrapper(definition, data)),
    });
  }
  return Object.freeze(definition);
}

function definitionFields(input: object, kind: string): object {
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

/** Bind helpers to the importing source module and the generation's runtime. */
export function createAuthoring(
  runtime: AuthoringRuntime,
  source?: string,
  definingModule?: string,
) {
  return {
    defineScreen: ((input: object) =>
      makeDefinition(
        "screen",
        input,
        runtime,
        source,
        definingModule,
      )) as typeof defineScreen,
    defineComponent: ((input: object) =>
      makeDefinition(
        "component",
        input,
        runtime,
        source,
        definingModule,
      )) as typeof defineComponent,
    definePage: ((input: object) =>
      makeDefinition(
        "page",
        input,
        runtime,
        source,
        definingModule,
      )) as typeof definePage,
    defineUseCase: ((input: object) =>
      makeDefinition(
        "useCase",
        input,
        runtime,
        source,
        definingModule,
      )) as typeof defineUseCase,
    defineFolder: ((input: object) =>
      makeDefinition(
        "folder",
        input,
        runtime,
        source,
        definingModule,
      )) as typeof defineFolder,
    ...linkHelpers(runtime, source),
    ...markerHelpers(runtime),
  };
}
