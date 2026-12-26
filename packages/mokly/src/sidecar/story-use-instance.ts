import type { ReactNode } from "react";

import { editedValues, instanceEdit } from "../authoring/instance-edits.js";
import { resolveInstanceId } from "../authoring/instance-names.js";
import type { AuthoringRuntime, RenderSession } from "../authoring/runtime.js";
import { slotRegion, supplierStyleOwner } from "../authoring/supplied-slots.js";
import {
  instancePlacement,
  instanceProps,
  instanceRegion,
  invocationSource,
  useInputs,
} from "../authoring/usage.js";
import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";

import type { Generation } from "./bundle.js";
import {
  forwardedSlots,
  originalSlot,
  storyUseContent,
} from "./story-use-content.js";
import {
  storyInvocation,
  type CreateSuppliedElement,
  type Invocation,
  type Props,
} from "./story-use-invocation.js";
import { storyUseDataProps } from "./story-use-props.js";

export interface PreparedStoryUse {
  props: Props;
  run(body: () => ReactNode): ReactNode;
  finish(output: ReactNode): ReactNode;
}

export interface StoryUseScope {
  runtime: AuthoringRuntime;
  folder: string;
}

export function prepareStoryUse(
  generation: Generation,
  { runtime, folder }: StoryUseScope,
  input: Props,
  use: Invocation,
  instrumented: (type: object) => boolean,
  create: CreateSuppliedElement,
  readInvocation: (props: object) => Invocation | undefined,
): PreparedStoryUse {
  const React = runtime.react;
  const { [storyInvocation]: _invocation, ...clean } = input;
  const session = React.use(runtime.contexts.session);
  const surrounding = React.use(runtime.contexts.owner);
  const capture = React.use(runtime.contexts.styles);
  if (!session)
    return { props: clean, run: (body) => body(), finish: (output) => output };

  const supplier = originalSlot(use.slots);
  const parent = supplier ?? surrounding;
  const component =
    generation.bindings &&
    generation.storyComponents.entry(
      folder,
      use.type,
      session.storyComponentHandle,
    );
  let props = clean;
  let draft: InstanceDraft | undefined;
  if (component) {
    const componentPath = component.path;
    const local = resolveInstanceId(
      componentPath.split("/").at(-1)!,
      parent.seen,
      use.key,
      clean,
      generation.params.instanceNameProps,
    );
    const source = storySource(use.source, session);
    const record = (values: Props) =>
      instanceProps(
        storyUseDataProps(values, React.isValidElement, (type) =>
          generation.storyComponents.declaredName(folder, type),
        ),
      );
    let recorded: ReturnType<typeof record> | undefined;
    const placement = instancePlacement(session, parent, local, () =>
      useInputs(
        componentPath,
        (recorded ??= record(clean)).propsKey,
        source,
        component.contentSlots
          ? forwardedSlots(React.isValidElement, clean, readInvocation)
          : new Map(),
      ),
    );
    const edit = instanceEdit(session, placement.key, componentPath);
    // The element that React made keeps its other props, so an unset prop is
    // undefined.
    const effective = edit
      ? {
          ...clean,
          ...Object.fromEntries(edit.unset.map((name) => [name, undefined])),
          ...editedValues(edit),
        }
      : clean;
    props = component.contentSlots
      ? storyUseContent(
          runtime,
          session,
          effective,
          parent,
          placement,
          instrumented,
          create,
          readInvocation,
        )
      : effective;
    draft = {
      ...placement,
      componentPath,
      ...(edit ? record(effective) : (recorded ??= record(clean))),
      ...(source ? { source } : {}),
    };
  }

  const styleOwner =
    component?.path ??
    (supplier && supplierStyleOwner(supplier, session, capture));
  let regions: ((output: ReactNode) => ReactNode)[] | undefined;
  return {
    props,
    run(body) {
      return capture && (draft || supplier)
        ? capture.run(styleOwner, body)
        : body();
    },
    finish(output) {
      if (!regions) {
        regions = [];
        if (draft)
          regions.push(instanceRegion(runtime, session, draft, capture));
        for (const slot of use.slots)
          regions.push(slotRegion(runtime, session, slot, capture));
      }
      return regions.reduce((node, wrap) => wrap(node), output);
    },
  };
}

function storySource(source: unknown, session: RenderSession) {
  try {
    return invocationSource(
      source,
      session.sourceRoot,
      session.dependencyRoots,
      session.sourcePaths,
    );
  } catch {
    return undefined;
  }
}
