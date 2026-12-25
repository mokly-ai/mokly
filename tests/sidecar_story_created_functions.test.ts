import assert from "node:assert/strict";
import test from "node:test";

import {
  createdModules,
  createdNames,
  createdScreen,
} from "./fixtures/sidecar/story-created-functions.js";
import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

for (const vite of [false, true])
  test(`${vite ? "Vite" : "esbuild"} records the uses of functions that a factory creates`, async (context) => {
    const fixture = await storyUseFixture(context, {
      ...createdModules,
      "screen.mockup.tsx": createdScreen,
      ...storyMetas("./components.js", [...createdNames, "Link", "Button"]),
    });
    const plain = await fixture.compile(vite, false);
    const recorded = await fixture.compile(vite);
    const render = async (view: string) => {
      const { html, instances } = await recorded.screen({ view });
      assert.equal(
        withoutUsageMarkers(html),
        (await plain.screen({ view })).html,
      );
      return {
        html: withoutUsageMarkers(html),
        uses: instances.map(({ componentPath }) => componentPath),
      };
    };

    await context.test(
      "each created component renders and records",
      async () => {
        assert.deepEqual((await render("all")).uses, createdNames);
      },
    );
    await context.test("a function and a memo keep their object", async () => {
      assert.equal(
        (await render("identity")).html,
        "<p>true,true,true,Item</p>",
      );
      assert.deepEqual(await render("filter"), {
        html: "<p><b>widgets</b></p>",
        uses: ["Tab"],
      });
    });
    await context.test("a forwardRef with a ref keeps its use", async () => {
      assert.deepEqual(await render("radix"), {
        html: '<a href="/x" class="c">go</a>',
        uses: ["Button", "Link"],
      });
      assert.deepEqual((await render("clone")).uses, ["Field"]);
      assert.deepEqual((await render("same")).uses, ["Field", "Field"]);
    });
    await context.test("the text of an inline script stays", async () => {
      const { html } = await render("script");
      assert.match(html, /document\.createElement\("style"\)/u);
      assert.doesNotMatch(html, /moklyStory/u);
    });
  });
