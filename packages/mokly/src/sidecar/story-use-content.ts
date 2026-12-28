import { withAuthoringErrors } from "../authoring/errors.js";
import { firstFreeId } from "../authoring/instance-names.js";
import type {
  AuthoringRuntime,
  Owner,
  RenderSession,
} from "../authoring/runtime.js";
import {
  rememberedSlot,
  rememberSlot,
  slotRegion,
  suppliedSlot,
  type SlotPlacement,
} from "../authoring/supplied-slots.js";

import { storyComponentType } from "./story-components.js";
import { projectStoryContent } from "./story-content-values.js";
import type { IsElement } from "./story-element-props.js";
import {
  readProps,
  settledProps,
  withProps,
  type ContentElements,
} from "./story-prop-reads.js";
import { mirrorStatics } from "./story-use-bindings.js";
import {
  storyInvocation,
  type CreateSuppliedElement,
  type Element,
  type Invocation,
  type Props,
} from "./story-use-invocation.js";

interface ContentReceiver {
  key: string;
  regionId: string;
}

type ReadInvocation = (props: object) => Invocation | undefined;

/** Name each element of the content of one use. */
function slotNames(): (element: Element, prop: string, at: string) => string {
  const names = new Set<string>();
  return (element, prop, at) => {
    const label = element.key ?? at;
    const base = `${prop}-${label}`.toWellFormed().replaceAll("\0", "�");
    const name = firstFreeId(base, names);
    names.add(name);
    return name;
  };
}

function forwardedSlot(
  element: Element,
  readInvocation: ReadInvocation,
): SlotPlacement | undefined {
  return (
    readInvocation(element.props)?.slots.at(-1) ??
    rememberedSlot(element) ??
    rememberedSlot(element.type)
  );
}

/** The slot that each content slot of a use forwards, by slot name. */
export function forwardedSlots(
  isElement: IsElement,
  props: Props,
  readInvocation: ReadInvocation,
  elements: ContentElements,
): Map<string, string | undefined> {
  const name = slotNames();
  const slots = new Map<string, string | undefined>();
  for (const [prop, value] of Object.entries(props))
    projectStoryContent(value, isElement, (supplied, at) => {
      const element = elements.read(supplied);
      const source = forwardedSlot(element, readInvocation)?.draft.key;
      slots.set(name(element, prop, at), source);
      return element;
    });
  return slots;
}

export function storyUseContent(
  runtime: AuthoringRuntime,
  session: RenderSession,
  props: Props,
  parent: Owner,
  receiver: ContentReceiver,
  instrumented: (type: object) => boolean,
  create: CreateSuppliedElement,
  readInvocation: ReadInvocation,
  elements: ContentElements,
): Props {
  const React = runtime.react;
  const slotName = slotNames();

  function elementSlot(supplied: Element, prop: string, at: string): Element {
    const element = elements.read(supplied);
    const type = element.type;
    const carried = readInvocation(element.props);
    const slot = suppliedSlot(
      session,
      parent,
      receiver.key,
      receiver.regionId,
      slotName(element, prop, at),
      forwardedSlot(element, readInvocation),
    );
    if (storyComponentType(type) && instrumented(type)) {
      const original = carried ?? {
        type,
        key: element.key,
        source: undefined,
        slots: [],
      };
      const attachment = { ...original, slots: [...original.slots, slot] };
      const marked = create(
        type,
        Object.assign(readProps(element.props, supplied.props), {
          [storyInvocation]: attachment,
        }),
        element.key ?? undefined,
        element,
      );
      rememberSlot(marked, slot);
      return marked;
    }
    const original = withProps(element, settledProps(element.props));
    const Mirror = mirrorStatics((injected) => {
      const output = React.cloneElement(original, injected);
      return withAuthoringErrors(() => {
        const capture = React.useContext(runtime.contexts.styles);
        return slotRegion(runtime, session, slot, capture)(output);
      });
    }, type);
    rememberSlot(Mirror, slot);
    return create(
      Mirror,
      readProps(element.props, supplied.props),
      element.key ?? undefined,
      element,
    );
  }

  const output: Props = { ...props };
  for (const [prop, value] of Object.entries(props)) {
    const projected = projectStoryContent(
      value,
      React.isValidElement,
      (element, position) => elementSlot(element, prop, position),
    );
    if (!projected) continue;
    Object.defineProperty(output, prop, {
      ...Object.getOwnPropertyDescriptor(output, prop),
      value: projected,
    });
  }
  return output;
}

export function originalSlot(
  slots: readonly SlotPlacement[],
): Owner | undefined {
  const last = slots.at(-1);
  return last && { ...last.owner, seen: new Set<string>() };
}
