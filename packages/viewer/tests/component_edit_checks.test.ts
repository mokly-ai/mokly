/** Which edits a render can take after a publication, outside React. */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentControl } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import {
  checkedEdits,
  checkedOverrides,
  dueChecks,
  waitingEdits,
} from "../src/shell/component_edit_checks.js";
import {
  editorState,
  noEdits,
  withAccepted,
  withField,
  type ComponentEdits,
} from "../src/shell/component_edits.js";
import { instanceTarget } from "../src/shell/component_instance_target.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import { ENTRY_EDIT } from "../src/shell/edit_overrides.js";

import {
  accepted,
  ACTION,
  after,
  edited,
  FIRST,
  KEY,
  overridesOf,
  ready,
  SAVED,
  text,
} from "./component_edit_state.js";

test("an edit under an unchanged schema asks for no check", () => {
  const edits = edited("label", "Go");
  assert.equal(
    dueChecks(edits, () => FIRST),
    "",
  );
  assert.deepEqual(overridesOf(edits, FIRST), {
    label: { kind: "set", value: "Go" },
  });
});

test("another kind of control keeps an edit only when the same value fits", () => {
  const select: ComponentControl = {
    kind: "select",
    options: [
      { label: "Close", value: "Close" },
      { label: "Go", value: "Go" },
    ],
  };
  const second = ready("2", {
    label: ["string", select],
    count: ["number", { kind: "number" }],
  });
  const edits = edited("count", "2", edited("label", "Go"));
  assert.notEqual(
    dueChecks(edits, () => second),
    "",
  );
  const checked = after(edits, second);
  assert.equal(
    dueChecks(checked, () => second),
    "",
  );
  assert.deepEqual(checked.targets.get(KEY)?.draft, { label: text("1") });
  assert.deepEqual(overridesOf(checked, second), {
    label: { kind: "set", value: "Go" },
  });
});

test("a select without the edited option keeps the edit and shows its error", () => {
  const options = (...values: string[]): ComponentControl => ({
    kind: "select",
    options: values.map((value) => ({ label: value, value })),
  });
  const first = ready("1", { size: ["string", options("s", "m", "l")] });
  const second = ready("2", { size: ["string", options("s", "m")] });
  const target = instanceTarget(noEdits("home"), KEY, ACTION, first);
  const edits = withField(noEdits("home"), KEY, target, "size", text("2"));
  const checked = after(edits, second);
  const form = editorState(
    checked,
    KEY,
    instanceTarget(checked, KEY, ACTION, second),
  );
  assert.deepEqual(form.errors, { size: "Choose an available value." });
  assert.equal(overridesOf(checked, second), undefined);

  const third = ready("3", { size: ["string", options("l", "s")] });
  const again = after(checked, third);
  assert.deepEqual(again.targets.get(KEY)?.draft, { size: text("0") });
  assert.deepEqual(overridesOf(again, third), {
    size: { kind: "set", value: "l" },
  });
});

test("a check decides each prop on its own, and an invalid one falls back to its last render", () => {
  const limited = (id: string, max: number) =>
    ready(id, {
      label: ["string", { kind: "text", maxLength: max }],
      count: ["string", { kind: "text" }],
    });
  const typed = edited("label", "Go on", accepted(edited("label", "Go")));
  const both = edited("count", "2", typed);
  const count = { count: { kind: "set", value: "2" } };
  assert.deepEqual(overridesOf(after(both, limited("2", 3)), limited("2", 3)), {
    ...count,
    label: { kind: "set", value: "Go" },
  });
  assert.deepEqual(
    overridesOf(after(both, limited("3", 1)), limited("3", 1)),
    count,
  );
  const numbers = ready("4", {
    label: ["number", { kind: "number" }],
    count: ["string", { kind: "text" }],
  });
  const digits = edited("label", "x", accepted(edited("label", "7")));
  const dropped = after(edited("count", "2", digits), numbers);
  assert.deepEqual(overridesOf(dropped, numbers), count);
});

test("a check under the same rules keeps the last rendered props of an invalid edit", () => {
  const limited = (id: string) =>
    ready(id, {
      label: ["string", { kind: "text", maxLength: 5 }],
      count: ["string", { kind: "text" }],
    });
  const type = (edits: ComponentEdits, name: string, value: string) => {
    const known = limited("1");
    const target = instanceTarget(edits, KEY, ACTION, known);
    return withField(edits, KEY, target, name, text(value));
  };
  const invalid = type(
    accepted(type(noEdits("home"), "count", "2")),
    "label",
    "Too long",
  );
  const checked = after(type(invalid, "count", "3"), limited("2"));
  assert.deepEqual(overridesOf(checked, limited("2")), {
    count: { kind: "set", value: "2" },
  });
});

