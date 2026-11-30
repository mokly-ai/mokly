import assert from "node:assert/strict";
import test from "node:test";

import { encodeData } from "../packages/mokly/src/authoring/data.js";

import {
  contentComponents,
  contentNames,
  contentScreen,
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
};`;

const extraCases = [
  ["arraySubclass", ["items-0"], ["ArraySubclass"]],
  ["fieldContent", ["children-0"], ["FieldTabs", "FieldTab"]],
  ["shadow", [], ["ShadowTab"]],
  ["inherited", [], ["InheritedTab"]],
] as const;

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} keeps React content semantics and records implicit slots`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "content.tsx": contentComponents,
      "screen.mockup.tsx": contentScreen,
      "installed/base.ts":
        'export { InstalledBase } from "fixture-story-base";',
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
