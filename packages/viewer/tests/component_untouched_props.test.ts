/**
 * The props of a component or a page that the reader did not change, and what
 * they add to the edit of another prop.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeProps } from "../src/components/codec.js";
import {
  editorState,
  noEdits,
  revalidated,
  withField,
} from "../src/shell/component_edits.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import {
  ENTRY_EDIT,
  requestOverrides,
  wantedOverrides,
} from "../src/shell/edit_overrides.js";

const STORY = "components/story";
const text = (value: string) => ({ supplied: true, value });
const set = (value: string) => ({ kind: "set", value });

/** A component whose page gives it `props` that its form cannot all hold. */
function supplied(
  props: Parameters<typeof encodeProps>[0],
  required: readonly string[] = [],
): ControlTarget {
  return {
    path: STORY,
    title: "Story",
    kind: "component",
    propSchema: {
      type: "object",
      additionalProperties: false,
      required: [...required],
      properties: {
        label: { type: "string", maxLength: 10 },
        hint: { type: "string" },
        size: { type: "string" },
        on: { type: "boolean" },
      },
    } as ControlTarget["propSchema"],
    props: encodeProps(props),
    controls: {
      label: { kind: "text", maxLength: 10 },
      hint: { kind: "text" },
      size: { kind: "select", options: [{ label: "Small", value: "s" }] },
      on: { kind: "boolean" },
    },
    controlOrder: ["label", "hint", "size", "on"],
    suppliedSlots: [],
    removed: false,
  };
}

test("a prop that the reader did not change neither stops nor joins a component's edit", () => {
  const cases = {
    "an undeclared prop": { className: "wide" },
    "a value outside the select options": { size: "xl" },
    "a number in a text field": { hint: 3 },
    "null in a text field": { hint: null },
    "an object in a text field": { hint: { id: 1 } },
    "a text in a switch": { on: "yes" },
  };
  for (const [name, props] of Object.entries(cases)) {
    const story = supplied({ label: "Continue", ...props });
    const edits = withField(noEdits("home"), "a", story, "label", text("Go"));
    const form = editorState(edits, "a", story);
    assert.deepEqual([form.errors, form.notice], [{}, undefined], name);
    assert.deepEqual([...form.edited], ["label"], name);
    assert.deepEqual(
      requestOverrides(wantedOverrides(edits.targets)).instances,
      { a: { componentPath: story.path, overrides: { label: set("Go") } } },
      name,
    );
  }
});

test("an untouched prop with the name of an inherited member stays out of an edit", () => {
  const named = (value: string, required: readonly string[]): ControlTarget => {
    const story = supplied({ label: "Continue", toString: value }, required);
    return {
      ...story,
      propSchema: {
        ...story.propSchema,
        properties: {
          ...story.propSchema.properties,
          toString: { type: "string" },
        },
      } as ControlTarget["propSchema"],
      controls: {
        ...story.controls,
        toString: { kind: "text" as const, maxLength: 4 },
      },
      controlOrder: [...story.controlOrder, "toString"],
    };
  };
  const label = { label: set("Go") };
  for (const required of [[], ["toString"]]) {
    const story = named("text", required);
    const edits = withField(noEdits("home"), "a", story, "label", text("Go"));
    assert.deepEqual([...editorState(edits, "a", story).edited], ["label"]);
    assert.deepEqual(wantedOverrides(edits.targets).get("a")?.overrides, label);
  }
  const page = named("longer", []);
  const edits = withField(
    noEdits("home"),
    ENTRY_EDIT,
    page,
    "label",
    text("Go"),
  );
  assert.deepEqual([...editorState(edits, ENTRY_EDIT, page).edited], ["label"]);
});

test("a component's unset prop that a republished schema requires does not render", () => {
  const props = { label: "Continue", hint: "Soon" };
  const unset = { supplied: false, value: "Soon" };
  const edits = withField(noEdits("home"), "a", supplied(props), "hint", unset);
  assert.deepEqual(wantedOverrides(edits.targets).get("a")?.overrides, {
    hint: { kind: "unset" },
  });
  const required = supplied(props, ["hint"]);
  const checked = revalidated(edits, "a", required);
  const form = editorState(checked, "a", required);
  assert.equal(form.notice, "invalid");
  assert.deepEqual(form.errors, { hint: "Enter an allowed value." });
  assert.deepEqual([...form.edited], ["hint"]);
  assert.equal(wantedOverrides(checked.targets).size, 0);
});

test("an untouched saved value of the page keeps its error and offers no Undo", () => {
  const page = supplied({ label: "Continue", size: "xl" });
  const edits = withField(
    noEdits("home"),
    ENTRY_EDIT,
    page,
    "label",
    text("Go"),
  );
  const form = editorState(edits, ENTRY_EDIT, page);
  assert.deepEqual(form.errors, { size: "Choose an available value." });
  assert.deepEqual([...form.edited], ["label"]);
  assert.equal(wantedOverrides(edits.targets).size, 0);
});

test("an untouched saved value of the page keeps its type", () => {
  const story = supplied({ label: "Continue", hint: 3 });
  const page = {
    ...story,
    propSchema: {
      ...story.propSchema,
      properties: {
        ...story.propSchema.properties,
        hint: { type: ["string", "number"] },
      },
    } as ControlTarget["propSchema"],
  };
  const edits = withField(
    noEdits("home"),
    ENTRY_EDIT,
    page,
    "label",
    text("Go"),
  );
  assert.deepEqual(editorState(edits, ENTRY_EDIT, page).errors, {});
  assert.deepEqual(requestOverrides(wantedOverrides(edits.targets)), {
    overrides: { label: set("Go") },
  });
});
