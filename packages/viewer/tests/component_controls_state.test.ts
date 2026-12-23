import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeProps } from "../src/components/codec.js";
import {
  ComponentRenderError,
  type ComponentRenderSuccess,
  type RenderErrorCode,
} from "../src/components/render_types.js";
import {
  draftNotice,
  withRenderFailure,
} from "../src/shell/component_controls_state.js";
import {
  editorState,
  noEdits,
  withField,
  withoutPreviews,
  withReset,
  type ComponentEdits,
} from "../src/shell/component_edits.js";
import {
  WHOLE_PROPS_ERROR,
  type ControlTarget,
} from "../src/shell/control_values.js";
import { ENTRY_EDIT } from "../src/shell/edit_overrides.js";

const preview: ComponentRenderSuccess = {
  renderId: "r-1",
  revision: 2,
  previewUrl: "/mokly-viewer/components/renders/r-1/index.html",
  props: {},
  usage: { status: "ready", instances: [], slots: [], ranges: [] },
};
/** The component as its saved props give it at one render of the viewer. */
const saved = (label: string): ControlTarget => ({
  path: "components/action",
  title: "Action",
  kind: "component",
  propSchema: {
    type: "object",
    additionalProperties: false,
    properties: { label: { type: "string" } },
  } as ControlTarget["propSchema"],
  props: encodeProps({ label }),
  controls: { label: { kind: "text" } },
  controlOrder: ["label"],
  suppliedSlots: [],
  removed: false,
});
const draft = { label: { supplied: true, value: "Get started" } };
const edited: ComponentEdits = {
  ...withField(
    noEdits("s"),
    ENTRY_EDIT,
    saved("Continue"),
    "label",
    draft.label,
  ),
  notice: "pending",
  previews: new Map([["mobile/light", preview]]),
};
/** The fields that the form shows of the edits. */
const shownDraft = (state: ComponentEdits, label = "Continue") =>
  editorState(state, ENTRY_EDIT, saved(label)).draft;

test("saved props start without a notice or edits", () => {
  const state = noEdits("s");
  const form = editorState(state, ENTRY_EDIT, saved("Continue"));
  assert.equal(form.notice, undefined);
  assert.equal(form.edited.size, 0);
  assert.equal(state.previews.size, 0);
});

test("Serve's 400 means the values fail together, whatever its message", () => {
  const rejected = withRenderFailure(
    edited,
    new ComponentRenderError(
      "invalid-input",
      "Check the prop values and their allowed limits.",
    ),
  );
  assert.equal(rejected.notice, "invalid-together");
  assert.equal(rejected.previews, edited.previews);
  assert.deepEqual(Object.keys(rejected).sort(), Object.keys(edited).sort());
});

test("a 409 stays pending until the render after the new revision", () => {
  const state = withRenderFailure(
    edited,
    new ComponentRenderError("stale-revision", "The catalogue changed."),
  );
  assert.equal(state.notice, "pending");
  assert.equal(state.previews, edited.previews);
  assert.deepEqual(shownDraft(state), draft);
});

test("other failures keep the edits and the preview and offer Try again", () => {
  const failed = (code: RenderErrorCode | "invalid-response") =>
    withRenderFailure(edited, new ComponentRenderError(code, "diagnostic"));
  for (const code of [
    "forbidden",
    "unknown-entry",
    "method",
    "expired",
    "too-large",
    "render-failed",
    "capacity",
    "invalid-response",
  ] as const) {
    const state = failed(code);
    assert.equal(state.notice, "failed", code);
    assert.equal(state.previews, edited.previews, code);
    assert.deepEqual(shownDraft(state), draft, code);
  }
  assert.equal(
    withRenderFailure(edited, new TypeError("offline")).notice,
    "failed",
  );
});

test("an expired preview shows the saved props and keeps the edits", () => {
  const state = { ...withoutPreviews(edited), notice: "expired" as const };
  assert.equal(state.previews.size, 0);
  const form = editorState(state, ENTRY_EDIT, saved("Continue"));
  assert.equal(form.notice, "expired");
  assert.deepEqual([...form.edited], ["label"]);
  assert.deepEqual(form.draft, draft);
});

test("a rejected draft highlights its fields, or says its values fail together", () => {
  assert.equal(draftNotice({ label: "Enter up to 5 characters." }), "invalid");
  assert.equal(
    draftNotice({
      [WHOLE_PROPS_ERROR]: "These values are not valid together.",
    }),
    "invalid-together",
  );
});

test("edits and a reset confirmation outlive the target built on each render", () => {
  assert.deepEqual(shownDraft(edited, "Next"), draft);
  const restored = withReset(edited, ENTRY_EDIT);
  const form = editorState(restored, ENTRY_EDIT, saved("Next"));
  assert.equal(form.notice, "restored");
  assert.equal(form.edited.size, 0);
  assert.deepEqual(form.draft, { label: { supplied: true, value: "Next" } });
});
