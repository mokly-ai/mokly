import assert from "node:assert/strict";
import { test } from "node:test";

import { decodeProps, encodeProps } from "../src/components/codec.js";
import type { ComponentRenderSuccess } from "../src/components/render_types.js";
import {
  editorState,
  hasEdits,
  noEdits,
  revalidated,
  withAccepted,
  withField,
  withoutField,
  withoutPreviews,
  withReset,
  type ComponentEdits,
} from "../src/shell/component_edits.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import {
  ENTRY_EDIT,
  requestOverrides,
  sameOverrides,
  wantedOverrides,
} from "../src/shell/edit_overrides.js";
import { propsBefore } from "../src/shell/edited_values.js";
import { editedLayers } from "../src/shell/layers_edited.js";

/** A component with two text props, as a page renders it. */
function component(
  path: string,
  props: Record<string, string> = { label: "Continue" },
): ControlTarget {
  return {
    path,
    title: path,
    kind: "component",
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        label: { type: "string", maxLength: 10 },
        hint: { type: "string" },
      },
    } as ControlTarget["propSchema"],
    props: encodeProps(props),
    controls: {
      label: { kind: "text", maxLength: 10 },
      hint: { kind: "text" },
    },
    controlOrder: ["label", "hint"],
    suppliedSlots: [],
    removed: false,
  };
}
const action = component("components/action");
const toolbar = component("components/toolbar", { label: "Actions" });
const text = (value: string) => ({ supplied: true, value });
const set = (value: string) => ({ kind: "set", value });
const preview: ComponentRenderSuccess = {
  renderId: "r-1",
  revision: 2,
  previewUrl: "/mokly-viewer/components/renders/r-1/index.html",
  props: {},
  usage: { status: "ready", instances: [], slots: [], ranges: [] },
};
/** The edits after a render of all of them showed on the one frame. */
const rendered = (edits: ComponentEdits) =>
  withAccepted(edits, wantedOverrides(edits.targets), [
    ["mobile/light", preview],
  ]);

test("one render takes the edits of the page and of each component on it", () => {
  let edits = noEdits("home");
  edits = withField(edits, ENTRY_EDIT, component("home"), "label", text("Hi"));
  edits = withField(edits, "a", action, "label", text("Go"));
  edits = withField(edits, "t", toolbar, "hint", text("Quick"));
  assert.deepEqual(requestOverrides(wantedOverrides(edits.targets)), {
    overrides: { label: set("Hi") },
    instances: {
      a: { componentPath: action.path, overrides: { label: set("Go") } },
      t: { componentPath: toolbar.path, overrides: { hint: set("Quick") } },
    },
  });
  // Without an edit inside the page, the request names no instances.
  const own = wantedOverrides(withReset(withReset(edits, "a"), "t").targets);
  assert.deepEqual(requestOverrides(own), {
    overrides: { label: set("Hi") },
  });
});

test("Reset and Undo take back one component's edit, and keep the others", () => {
  let edits = withField(noEdits("home"), "a", action, "label", text("Go"));
  edits = withField(edits, "a", action, "hint", text("Soon"));
  edits = withField(edits, "t", toolbar, "label", text("Quick"));
  const undone = withoutField(edits, "a", action, "label");
  assert.deepEqual([...editorState(undone, "a", action).edited], ["hint"]);
  assert.equal(editorState(undone, "a", action).notice, undefined);
  const reset = withReset(edits, "a");
  assert.equal(editorState(reset, "a", action).edited.size, 0);
  assert.equal(editorState(reset, "a", action).notice, "restored");
  assert.deepEqual([...editorState(reset, "t", toolbar).edited], ["label"]);
  assert.equal(editorState(reset, "t", toolbar).notice, undefined);
  assert.equal(hasEdits(reset), true);
  assert.equal(hasEdits(withReset(reset, "t")), false);
});

test("a field that shows its saved value again is no edit", () => {
  const typed = withField(noEdits("s"), "a", action, "label", text("Go"));
  const back = withField(typed, "a", action, "label", text("Continue"));
  assert.equal(hasEdits(back), false);
  // A value under a cleared field does not count.
  const cleared = withField(noEdits("s"), "a", action, "hint", {
    supplied: false,
    value: "typed",
  });
  assert.equal(hasEdits(cleared), false);
});

