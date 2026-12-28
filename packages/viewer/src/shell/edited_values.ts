/** The values that the edited props of each instance had before their edit. */

import type {
  ComponentWireProps,
  ComponentWireValue,
} from "../components/prop_types.js";

import type { ComponentEdits } from "./component_edits.js";
import type { ControlTarget } from "./control_values.js";
import type { EditOverrides } from "./edit_overrides.js";

/**
 * The values that the shown view gave each instance's edited props before
 * the edit. The usage of a render reports the edited values instead.
 */
export type ValuesBefore = ReadonlyMap<
  string,
  ReadonlyMap<string, ComponentWireValue | undefined>
>;

/**
 * The props of a target before its edit: `props`, which the shown view gives
 * it, with each edited prop at the value that it had.
 */
export function propsBefore(
  edits: ComponentEdits,
  key: string,
  props: ComponentWireProps,
): ComponentWireProps {
  const saved = edits.saved.get(key);
  if (!saved?.size) return props;
  const before = new Map<string, ComponentWireValue | undefined>([
    ...Object.entries(props),
    ...saved,
  ]);
  return Object.fromEntries(
    [...before].flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value]],
    ),
  );
}

/** Keep the value of each newly edited prop of an instance. */
export function capturedValues(
  saved: ValuesBefore,
  key: string,
  target: ControlTarget,
  names: readonly string[],
): ValuesBefore {
  const known = saved.get(key);
  const added = names.filter((name) => !known?.has(name));
  if (!added.length) return saved;
  const values = new Map(known);
  const props = new Map(Object.entries(target.props));
  for (const name of added) values.set(name, props.get(name));
  return new Map(saved).set(key, values);
}

/** The kept values that a shown or an entered edit still hides. */
export function keptValues(
  { saved, targets }: ComponentEdits,
  rendered: EditOverrides,
): ValuesBefore {
  return new Map(
    [...saved].flatMap(([key, values]) => {
      const kept = [...values].filter(
        ([name]) =>
          Object.hasOwn(targets.get(key)?.draft ?? {}, name) ||
          Object.hasOwn(rendered.get(key)?.overrides ?? {}, name),
      );
      return kept.length ? [[key, new Map(kept)] as const] : [];
    }),
  );
}
