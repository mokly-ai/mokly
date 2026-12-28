/** How long the previews of an edit stay while a new schema loads. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeProps } from "../src/components/codec.js";
import type { ComponentSchemaState } from "../src/shell/component_details.js";
import {
  checkedEdits,
  checkedOverrides,
  dueChecks,
  withoutRender,
} from "../src/shell/component_edit_checks.js";
import {
  noEdits,
  withField,
  withoutField,
  withReset,
} from "../src/shell/component_edits.js";
import { instanceTarget } from "../src/shell/component_instance_target.js";

import {
  accepted,
  ACTION,
  edited,
  FIRST,
  KEY,
  SAVED,
  text,
} from "./component_edit_state.js";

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

test("an Undo takes its prop out of the previews while the edit waits", () => {
  const both = accepted(edited("count", "2", edited("label", "Go")));
  const target = instanceTarget(both, KEY, ACTION, FIRST, encodeProps(SAVED));
  const loading = () => ({ status: "loading", last: undefined }) as const;
  const undone = withoutField(both, KEY, target, "count");
  assert.equal(withoutRender(undone, loading).previews.size, 0);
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