test("an invalid value keeps the component's last rendered props, and leaves the others to render", () => {
  let edits = rendered(
    withField(noEdits("home"), "a", action, "label", text("Go")),
  );
  edits = withField(edits, "a", action, "label", text("Much too long"));
  const form = editorState(edits, "a", action);
  assert.equal(form.notice, "invalid");
  assert.deepEqual(form.errors, { label: "Enter up to 10 characters." });
  assert.equal(
    sameOverrides(wantedOverrides(edits.targets), edits.rendered),
    true,
  );
  edits = withField(edits, "t", toolbar, "label", text("Quick"));
  assert.deepEqual(requestOverrides(wantedOverrides(edits.targets)).instances, {
    a: { componentPath: action.path, overrides: { label: set("Go") } },
    t: { componentPath: toolbar.path, overrides: { label: set("Quick") } },
  });
  // A failed render of all edits says so on each form without a cause of its own.
  const failed: ComponentEdits = { ...edits, notice: "failed" };
  assert.equal(editorState(failed, "a", action).notice, "invalid");
  assert.equal(editorState(failed, "t", toolbar).notice, "failed");
  assert.equal(
    editorState(failed, "other", component("components/other")).notice,
    undefined,
  );
});

test("the saved props of a component stay known while the render reports the edited ones", () => {
  const edits = rendered(
    withField(noEdits("home"), "a", action, "label", text("Go")),
  );
  const shown = encodeProps({ label: "Go" });
  assert.deepEqual(decodeProps(propsBefore(edits, "a", shown)), {
    label: "Continue",
  });
  // The preview still shows the edit after Reset, until its views change.
  const reset = withReset(edits, "a");
  assert.deepEqual(decodeProps(propsBefore(reset, "a", shown)), {
    label: "Continue",
  });
  const settled = withoutPreviews(reset);
  assert.equal(propsBefore(settled, "a", action.props), action.props);
});

test("a prop that had no value has none again after its edit", () => {
  const edits = rendered(
    withField(noEdits("home"), "a", action, "hint", text("Soon")),
  );
  const shown = encodeProps({ label: "Continue", hint: "Soon" });
  assert.deepEqual(decodeProps(propsBefore(edits, "a", shown)), {
    label: "Continue",
  });
});

test("the saved props stay known while only the edit or only its preview remains", () => {
  const edited = rendered(
    withField(noEdits("home"), "a", action, "hint", text("Soon")),
  );
  const shown = encodeProps({ label: "Continue", hint: "Soon" });
  const expired = rendered(withoutPreviews(edited));
  assert.deepEqual(decodeProps(propsBefore(expired, "a", shown)), {
    label: "Continue",
  });
  // The invalid label keeps the last preview, which shows the undone hint.
  let edits = withField(edited, "a", action, "label", text("Much too long"));
  edits = withoutField(edits, "a", action, "hint");
  edits = rendered(withField(edits, "t", toolbar, "label", text("Quick")));
  assert.deepEqual(decodeProps(propsBefore(edits, "a", shown)), {
    label: "Continue",
  });
});

test("a prop with an inherited name follows its component again after its undo", () => {
  const named = (value: string): ControlTarget => ({
    ...action,
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        label: { type: "string" },
        toString: { type: "string" },
      },
    } as unknown as ControlTarget["propSchema"],
    props: encodeProps({ label: "Continue", toString: value }),
    controls: {
      label: { kind: "text" as const },
      toString: { kind: "text" as const },
    },
    controlOrder: ["label", "toString"],
  });
  const shown = named("Old");
  let edits = withField(noEdits("home"), "a", shown, "label", text("Go"));
  edits = withField(edits, "a", shown, "toString", text("Typed"));
  edits = rendered(withoutField(edits, "a", shown, "toString"));
  assert.deepEqual(
    decodeProps(propsBefore(edits, "a", named("New").props)),
    decodeProps(named("New").props),
  );
});

test("a republished component checks the edit again", () => {
  const edits = withField(noEdits("s"), "a", action, "label", text("Go"));
  const same = { ...action, props: encodeProps({ label: "Go" }) };
  assert.equal(hasEdits(revalidated(edits, "a", same)), false);
  assert.equal(revalidated(edits, "t", toolbar), edits);
});

test("the Layers tree marks the edited page or variant row, and each edited component", () => {
  const edits = withField(
    withField(noEdits("s"), ENTRY_EDIT, action, "label", text("Go")),
    "t",
    toolbar,
    "label",
    text("Quick"),
  );
  assert.deepEqual(editedLayers(edits.targets, action), {
    entry: true,
    instances: new Set(["t"]),
    row: action.path,
  });
  assert.deepEqual(
    editedLayers(edits.targets, { kind: "screen", path: "home" }).row,
    undefined,
  );
  assert.deepEqual(editedLayers(noEdits("s").targets, undefined), {
    entry: false,
    instances: new Set(),
    row: undefined,
  });
});
