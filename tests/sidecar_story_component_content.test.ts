import assert from "node:assert/strict";
import test from "node:test";

import { encodeData } from "../packages/mokly/src/authoring/data.js";

import {
  contentComponents,
  contentNames,
  contentScreen,
  contentTypeFiles,
} from "./fixtures/sidecar/story-component-content.js";
import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const cases = [
  ["installed", ["children-0"], ["Installed"]],
  ["radix", ["children-0"], ["LinkButton"]],
  ["array", ["children-a", "children-b"], ["Count", "Tab-b"]],
  ["text", [], ["StringCase"]],
  ["only", ["children-0"], ["Only", "Tab"]],
  ["content", ["children-a"], ["Tabs", "Tab-a"]],
  ["filter", [], ["Tab-a"]],
  ["clone", ["children-a", "children-0"], ["TabsClone", "Tab-a"]],
  ["recreate", ["children-b"], ["TabsRecreate", "Tab-b"]],
  ["nested", ["item-icon"], ["NestedProp"]],
  ["cycles", ["item-icon"], ["NestedProp"]],
  ["map", ["item-1-value"], ["NestedProp"]],
  ["repeat", ["children-b"], ["Twice", "Tab-b", "Tab-b"]],
  [
    "forward",
    ["children-a", "children-a"],
    ["ForwardContent", "Only", "Tab-a"],
  ],
  ["spread", ["children-With spread"], ["Tabs", "Tab-with-spread"]],
] as const;

const installedBase = `const React = require("react");
exports.InstalledBase = class extends React.Component {
  render() { return React.createElement("b", null, "Inherited tab"); }
};
exports.AccessorBase = class extends React.Component {
  constructor(props) {
    super(props);
    let render = () => React.createElement("b", null, "Accessor tab");
    Object.defineProperty(this, "render", {
      configurable: true,
      get: () => render,
      set: (value) => { render = value; },
    });
  }
};
exports.LockedBase = class extends React.Component {
  constructor(props) {
    super(props);
    Object.defineProperty(this, "render", {
      value: () => React.createElement("b", null, "Locked tab"),
    });
  }
};`;

const extraCases = [
  ["arraySubclass", ["items-0"], ["ArraySubclass"]],
  ["fieldContent", ["children-0"], ["FieldTabs", "FieldTab"]],
  ["shadow", [], ["ShadowTab"]],
  ["inherited", [], ["InheritedTab"]],
  ["assignedRender", ["children-0"], ["AssignedTab"]],
  ["willMountRender", [], ["WillMountTab"]],
  ["boundRender", ["children-0"], ["BoundTab"]],
  ["wrappedRender", ["children-0"], ["WrappedTab"]],
] as const;

