import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { sha256 } from "@mokly/viewer/data";

import { brand, definitionFields } from "../authoring/definition-fields.js";
import type {
  ReviewIgnoreProps,
  ReviewIgnoreScopeProps,
} from "../authoring/markers.js";
import { copyData, encodeData } from "../authoring/plain-data.js";
import type { RenderContext } from "../authoring/types.js";

export const viewContext = createContext<RenderContext | null>(null);

export function defineScreen(input: object) {
  return makeDefinition(input, "screen");
}

export function defineComponent(input: {
  render(props: Record<string, unknown>, context: RenderContext): ReactNode;
}) {
  const render = input.render;
  function Component(props: Record<string, unknown>) {
    const context = useContext(viewContext);
    if (!context) throw new Error("Mokly component requires a view context");
    const { moklyInstance: _instance, ...values } = props;
    return render(values, context);
  }
  return Object.freeze({
    ...definitionFields(input, "component"),
    kind: "component",
    [brand]: true,
    Component,
  });
}

export function definePage(input: object) {
  return makeDefinition(input, "page");
}

export function defineUseCase(input: object) {
  return makeDefinition(input, "useCase");
}

export function defineFolder(input: object) {
  return makeDefinition(input, "folder");
}

function makeDefinition(input: object, kind: string) {
  return Object.freeze({
    ...definitionFields(input, kind),
    kind,
    [brand]: true,
  });
}

export function ReviewIgnore({ children }: ReviewIgnoreProps) {
  return children;
}

export function ReviewIgnoreScope({ children }: ReviewIgnoreScopeProps) {
  return children;
}

export function reviewMaterialKey(value: unknown): string {
  return sha256(JSON.stringify(encodeData(copyData(value))));
}
