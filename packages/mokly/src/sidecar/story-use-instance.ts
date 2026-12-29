import type { ReactNode } from "react";

import { withAuthoringErrors } from "../authoring/errors.js";
import { editedValues, instanceEdit } from "../authoring/instance-edits.js";
import { resolveInstanceId } from "../authoring/instance-names.js";
import type { AuthoringRuntime, RenderSession } from "../authoring/runtime.js";
import { slotRegion, supplierStyleOwner } from "../authoring/supplied-slots.js";
import {
  instancePlacement,
  instanceProps,
  instanceRegion,
  invocationSource,
  useRecord,
} from "../authoring/usage.js";
import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";

import type { Generation } from "./bundle.js";
import { type FailedReads, readContent } from "./story-prop-reads.js";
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

/**
 * Prepare one use. A read of the props can run the author's code, so each read
 * comes before the code that marks Mokly's own errors.
 */
export function prepareStoryUse(
  generation: Generation,
  scope: StoryUseScope,
  input: Props,
  use: Invocation,
  instrumented: (type: object) => boolean,
  create: CreateSuppliedElement,
  readInvocation: (props: object) => Invocation | undefined,
  failed: FailedReads,
  keepUse: (from: object, to: object) => void,
): PreparedStoryUse {
  failed.check(input);
  const { [storyInvocation]: _invocation, ...props } = input;
  const React = scope.runtime.react;
  const { session, component } = withAuthoringErrors(() => {
    const session = React.use(scope.runtime.contexts.session);
    const component =
      session && generation.bindings
        ? generation.storyComponents.entry(
            scope.folder,
            use.type,
            session.storyComponentHandle,
          )
        : undefined;
    return { session, component };
  });
  if (!session)
    return { props, run: (body) => body(), finish: (output) => output };
  const clean = component?.contentSlots
    ? readContent(props, React.isValidElement, failed, keepUse)
    : props;
  return withAuthoringErrors(() =>
    placeStoryUse(
      generation,
      scope,
      session,
      component,
      clean,
      use,
      instrumented,
      create,
      readInvocation,
    ),
  );
}

function placeStoryUse(
  generation: Generation,
  { runtime, folder }: StoryUseScope,
  session: RenderSession,
  component: ReturnType<Generation["storyComponents"]["entry"]>,
  clean: Props,
  use: Invocation,
  instrumented: (type: object) => boolean,
  create: CreateSuppliedElement,
  readInvocation: (props: object) => Invocation | undefined,
): PreparedStoryUse {
  const React = runtime.react;
  const surrounding = React.use(runtime.contexts.owner);
  const capture = React.use(runtime.contexts.styles);
  const supplier = originalSlot(use.slots, surrounding);
  const parent = supplier ?? surrounding ?? session.nestedOwner;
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
    let saved: ReturnType<typeof record> | undefined;
    const readSaved = () => (saved ??= record(clean));
    const { placement, remember } = instancePlacement(
      session,
      parent,
      local,
      () => ({
        record: useRecord(componentPath, readSaved().propsKey, source),
        sources: component.contentSlots
          ? forwardedSlots(React.isValidElement, clean, readInvocation)
          : new Map(),
      }),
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
      ...(edit ? record(effective) : readSaved()),
      ...(source ? { source } : {}),
    };
    remember(draft, readSaved().propsKey);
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
          regions.push(
            instanceRegion(runtime, session, draft, parent, capture),
          );
        for (const slot of use.slots)
          regions.push(
            slotRegion(runtime, session, slot, capture, surrounding),
          );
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