test("a render of another edit keeps the last rendered value of a waiting one", () => {
  const typed = edited("label", "Too long", accepted(edited("label", "Go")));
  const partial = withAccepted(typed, new Map(), []);
  const narrow = ready("2", {
    label: ["string", { kind: "text", maxLength: 3 }],
    count: ["string", { kind: "text" }],
  });
  assert.deepEqual(overridesOf(after(partial, narrow), narrow), {
    label: { kind: "set", value: "Go" },
  });
});

test("the page's own edit keeps its valid values under a narrower limit", () => {
  const page = (maxLength: number): ControlTarget => {
    const { schema } = ready("page", {
      label: ["string", { kind: "text", maxLength }],
      count: ["string", { kind: "text" }],
    });
    return {
      ...schema,
      kind: "screen",
      path: "home",
      title: "Home",
      props: encodeProps({ label: "Hi", count: "1" }),
      removed: false,
      suppliedSlots: [],
    };
  };
  let edits = noEdits("home");
  edits = withField(edits, ENTRY_EDIT, page(10), "label", text("Welcome"));
  edits = withField(edits, ENTRY_EDIT, page(10), "count", text("2"));
  const checked = checkedEdits(edits, page(3), () => undefined);
  assert.deepEqual(
    checkedOverrides(checked, () => undefined).get(ENTRY_EDIT)?.overrides,
    { count: { kind: "set", value: "2" } },
  );
});

test("the page keeps its last valid combination when its changed values do not fit together", () => {
  const word = { type: "string" };
  const layout = (value: string, sizes: string[]) => ({
    type: "object",
    additionalProperties: false,
    properties: {
      title: word,
      layout: { type: "string", const: value },
      size: { type: "string", enum: sizes },
    },
  });
  const page = (maxLength: number): ControlTarget => ({
    kind: "screen",
    path: "home",
    title: "Home",
    props: encodeProps({ title: "Hi", layout: "list", size: "s" }),
    removed: false,
    suppliedSlots: [],
    controls: {
      title: { kind: "text", maxLength },
      layout: { kind: "text" },
      size: { kind: "text" },
    },
    controlOrder: ["title", "layout", "size"],
    propSchema: {
      type: "object",
      additionalProperties: false,
      properties: { title: word, layout: word, size: word },
      anyOf: [
        layout("list", ["s"]),
        layout("grid", ["l"]),
        layout("row", ["m"]),
      ],
    } as unknown as ControlTarget["propSchema"],
  });
  const type = (edits: ComponentEdits, name: string, value: string) =>
    withField(edits, ENTRY_EDIT, page(10), name, text(value));
  const grid = accepted(
    type(type(noEdits("home"), "layout", "grid"), "size", "l"),
  );
  const checked = checkedEdits(
    type(grid, "layout", "row"),
    page(5),
    () => undefined,
  );
  assert.deepEqual(
    checkedOverrides(checked, () => undefined).get(ENTRY_EDIT)?.overrides,
    {
      layout: { kind: "set", value: "grid" },
      size: { kind: "set", value: "l" },
    },
  );
});

test("a wait drops the renders only when they show the edit of a component that is gone", () => {
  const other = "components/toolbar";
  const withOther = (edits: ComponentEdits) =>
    withField(
      edits,
      "b",
      instanceTarget(edits, "b", other, FIRST, encodeProps(SAVED)),
      "label",
      text("Quick"),
    );
  const schemas = (path: string) =>
    path === other ? ({ status: "gone" } as const) : FIRST;
  const pending = (edits: ComponentEdits): ComponentEdits => ({
    ...edits,
    notice: "pending",
  });
  const rendered = accepted(edited("label", "Go"));

  const kept = waitingEdits(pending(withOther(rendered)), schemas);
  assert.deepEqual([...kept.targets.keys()], [KEY]);
  assert.equal(kept.previews, rendered.previews);
  assert.equal(kept.notice, undefined);

  const dropped = waitingEdits(accepted(withOther(rendered)), schemas);
  assert.deepEqual([...dropped.targets.keys()], [KEY]);
  assert.equal(dropped.previews.size, 0);

  const waits = pending(rendered);
  assert.equal(waitingEdits(waits, schemas), waits);
});
