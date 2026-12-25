import assert from "node:assert/strict";
import test from "node:test";

import {
  suspenseCases,
  suspenseComponents,
  suspenseNames,
  suspenseRenderer,
  suspenseScreen,
} from "./fixtures/sidecar/story-suspense.js";
import { currentDetail } from "./helpers/detail_files.js";
import { build, write } from "./helpers/static_changes.js";
import {
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const stories = Object.fromEntries(
  suspenseNames.map((name) => [
    `usage/${name}.stories.tsx`,
    `import { ${name} } from "./suspense.js";
    export default { title: "${name}", component: ${name} };
    export const Primary = { render: () => <b>${name}</b> };`,
  ]),
);

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} discards records of Suspense branches that React drops`, async (context) => {
    const renderer = "usage/renderer.tsx";
    const fixture = await storyUseFixture(
      context,
      {
        "usage/screen.mockup.tsx": suspenseScreen,
        "usage/suspense.tsx": suspenseComponents,
        [renderer]: suspenseRenderer,
        ...stories,
      },
      "usage/screen.mockup.tsx",
    );
    const plain = await fixture.compile(vite, false);
    const recorded = await fixture.compile(vite, true, renderer);
    for (const scenario of suspenseCases)
      await context.test(scenario, async () => {
        const original = await plain.screen({ scenario, plain: true });
        assert.deepEqual(original.markers, []);
        const rendered = await recorded.screen({ scenario });
        assert.equal(withoutUsageMarkers(rendered.html), original.html);
        const uses = rendered.instances.map(({ id, order }) => [id, order]);
        if (scenario === "slotInInnerSuspense") {
          assert.deepEqual(uses, [
            ["Card", 0],
            ["Lazy", 0],
          ]);
          assert.deepEqual(
            rendered.slots.map(({ regionIds }) => regionIds.length),
            [1, 0, 0],
          );
        } else if (scenario === "numbering") {
          assert.deepEqual(uses, [
            ["Healthy", 0],
            ["Healthy-3", 1],
          ]);
          assert.equal(rendered.instances[1]?.numbered, true);
        } else {
          assert.deepEqual(uses, []);
          assert.deepEqual(rendered.slots, []);
          assert.deepEqual(rendered.markers, []);
        }
      });

    await context.test("one dropped token fails", async () => {
      await assert.rejects(recorded.screen({ scenario: "partialPair" }), {
        code: "render-failed",
        message: /render dropped a Mokly marker/u,
      });
    });
    await context.test(
      "a nested wrapper token that leaks as text fails",
      async () => {
        await assert.rejects(recorded.screen({ scenario: "nestedWrapper" }), {
          code: "render-failed",
          message: /render dropped a Mokly marker/u,
        });
      },
    );
    for (const scenario of [
      "encodedText",
      "encodedAttribute",
      "encodedTextarea",
      "encodedDuplicate",
    ])
      await context.test(
        `a nested wrapper token that leaks as character references fails: ${scenario}`,
        async () => {
          await assert.rejects(recorded.screen({ scenario }), {
            code: "render-failed",
            message: /render dropped a Mokly marker/u,
          });
        },
      );
    await context.test(
      "character references outside Unicode keep their output",
      async () => {
        const result = await recorded.screen({
          scenario: "outOfRangeReferences",
        });
        assert.equal(result.html, "<p>&#x110000;&#99999999999;</p>");
      },
    );
    await context.test(
      "an abandoned ignore with the same authored id does not drop a kept ignore",
      async () => {
        const result = await recorded.screen({ scenario: "abandonedIgnore" });
        assert.deepEqual(result.markers, [
          { id: "same", payload: { kind: "ignore" } },
        ]);
        assert.match(result.html, /<!--mokly-ignore:start id="same"-->Kept/u);
      },
    );
    await context.test(
      "the core accepts the kept records and compacted orders",
      async () => {
        const output = await recorded.component(
          "usage/screen.mockup.tsx#Badge",
          {
            label: "Saved",
          },
        );
        assert.equal(output.markers.length, 1);
        const marker = output.markers[0]!;
        assert.deepEqual(marker.payload, { kind: "output" });
        assert.equal(
          output.html,
          `<!--mokly-output:start id="${marker.id}"--><!--mokly-output:end id="${marker.id}"--><p>Renderer fallback</p>`,
        );
        await write(
          fixture.root,
          "mokly.config.json",
          JSON.stringify({
            compiler: vite ? "vite" : "mokly",
            renderer,
            roots: [{ dir: "usage" }],
          }),
        );
        const result = await build(fixture.root, ["--no-changes"], "plain");
        const detail = await currentDetail(
          result.output,
          "screen/numbering",
          "screen",
        );
        const usage = detail.views[0]?.usage;
        assert.equal(usage?.status, "ready");
        assert.deepEqual(
          usage.instances.map(({ id, order }) => [id, order]).sort(),
          [
            ["Healthy", 0],
            ["Healthy-3", 1],
          ],
        );
        assert.match(result.stderr, /instance "Healthy-3".*has a numbered id/u);
      },
    );
  });
}