const typeSwaps = [
  [
    "anonymous forwardRef",
    "ForwardFirst",
    "ForwardSecond",
    "ForwardFirst",
    "ForwardSecond",
  ],
  ["anonymous memo", "MemoFirst", "MemoSecond", "MemoFirst", "MemoSecond"],
  [
    "anonymous defaults",
    "DefaultFirst",
    "DefaultSecond",
    "first.tsx",
    "second.tsx",
  ],
  [
    "default memo with named bodies",
    "NamedFirst",
    "NamedSecond",
    "NamedFirst",
    "NamedSecond",
  ],
] as const;

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} keeps React content semantics and records implicit slots`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "content.tsx": contentComponents,
      "screen.mockup.tsx": contentScreen,
      ...contentTypeFiles,
      "installed/base.ts":
        'export { AccessorBase, InstalledBase, LockedBase } from "fixture-story-base";',
      "installed/node_modules/fixture-story-base/package.json":
        '{"main":"index.cjs"}',
      "installed/node_modules/fixture-story-base/index.cjs": installedBase,
      "Installed.stories.tsx": `import { Slottable } from "@radix-ui/react-slot";
        export default { title: "Installed", component: Slottable };
        export const Primary = { render: () => <Slottable><a>Story</a></Slottable> };`,
      ...storyMetas("./content.js", contentNames),
      ...storyMetas("./content.js", ["ArraySubclass", "FieldTabs"]),
    });
    const plain = await fixture.compile(vite, false);
    const recorded = await fixture.compile(vite);
    const useOnly = await fixture.compile(vite, ["FieldTab.stories.tsx"]);
    await context.test(
      "Unicode line separators in React keys keep slot placements",
      async () => {
        const result = await recorded.screen({ scenario: "lineSeparators" });
        assert.equal(
          withoutUsageMarkers(result.html),
          '<div data-count="2"><i>Line</i><i>Paragraph</i></div>',
        );
        assert.deepEqual(
          result.slots.map(({ name }) => name),
          ["children-left\u2028right", "children-left\u2029right"],
        );
        const [receiver] = result.instances;
        assert.equal(receiver?.componentPath, "Count");
        assert.deepEqual(
          result.markers.filter(({ payload }) => payload.kind === "slot"),
          result.slots.map(({ key, regionIds }) => ({
            id: regionIds[0],
            parentId: receiver?.regionId,
            payload: { kind: "slot", key },
          })),
        );
      },
    );
    await context.test(
      "anonymous default wrapper keeps its own properties and story title",
      async () => {
        assert.equal(recorded.title("Panel.stories.tsx#default"), "Panel");
        assert.equal(
          (await recorded.screen({ scenario: "defaultNames" })).html,
          "<output>false,false,false,false</output>",
        );
      },
    );
    for (const [kind, first, second, firstType, secondType] of typeSwaps)
      await context.test(
        `swapping supplied ${kind} changes the props key`,
        async () => {
          const [before, after] = await Promise.all([
            recorded.screen({ scenario: "typeSwap", label: first }),
            recorded.screen({ scenario: "typeSwap", label: second }),
          ]);
          const original = before.instances.find(({ id }) => id === "Count");
          const changed = after.instances.find(({ id }) => id === "Count");
          assert.notEqual(original?.propsKey, changed?.propsKey);
          assert.deepEqual(
            original?.props.children,
            encodeData({ type: firstType, key: null, props: {} }),
          );
          assert.deepEqual(
            changed?.props.children,
            encodeData({ type: secondType, key: null, props: {} }),
          );
          assert.equal(
            withoutUsageMarkers(before.html),
            withoutUsageMarkers(after.html),
          );
        },
      );
    await context.test(
      "render-field class keeps its type in a non-story receiver",
      async () => {
        const result = await useOnly.screen({ scenario: "fieldUse" });
        assert.equal(
          withoutUsageMarkers(result.html),
          "<section><b>Field tab</b></section>",
        );
        assert.deepEqual(
          result.instances.map(({ id }) => id),
          ["FieldTab"],
        );
      },
    );
    for (const [scenario, name, html] of [
      ["accessorRender", "an own accessor", "<b>Accessor tab</b>"],
      ["lockedRender", "a locked own property", "<b>Locked tab</b>"],
    ] as const)
      await context.test(
        `a class story with ${name} render keeps its markup`,
        async () => {
          const props = { scenario };
          const original = await plain.screen(props);
          assert.equal(original.html, html);
          const recordedRender = await recorded.screen(props);
          assert.equal(recordedRender.html, original.html);
          assert.deepEqual(recordedRender.instances, []);
        },
      );
    for (const [scenario, slots, ids] of extraCases)
      await context.test(scenario, async () => {
        const result = await recorded.screen({ scenario });
        assert.equal(
          withoutUsageMarkers(result.html),
          (await plain.screen({ scenario })).html,
        );
        assert.deepEqual(
          result.instances.map(({ id }) => id),
          ids,
        );
        assert.deepEqual(
          result.slots.map(({ name, regionIds }) => [name, regionIds.length]),
          slots.map((name) => [name, 1]),
        );
      });
    for (const [scenario, slots, ids] of cases) {
      const props = { scenario };
      const [original, result] = await Promise.all([
        plain.screen(props),
        recorded.screen(props),
      ]);
      assert.equal(withoutUsageMarkers(result.html), original.html, scenario);
      assert.deepEqual(
        result.slots.map(({ name }) => name),
        slots,
        scenario,
      );
      assert.deepEqual(
        result.instances.map(({ id }) => id),
        ids,
        scenario,
      );
      const placements = result.slots.flatMap(({ regionIds }) => regionIds);
      assert.deepEqual(
        result.markers
          .filter(({ payload }) => payload.kind === "slot")
          .map(({ id }) => id)
          .sort(),
        placements.toSorted(),
        scenario,
      );
      switch (scenario) {
        case "array": {
          const children = (label: string) =>
            encodeData([
              { type: "i", key: "a", props: { children: "A" } },
              "Text",
              { type: "Tab", key: "b", props: { label } },
            ]);
          const edited = await recorded.screen({ ...props, label: "Edited" });
          assert.deepEqual(
            result.instances[0]?.props.children,
            children("Tab"),
          );
          assert.deepEqual(
            edited.instances[0]?.props.children,
            children("Edited"),
          );
          assert.notEqual(
            result.instances[0]?.propsKey,
            edited.instances[0]?.propsKey,
          );
          break;
        }
        case "text":
          assert.deepEqual(result.instances[0]?.props.children, [
            "string",
            "Text",
          ]);
          break;
        case "repeat": {
          const [, first, second] = result.instances;
          assert.equal(first?.key, second?.key);
          assert.notEqual(first?.regionId, second?.regionId);
          assert.deepEqual(result.slots[0]?.regionIds.length, 2);
          break;
        }
        case "forward":
          assert.equal(result.slots[1]?.sourceSlotKey, result.slots[0]?.key);
          assert.equal(result.instances[2]?.slotKey, result.slots[0]?.key);
          assert.deepEqual(result.instances[2]?.owner, { kind: "entry" });
          break;
      }
    }
  });
}
