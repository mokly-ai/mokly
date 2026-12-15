/**
 * Reader inputs that reach every record kind, and the walk that adds one
 * field a newer writer might add to each of them.
 */

import type {
  CatalogueReadModel,
  CatalogueUsage,
  ComponentWireValue,
  EntryDetailV5,
} from "@mokly/model";

import { decodeEntryDetail } from "../src/catalogue/detail_reader.js";
import { instanceKey, propsKey, slotKey } from "../src/components/keys.js";

import {
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { detailFile } from "./detail_file_fixture.js";

type Raw = Record<string, unknown>;

/** Values that are user data or a map of user names, never records. */
const USER_DATA = new Set(["props", "propSchema", "before", "after"]);

/**
 * Add one unknown field to every record at every depth. User data is left
 * alone, and the `controls` map keeps its prop names while each control and
 * each select option gains the field.
 */
export function extendEverywhere(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) extendEverywhere(item);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const record = value as Raw;
  for (const [key, child] of Object.entries(record)) {
    if (USER_DATA.has(key)) continue;
    if (key === "controls" && typeof child === "object" && child !== null)
      for (const control of Object.values(child)) extendEverywhere(control);
    else extendEverywhere(child);
  }
  record.later = 1;
}

/** The index fixture with a live generation. */
export function richIndex(): CatalogueReadModel {
  const index = rawIndexFixture();
  index.live = { generation: "f6".repeat(32) };
  return index;
}

/** The key of the one instance of `richUsage`. */
export const RICH_INSTANCE = instanceKey(
  { kind: "entry" },
  undefined,
  "action",
);
const LABEL_SLOT = slotKey(RICH_INSTANCE, "label");
const ICON_SLOT = slotKey(RICH_INSTANCE, "icon");
const HOME = "product/browse/home";

/**
 * Ready usage with one instance, a slot that forwards another, and one range
 * of each optional field.
 */
export function richUsage(): CatalogueUsage {
  const props: Record<string, ComponentWireValue> = {
    label: ["string", "Go"],
  };
  return {
    status: "ready" as const,
    instances: [
      {
        key: RICH_INSTANCE,
        id: "action",
        componentId: "components/action",
        owner: { kind: "entry" as const },
        order: 0,
        props,
        propsKey: propsKey(props),
      },
    ],
    slots: [
      {
        key: ICON_SLOT,
        instanceKey: RICH_INSTANCE,
        name: "icon",
        owner: { kind: "instance" as const, instanceKey: RICH_INSTANCE },
        sourceSlotKey: LABEL_SLOT,
      },
      {
        key: LABEL_SLOT,
        instanceKey: RICH_INSTANCE,
        name: "label",
        owner: { kind: "entry" as const },
      },
    ],
    ranges: [
      {
        id: "r-0",
        target: { kind: "instance" as const, instanceKey: RICH_INSTANCE },
      },
      {
        id: "r-1",
        target: { kind: "slot" as const, slotKey: ICON_SLOT },
        parentId: "r-0",
      },
    ],
  };
}

/** Every fixture detail, with records in home's usage and its workspace. */
export function richDetails(): EntryDetailV5[] {
  const fixtures = rawDetailFixtures();
  const [home, ...variants] = decodeEntryDetail(fixtures.current[HOME]!);
  for (const view of home!.views) {
    view.usage = richUsage();
    view.resourceEvidence = {
      rules: [
        {
          stylesheet: "styles/action.css",
          selector: ".action",
          status: "matched",
          owner: { kind: "component", path: "components/action" },
        },
      ],
      resources: [{ path: "assets/icon.svg", owner: { kind: "entry" } }],
    };
  }
  home!.reasons = [
    { kind: "dependency", path: "styles/action.css" },
    { kind: "material" },
  ];
  home!.workspace!.relatedComponents = [
    { path: "components/action", title: "Action" },
  ];
  home!.workspace!.inputChanges = [
    {
      instanceId: "action",
      title: "Action",
      viewport: "mobile",
      colorScheme: "light",
      variantPath: "components/action/default",
      before: { label: ["string", "Go"] },
      after: { label: ["string", "Continue"] },
    },
  ];
  const action = fixtures.current["components/action"]!;
  action.propSchema = {
    type: "object",
    additionalProperties: false,
    required: ["label"],
    properties: {
      label: { type: "string", title: "Label" },
      disabled: { type: "boolean" },
      count: { type: "integer", minimum: 0, maximum: 10, multipleOf: 2 },
      tone: { oneOf: [{ const: "calm", title: "Calm" }, { const: "loud" }] },
    },
  } as NonNullable<EntryDetailV5["propSchema"]>;
  action.controls = {
    label: { kind: "text", label: "Label", maxLength: 20 },
    disabled: { kind: "boolean", description: "Turn the action off" },
    count: { kind: "number", minimum: 0, maximum: 10, step: 2 },
    tone: {
      kind: "select",
      options: [
        { label: "Calm", value: "calm" },
        { label: "loud", value: "loud" },
      ],
    },
  };
  action.controlOrder = ["label", "disabled", "count", "tone"];
  action.usedBy = [
    {
      entryPath: "product/browse/home",
      entryKind: "screen",
      title: "Home",
      viewport: "mobile",
      colorScheme: "light",
      instanceKey: RICH_INSTANCE,
      direct: true,
      removed: false,
      comparisonEligible: true,
      instances: 1,
      views: 2,
    },
  ];
  action.affected = action.usedBy;
  return [
    ...Object.values(fixtures.current).map((file) =>
      file.path === HOME ? detailFile(home!, variants) : file,
    ),
    ...Object.values(fixtures.removed),
  ];
}
