/** Which edits a render can take after a publication, outside React. */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { ComponentControl } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import type { ComponentSchemaState } from "../src/shell/component_details.js";
import {
  checkedEdits,
  checkedOverrides,
  dueChecks,
  withoutRender,
} from "../src/shell/component_edit_checks.js";
import {
  editorState,
  noEdits,
  withAccepted,
  withField,
  withReset,
  type ComponentEdits,
} from "../src/shell/component_edits.js";
import { instanceTarget } from "../src/shell/component_instance_target.js";
import type { ControlTarget } from "../src/shell/control_values.js";
import { ENTRY_EDIT, wantedOverrides } from "../src/shell/edit_overrides.js";

const ACTION = "components/action";
const KEY = "a";
const text = (value: string) => ({ supplied: true, value });

/** The schema of a component whose props have these types and controls. */
function ready(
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

const SAVED = { label: "Open", count: "1" };
const FIRST = ready("1", {
  label: ["string", { kind: "text" }],
  count: ["string", { kind: "text" }],
});

/** An edit of the Action, checked against its first schema. */
function edited(name: string, value: string, edits = noEdits("home")) {
  const target = instanceTarget(edits, KEY, ACTION, FIRST, encodeProps(SAVED));
  return withField(edits, KEY, target, name, text(value));
}

/** The edits after an accepted render of all their overrides. */
const accepted = (edits: ComponentEdits) =>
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
const after = (edits: ComponentEdits, state: ComponentSchemaState) =>
  checkedEdits(edits, undefined, () => state);

const overridesOf = (edits: ComponentEdits, state: ComponentSchemaState) =>
  checkedOverrides(edits, () => state).get(KEY)?.overrides;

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

test("a Reset takes its edit out of the previews while another edit waits", () => {
  const other = "b";
  const target = instanceTarget(noEdits("home"), other, "toolbar", FIRST);
  const toolbar = withField(
    noEdits("home"),
    other,
    target,
    "label",
    text("Quick"),
  );
  const shown = edited("label", "Go", accepted(toolbar));
  const schemas = (path: string): ComponentSchemaState =>
    path === ACTION ? { status: "loading", last: undefined } : FIRST;
  const reset = withoutRender(withReset(shown, other), schemas);
  assert.equal(reset.previews.size, 0);
  assert.equal(reset.targets.has(KEY), true);
});

test("the previews stay while the only edit waits, and go when its load fails", () => {
  const edits = edited("label", "Go");
  const shown = accepted(edits);
  const loading = () => ({ status: "loading", last: undefined }) as const;
  assert.equal(dueChecks(shown, loading), "");
  assert.equal(checkedOverrides(shown, loading).size, 0);
  const waiting = withoutRender(shown, loading);
  assert.equal(waiting.previews, shown.previews);
  assert.equal(waiting.notice, "pending");

  const failed = () => ({ status: "failed", retry() {} }) as const;
  assert.notEqual(dueChecks(waiting, failed), "");
  const settled = withoutRender(
    checkedEdits(waiting, undefined, failed),
    failed,
  );
  assert.equal(settled.previews.size, 0);
  assert.equal(settled.notice, undefined);
  assert.equal(settled.targets.has(KEY), true);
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
