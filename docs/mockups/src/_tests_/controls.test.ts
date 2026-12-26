import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { Avatar } from "@firna/ui/avatar";
import { Badge } from "@firna/ui/badge";
import { Button } from "@firna/ui/button";
import { Input } from "@firna/ui/input";
import { StatusDot } from "@firna/ui/status-dot";
import { Toast } from "@firna/ui/toast";
import { createElement, isValidElement } from "react";
import type { ElementType, ReactNode } from "react";

import { avatarInput } from "../components/avatar";
import { badgeInput } from "../components/badge";
import { buttonInput } from "../components/button";
import { inputInput } from "../components/input";
import { statusDotInput } from "../components/status-dot";
import { toastInput } from "../components/toast";

const context = { viewport: "desktop", colorScheme: "light" } as const;

/**
 * One closed JSON Schema prop schema in the form that the registrations
 * fixture records, the schema language of Mokly 0.14.0: an object of
 * `{ schema, optional }` properties, and `string`, `boolean` and `enum`
 * kinds. A property that `required` does not name is optional.
 */
function recordedSchema(schema: unknown): unknown {
  assert.ok(typeof schema === "object" && schema !== null);
  const node = new Map<string, unknown>(Object.entries(schema));
  const values = node.get("enum");
  if (values !== undefined) return { kind: "enum", values };
  const kind = node.get("type");
  if (kind !== "object") {
    assert.ok(kind === "string" || kind === "boolean", String(kind));
    return { kind };
  }
  const properties = node.get("properties");
  const required = node.get("required") ?? [];
  assert.ok(typeof properties === "object" && properties !== null);
  assert.ok(Array.isArray(required));
  return {
    kind: "object",
    properties: Object.fromEntries(
      Object.entries(properties).map(([name, property]) => [
        name,
        {
          schema: recordedSchema(property),
          ...(required.includes(name) ? {} : { optional: true }),
        },
      ]),
    ),
  };
}

function containsComponent(node: ReactNode, type: ElementType): boolean {
  if (Array.isArray(node))
    return node.some((child) => containsComponent(child, type));
  if (!isValidElement<{ children?: ReactNode }>(node)) return false;
  return node.type === type || containsComponent(node.props.children, type);
}

test("registered control renderers contain actual Firna components", () => {
  const cases: [ReactNode, ElementType][] = [
    [
      buttonInput.render({ label: "Continue", tone: "primary" }, context),
      Button,
    ],
    [
      inputInput.render(
        { label: "Email", name: "email", type: "email" },
        context,
      ),
      Input,
    ],
    [badgeInput.render({ label: "Approved", tone: "success" }, context), Badge],
    [avatarInput.render({ label: "Sam", tone: "soft" }, context), Avatar],
    [statusDotInput.render({ tone: "success" }, context), StatusDot],
    [toastInput.render({ tone: "info", title: "Link copied" }, context), Toast],
  ];
  for (const [node, component] of cases) {
    assert.ok(containsComponent(node, component));
    assert.equal(
      containsComponent(
        createElement("span", { "data-testid": "firna-control" }),
        component,
      ),
      false,
    );
  }
});

test("the adoption preserves existing registration schemas, controls and saved variants", () => {
  const inputs = [buttonInput, inputInput, badgeInput];
  const preserved = inputs.map(
    ({ propSchema, controls, variants, slots }, index) => ({
      path: ["forms/button", "forms/input", "status/badge"][index],
      propSchema: recordedSchema(propSchema),
      controls,
      variants,
      slots,
    }),
  );
  const fixture = JSON.parse(
    readFileSync(
      new URL("./fixtures/control-registrations.json", import.meta.url),
      "utf8",
    ),
  );
  const compatible = JSON.parse(JSON.stringify(preserved));
  const badge = compatible.find(
    (item: { path: string }) => item.path === "status/badge",
  );
  assert.deepEqual(badge.propSchema.properties.dot, {
    schema: { kind: "boolean" },
    optional: true,
  });
  delete badge.propSchema.properties.dot;
  delete badge.controls.dot;
  const field = compatible.find(
    (item: { path: string }) => item.path === "forms/input",
  );
  // The pasted secrets of the Agents panes' Connect modal.
  assert.equal(field.propSchema.properties.type.schema.values.pop(), "secret");
  assert.deepEqual(field.controls.type.options.pop(), {
    label: "Secret",
    value: "secret",
  });
  // The Password field of sign in's password section.
  assert.equal(
    field.propSchema.properties.type.schema.values.pop(),
    "password",
  );
  assert.deepEqual(field.controls.type.options.pop(), {
    label: "Password",
    value: "password",
  });
  assert.equal(
    field.propSchema.properties.type.schema.values.pop(),
    "identifier",
  );
  assert.deepEqual(field.controls.type.options.pop(), {
    label: "Identifier",
    value: "identifier",
  });
  assert.deepEqual(field.propSchema.properties.placeholder, {
    schema: { kind: "string" },
    optional: true,
  });
  delete field.propSchema.properties.placeholder;
  delete field.controls.placeholder;
  assert.equal(field.variants[0].props.placeholder, "sam@example.com");
  delete field.variants[0].props.placeholder;
  // The waiting form a wait draws: an optional flag, the slot that holds the
  // wait's name, and the saved variant that draws it.
  assert.deepEqual(field.propSchema.properties.waiting, {
    schema: { kind: "boolean" },
    optional: true,
  });
  delete field.propSchema.properties.waiting;
  delete field.controls.waiting;
  // The field's own read: the name its spinner is heard by.
  assert.deepEqual(field.propSchema.properties.reading, {
    schema: { kind: "string" },
    optional: true,
  });
  delete field.propSchema.properties.reading;
  // A waiting label whose words hold a name the answer supplies: the bar's
  // width and the words after it, both required once the label waits.
  assert.deepEqual(field.propSchema.properties.labelWaits, {
    schema: {
      kind: "object",
      properties: {
        bar: { schema: { kind: "string" } },
        after: { schema: { kind: "string" } },
      },
    },
    optional: true,
  });
  delete field.propSchema.properties.labelWaits;
  assert.deepEqual(field.slots, ["hold"]);
  delete field.slots;
  assert.deepEqual(field.variants.pop(), {
    slug: "waiting",
    title: "Waiting",
    props: {
      label: "Email",
      name: "waiting-email",
      type: "email",
      waiting: true,
    },
  });
  const button = compatible.find(
    (item: { path: string }) => item.path === "forms/button",
  );
  for (const added of [
    "block",
    "size",
    "icon",
    "chevron",
    "singleLine",
    "accessibilityLabel",
    "busy",
    "lead",
    "iconOnly",
    "largeIcon",
    "hasPopup",
    "expanded",
    "pressed",
    "brand",
  ]) {
    assert.ok(button.propSchema.properties[added].optional, added);
    delete button.propSchema.properties[added];
    delete button.controls[added];
  }
  // The parts a Button draws inside itself: a declared slot, never a prop.
  assert.deepEqual(button.slots, ["content"]);
  delete button.slots;
  assert.equal(button.propSchema.properties.tone.schema.values.pop(), "danger");
  assert.deepEqual(button.controls.tone.options.pop(), {
    label: "Danger",
    value: "danger",
  });
  assert.deepEqual(button.variants.shift(), {
    slug: "danger",
    title: "Danger",
    props: { label: "Delete project", tone: "danger" },
  });
  assert.deepEqual(compatible, fixture);
});
