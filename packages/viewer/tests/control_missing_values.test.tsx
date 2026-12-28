/** A required prop without a value, such as one that was optional when unset. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { encodeProps } from "../src/components/codec.js";
import { ComponentControlFields } from "../src/shell/component_control_fields.js";
import {
  controlDraft,
  validateControlDraft,
  type ControlDraft,
  type ControlTarget,
} from "../src/shell/control_values.js";

const target: ControlTarget = {
  path: "components/action",
  title: "Action",
  kind: "component",
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["label", "count", "on", "tone"],
    properties: {
      label: { type: "string" },
      count: { type: "number" },
      on: { type: "boolean" },
      tone: { type: "string" },
    },
  } as unknown as ControlTarget["propSchema"],
  props: encodeProps({ label: "Save", count: 4, on: true, tone: "calm" }),
  controls: {
    label: { kind: "text", maxLength: 5 },
    count: { kind: "number", minimum: 1, maximum: 9 },
    on: { kind: "boolean" },
    tone: { kind: "select", options: [{ label: "Calm", value: "calm" }] },
  },
  controlOrder: ["label", "count", "on", "tone"],
  suppliedSlots: [],
  removed: false,
};

/** Each prop unset, while its field keeps the value from before. */
const unset: ControlDraft = Object.fromEntries(
  Object.entries(controlDraft(target)).map(([key, field]) => [
    key,
    { ...field, supplied: false },
  ]),
);

const errors = {
  label: "Enter up to 5 characters.",
  count: "Enter a number from 1 to 9.",
  on: "Choose an available value.",
  tone: "Choose an available value.",
};

test("each unset field names what it takes, and no override renders", () => {
  for (const scope of ["changed", "complete"] as const)
    assert.deepEqual(validateControlDraft(target, unset, scope), {
      edited: new Set(target.controlOrder),
      errors,
    });
});

test("saved props without a required value have its error and no edit", () => {
  const { on: _on, ...props } = target.props;
  assert.deepEqual(validateControlDraft({ ...target, props }, {}), {
    edited: new Set(),
    errors: { on: errors.on },
  });
  assert.deepEqual(validateControlDraft({ ...target, props }, {}, "changed"), {
    edited: new Set(),
    errors: {},
    overrides: {},
  });
});

test("each unset field shows its empty control in place of Not set", () => {
  const html = renderToStaticMarkup(
    <ComponentControlFields
      disabled={false}
      draft={unset}
      edited={new Set(target.controlOrder)}
      errors={errors}
      onChange={() => undefined}
      onUndo={() => undefined}
      target={target}
    />,
  );
  const controls = [
    ...html.matchAll(/<(?:input|select)[^>]*data-prop-control[^>]*>/gu),
  ].map(([control]) => control);
  assert.equal(controls.length, 4);
  for (const control of controls) {
    assert.match(control, /aria-invalid="true"/u);
    assert.doesNotMatch(control, / hidden| checked|value="[^"]/u);
  }
  assert.match(html, /<option[^>]*value="" selected="">Choose a value</u);
  assert.doesNotMatch(html, /Not set|>Set</u);
});
