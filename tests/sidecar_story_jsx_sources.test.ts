import assert from "node:assert/strict";
import test from "node:test";

import { storyMetas, storyUseFixture } from "./helpers/story_use_render.js";

const screen = `/** @jsxImportSource @emotion/react */
import { jsx } from "@emotion/react/jsx-runtime";
import { defineComponent, defineScreen } from "@mokly/mokly";
import { Badge } from "./Badge.js";
export const wrapper = defineComponent({
  title: "Wrapper", path: "wrapper", description: "",
  propSchema: { type: "object", additionalProperties: false },
  render: () => <i>Wrapped</i>,
});
function WrapperUse() { return <wrapper.Component />; }
export default defineScreen({ title: "Emotion screen", description: "",
  render({ feature }) {
    if (feature === "story") return <Badge />;
    if (feature === "styled") return <div css={{ color: "teal" }}><Badge /></div>;
    if (feature === "replaced") return <Badge css={{ color: "teal" }} />;
    if (feature === "wrapper") return <WrapperUse />;
    return jsx(Badge, {}, "production");
  },
});`;

const badge =
  "export function Badge({ className }) { return <b className={className}>Badge</b>; }";

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} records JSX uses through Emotion’s factory`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "Badge.tsx": badge,
      "screen.mockup.tsx": screen,
      ...storyMetas("./Badge.js", ["Badge"]),
    });
    const recorded = await fixture.compile(vite);
    await context.test(
      "the pragma selects a recording development factory",
      async () => {
        const result = await recorded.screen({ feature: "story" });
        const line = screen
          .split("\n")
          .findIndex((row) => row.includes('feature === "story"'));
        assert.deepEqual(
          result.instances.map(({ id, source }) => [id, source]),
          [
            [
              "Badge",
              {
                path: "screen.mockup.tsx",
                line: line + 1,
                column: screen.split("\n")[line]!.indexOf("<Badge") + 1,
              },
            ],
          ],
        );
      },
    );
    await context.test(
      "the Emotion registry delivers css prop styles",
      async () => {
        const result = await recorded.screen({ feature: "styled" });
        assert.ok(result.styles.some(({ css }) => css.includes("color:teal")));
        assert.match(result.html, /<div class="[^"]+">/u);
        assert.deepEqual(
          result.instances.map(({ id }) => id),
          ["Badge"],
        );
      },
    );
    await context.test(
      "factory-replaced types keep their styling without a usage record",
      async () => {
        const result = await recorded.screen({ feature: "replaced" });
        assert.ok(result.styles.some(({ css }) => css.includes("color:teal")));
        assert.deepEqual(result.instances, []);
      },
    );
    await context.test("the production entry records a story use", async () => {
      const result = await recorded.screen({ feature: "production" });
      assert.deepEqual(
        result.instances.map(({ id }) => id),
        ["Badge-production"],
      );
    });
    await context.test(
      "wrappers receive the authored column through Emotion",
      async () => {
        const result = await recorded.screen({ feature: "wrapper" });
        const line = screen
          .split("\n")
          .findIndex((row) => row.includes("<wrapper.Component"));
        assert.deepEqual(
          result.instances.map(({ id, source }) => [id, source]),
          [
            [
              "wrapper",
              {
                path: "screen.mockup.tsx",
                line: line + 1,
                column:
                  screen.split("\n")[line]!.indexOf("<wrapper.Component") + 1,
              },
            ],
          ],
        );
      },
    );
  });

  for (const [result, returned] of [
    ["copies", "element"],
    ["proxies", "{ ...element, props: new Proxy(element.props, {}) }"],
  ])
    test(`${vite ? "Vite" : "esbuild"} records uses from an installed JSX runtime that ${result} props`, async (context) => {
      const fixture = await storyUseFixture(
        context,
        {
          "Badge.tsx": badge,
          "custom/screen.mockup.tsx": `/** @jsxImportSource fixture-jsx */
        import { cloneElement } from "react";
        import { defineScreen } from "@mokly/mokly";
        import { Badge } from "../Badge.js";
        import { Made } from "../Made.js";
        export default defineScreen({ title: "Custom JSX", description: "",
          render: () => <><Badge className="custom" />{cloneElement(<Made />, { text: "made" })}</> });`,
          "Made.tsx": `const make = () => ({ text }) => <i>{text}</i>;
        export const { Made } = { Made: make() };`,
          "custom/node_modules/fixture-jsx/package.json": JSON.stringify({
            name: "fixture-jsx",
            type: "module",
            exports: { "./jsx-dev-runtime": "./dev.js" },
          }),
          "custom/node_modules/fixture-jsx/dev.js": `export { Fragment } from "react";
        import { jsx } from "react/jsx-runtime";
        export function jsxDEV(type, props, key) {
          const element = jsx(type, { ...Object.fromEntries(Object.entries(props)), className: "factory-" + props.className }, key);
          return ${returned};
        }`,
          ...storyMetas("./Badge.js", ["Badge"]),
          ...storyMetas("./Made.js", ["Made"]),
        },
        "custom/screen.mockup.tsx",
      );
      const rendered = await (await fixture.compile(vite)).screen();
      assert.match(
        rendered.html,
        /<b class="factory-custom">Badge<\/b>.*<i>made<\/i>/u,
      );
      assert.deepEqual(
        rendered.instances.map(({ id }) => id),
        ["Badge", "Made"],
      );
    });
}

test("Vite records JSX uses through a configured JSX import source", async (context) => {
  const fixture = await storyUseFixture(context, {
    "vite.config.ts": `import react from "@vitejs/plugin-react";
      export default {plugins: [react({ jsxImportSource: "@emotion/react" })]};`,
    "Badge.tsx": badge,
    "screen.mockup.tsx": screen.split("\n").slice(1).join("\n"),
    ...storyMetas("./Badge.js", ["Badge"]),
  });
  const result = await (
    await fixture.compile(true)
  ).screen({ feature: "styled" });
  assert.ok(result.styles.some(({ css }) => css.includes("color:teal")));
  assert.deepEqual(
    result.instances.map(({ id }) => id),
    ["Badge"],
  );
});
