/** The edits of one Action on a page, whose schemas a test changes. */

import type { ComponentControl } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import type { ComponentSchemaState } from "../src/shell/component_details.js";
import {
  checkedEdits,
  checkedOverrides,
} from "../src/shell/component_edit_checks.js";
import {
  noEdits,
  withAccepted,
  withField,
  type ComponentEdits,
} from "../src/shell/component_edits.js";
import { instanceTarget } from "../src/shell/component_instance_target.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import { wantedOverrides } from "../src/shell/edit_overrides.js";

export const ACTION = "components/action";
export const KEY = "a";
export const text = (value: string) => ({ supplied: true, value });

/** The schema of a component whose props have these types and controls. */
export function ready(
  detailId: string,
  props: Record<string, readonly [type: string, control: ComponentControl]>,
): Extract<ComponentSchemaState, { status: "ready" }> {
  const entries = Object.entries(props);
  return {
    status: "ready",
    detailId,
    schema: {
      propSchema: {
        type: "object",
        additionalProperties: false,
        properties: Object.fromEntries(
          entries.map(([name, [type]]) => [name, { type }]),
        ),
      } as ControlTarget["propSchema"],
      controls: Object.fromEntries(
        entries.map(([name, [, control]]) => [name, control]),
      ),
      controlOrder: Object.keys(props),
    },
  };
}

export const SAVED = { label: "Open", count: "1" };
export const FIRST = ready("1", {
  label: ["string", { kind: "text" }],
  count: ["string", { kind: "text" }],
});

/** An edit of the Action, checked against its first schema. */
export function edited(name: string, value: string, edits = noEdits("home")) {
  const target = instanceTarget(edits, KEY, ACTION, FIRST, encodeProps(SAVED));
  return withField(edits, KEY, target, name, text(value));
}

/** The edits after an accepted render of all their overrides. */
export const accepted = (edits: ComponentEdits) =>
  withAccepted(edits, wantedOverrides(edits.targets), [
    [
      "mobile/light",
      {
        renderId: "r-1",
        revision: 1,
        previewUrl: "/mokly-viewer/components/renders/r-1/index.html",
        props: {},
        usage: { status: "ready", instances: [], slots: [], ranges: [] },
      },
    ],
  ]);

/** The edits after a check against another state of the Action. */
export const after = (edits: ComponentEdits, state: ComponentSchemaState) =>
  checkedEdits(edits, undefined, () => state);

export const overridesOf = (
  edits: ComponentEdits,
  state: ComponentSchemaState,
) => checkedOverrides(edits, () => state).get(KEY)?.overrides;
