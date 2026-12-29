import type { ReactNode } from "react";

import { validatePropValues } from "@mokly/viewer/data";

import { SidecarError, detail } from "../sidecar/errors.js";

import { clonePlainData, copyData } from "./data.js";
import { withAuthoringErrors } from "./errors.js";
import { editedValues, instanceEdit } from "./instance-edits.js";
import { resolveWrapperInstanceId } from "./instance-names.js";
import { validateDestination } from "./links.js";
import type { AuthoringRuntime, DefinitionData, Owner } from "./runtime.js";
import { wrapperBrand } from "./runtime.js";
import {
  rememberedSlot,
  rememberSlot,
  slotRegion,
  suppliedSlot,
} from "./supplied-slots.js";
import {
  instancePlacement,
  instanceProps,
  invocationSource,
  renderInstance,
  useRecord,
} from "./usage.js";

/** Render an adapter under instance ownership, while slots retain input ownership. */
export function componentWrapper(definition: object, data: DefinitionData) {
  const runtime = data.runtime;
  const React = runtime.react;
  function Component(input: Record<string, unknown>): ReactNode {
    const { session, parent, path } = withAuthoringErrors(() => {
      const session = runtime.session();
      const parent =
        React.useContext(runtime.contexts.owner) ?? session.nestedOwner;
      const registered = session.registrations.get(definition);
      if (!registered)
        throw new Error(
          `unexported component ${data.input.title} from ${data.source ?? "unknown module"}${session.registrations.split(definition, data.source)}`,
        );
      if (!registered.path)
        throw new Error(
          `component ${registered.handle} requires its resolved catalogue path`,
        );
      validateDestination(registered.path);
      return { session, parent, path: registered.path };
    });
    const { moklyInstance, __moklySource, __moklyKey, ...supplied } = input;
    return withAuthoringErrors(() => {
      const local = resolveWrapperInstanceId(
        path.split("/").at(-1)!,
        parent.seen,
        moklyInstance,
        __moklyKey,
      );
      const names = (data.input.slots ?? []) as string[];
      const entries = Object.entries(supplied);
      const readSource = () =>
        invocationSource(
          __moklySource,
          session.sourceRoot,
          session.dependencyRoots,
          session.sourcePaths,
        );
      const props = Object.fromEntries(
        entries.filter(([name]) => !names.includes(name)),
      );
      let copied: Record<string, unknown> | undefined;
      const readProps = () =>
        (copied ??= copyData(props) as Record<string, unknown>);
      const { placement, remember } = instancePlacement(
        session,
        parent,
        local,
        () => ({
          record: useRecord(
            path,
            instanceProps(readProps()).propsKey,
            readSource(),
          ),
          sources: new Map(
            entries
              .filter(([name]) => names.includes(name))
              .map(([name, value]) => [name, rememberedSlot(value)?.draft.key]),
          ),
        }),
      );
      const slotProps: Record<string, ReactNode> = {};
      for (const [name, value] of entries)
        if (names.includes(name))
          slotProps[name] = wrapSlot(
            runtime,
            value as ReactNode,
            parent,
            placement.key,
            placement.regionId,
            name,
          );
      const normalized = readProps();
      const edit = instanceEdit(session, placement.key, path);
      const suppliedKey = edit && instanceProps(normalized).propsKey;
      if (edit) {
        for (const name of edit.unset) delete normalized[name];
        Object.assign(normalized, editedValues(edit));
      }
      // The core accepted this definition before it installed render bindings.
      const schema = data.input.propSchema as Parameters<
        typeof validatePropValues
      >[0];
      try {
        validatePropValues(schema, normalized, path);
      } catch (error) {
        throw new SidecarError(
          "component-props",
          `${session.location}: ${detail(error)}`,
        );
      }
      const source = readSource();
      const draft = {
        ...placement,
        componentPath: path,
        ...instanceProps(normalized),
        ...(source ? { source } : {}),
      };
      remember(draft, suppliedKey ?? draft.propsKey);
      const render = data.input.render as (
        props: Record<string, unknown>,
        context: unknown,
      ) => ReactNode;
      function Adapter() {
        return render(
          { ...(clonePlainData(normalized) as object), ...slotProps },
          session.context,
        );
      }
      const capture = React.useContext(runtime.contexts.styles);
      return renderInstance(
        runtime,
        session,
        draft,
        parent,
        React.createElement(Adapter),
        capture,
      );
    });
  }
  Object.defineProperty(Component, wrapperBrand, { value: true });
  return Component;
}

function wrapSlot(
  runtime: AuthoringRuntime,
  node: ReactNode,
  parent: Owner,
  instance: string,
  region: string,
  name: string,
): ReactNode {
  const React = runtime.react;
  const session = runtime.session();
  const placement = suppliedSlot(
    session,
    parent,
    instance,
    region,
    name,
    rememberedSlot(node),
  );
  function Slot() {
    return withAuthoringErrors(() => {
      const capture = React.useContext(runtime.contexts.styles);
      const surrounding = React.useContext(runtime.contexts.owner);
      return slotRegion(
        runtime,
        session,
        placement,
        capture,
        surrounding,
      )(node);
    });
  }
  const wrapped = React.createElement(Slot);
  rememberSlot(wrapped, placement);
  return wrapped;
}
