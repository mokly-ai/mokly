/** The Props panel of a saved variant, as the panel's tests render it. */

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PropSchema } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import {
  ComponentControlsPanel,
  type ControlsFocus,
} from "../src/shell/component_controls_panel.js";
import type {
  ControlsMode,
  ShownProps,
} from "../src/shell/component_controls_state.js";
import {
  editorState,
  noEdits,
  type ComponentEditorState,
} from "../src/shell/component_edits.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import { ENTRY_EDIT } from "../src/shell/edit_overrides.js";

/** Default, with an optional hint that it leaves out. */
export const target: ControlTarget = {
  path: "components/action/default",
  title: "Default",
  kind: "component",
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label"],
    properties: { label: { type: "string" }, hint: { type: "string" } },
  } as unknown as PropSchema,
  props: encodeProps({ label: "Continue" }),
  controls: { hint: { kind: "text" }, label: { kind: "text" } },
  controlOrder: ["hint", "label"],
  suppliedSlots: [],
  removed: false,
};
const saved = editorState(noEdits("s"), ENTRY_EDIT, target);
/** An edit of one prop. */
export const edited: ReadonlySet<string> = new Set(["label"]);
export const actions = {
  onChange: () => undefined,
  onReset: () => undefined,
  onRetry: () => undefined,
  onStart: () => undefined,
  onUndo: () => undefined,
};

/**
 * The panel of `mode` with `state`. Its frames show the saved props unless
 * `preview` says that they show an edit that rendered.
 */
export function panel(
  mode: ControlsMode,
  state: Partial<ComponentEditorState> = {},
  {
    focus,
    preview = "saved",
    shown = target,
  }: {
    focus?: (name: ControlsFocus) => () => undefined;
    preview?: ShownProps;
    shown?: ControlTarget;
  } = {},
) {
  return ComponentControlsPanel({
    ...actions,
    ...(focus ? { focus } : {}),
    mode,
    preview,
    state: { ...saved, ...state },
    target: shown,
  });
}

export const html = (...input: Parameters<typeof panel>) =>
  renderToStaticMarkup(panel(...input));

/**
 * The texts of the panel's buttons, in their order; an Undo has only an icon.
 * `@mokly/ui` tests that each button reports its press.
 */
export function buttons(node: ReactNode): string[] {
  return [
    ...renderToStaticMarkup(node).matchAll(/<button[^>]*>(.*?)<\/button>/g),
  ].map((match) => match[1]!.replace(/<[^>]+>/g, ""));
}
