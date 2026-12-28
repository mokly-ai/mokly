import assert from "node:assert/strict";
import test from "node:test";

import {
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const screen = (runtime: string) => `/** @jsxImportSource ${runtime} */
import { jsx } from "${runtime}/jsx-runtime";
import { defineComponent, defineScreen } from "@mokly/mokly";
export const badge = defineComponent({
  title: "Badge", path: "badge", description: "",
  propSchema: { type: "object", additionalProperties: false },
  render: () => <i>Badge</i>,
});
const cases = {
  list: () => <>{["a", "b"].map((id) => <badge.Component key={id} />)}</>,
  line: () => <><badge.Component {...{}} key="after" /><badge.Component key="first" /><badge.Component key="arg" {...{ key: "spread" }} /></>,
  production: () => jsx(badge.Component, {}, "production"),
  styled: () => <b css={{ color: "teal" }}>Styled</b>,
  html: () => <b title="t" {...{ key: "spread" }}>HTML</b>,
};
export default defineScreen({ title: "Runtime", description: "",
  render: ({ feature }) => cases[feature]() });
`;

/** A runtime that does not import React's, and that shows the call of each HTML element. */
const runtime = (names: string[]) => `import { createElement } from "react";
export { Fragment } from "react";
const create = (type, props, key, isStatic, source) => createElement(type, {
  ...(typeof type === "string" ? { "data-call": JSON.stringify([props, key, isStatic, source]) } : {}),
  ...props,
  ...(key === undefined ? {} : { key }),
});
export { ${names.map((name) => `create as ${name}`).join(", ")} };`;

const runtimeFolder = "app/node_modules/fixture-jsx";
const screenFile = "app/screen.mockup.tsx";
const files = {
  [`${runtimeFolder}/package.json`]: JSON.stringify({
    name: "fixture-jsx",
    type: "module",
    exports: {
      ".": "./main.js",
      "./jsx-dev-runtime": "./dev.js",
      "./jsx-runtime": "./production.js",
    },
  }),
  [`${runtimeFolder}/main.js`]: `export { createElement } from "react";`,
  [`${runtimeFolder}/dev.js`]: runtime(["jsxDEV"]),
  [`${runtimeFolder}/production.js`]: runtime(["jsx", "jsxs"]),
};

for (const vite of [false, true])
  for (const name of ["@emotion/react", "fixture-jsx"])
    test(`${vite ? "Vite" : "esbuild"} without stories files gives a wrapper its key through ${name}`, async (context) => {
      const source = screen(name);
      const lines = source.split("\n");
      const at = (text: string) => {
        const line = lines.findIndex((row) => row.includes(text));
        return { line: line + 1, column: lines[line]!.indexOf(text) + 1 };
      };
      const fixture = await storyUseFixture(
        context,
        { ...files, [screenFile]: source },
        screenFile,
      );
      const compiled = await fixture.compile(vite, false);
      const instances = async (feature: string) =>
        (await compiled.screen({ feature })).instances.map(
          ({ id, numbered, source }) => ({ id, numbered, source }),
        );
      const use = (id: string, tag?: string) => ({
        id,
        numbered: undefined,
        source: tag && { path: screenFile, ...at(tag) },
      });

      const item = "<badge.Component key={id}";
      assert.deepEqual(await instances("list"), [
        use("badge-a", item),
        use("badge-b", item),
      ]);
      assert.deepEqual(await instances("line"), [
        use("badge-after", '<badge.Component {...{}} key="after"'),
        use("badge-first", '<badge.Component key="first"'),
        use("badge-spread", '<badge.Component key="arg"'),
      ]);
      assert.deepEqual(await instances("production"), [
        use("badge-production"),
      ]);

      if (name === "@emotion/react") {
        const { html, styles } = await compiled.screen({ feature: "styled" });
        assert.match(html, /<b class="[^"]+">Styled<\/b>/u);
        assert.ok(styles.some(({ css }) => css.includes("color:teal")));
        return;
      }
      const { html } = await compiled.screen({ feature: "html" });
      const [, call] = /data-call="([^"]*)"/u.exec(withoutUsageMarkers(html))!;
      const [props, key, isStatic, site] = JSON.parse(
        call!.replaceAll("&quot;", '"'),
      ) as [
        object,
        unknown,
        boolean,
        { fileName: string; lineNumber: number; columnNumber: number },
      ];
      assert.deepEqual(
        [props, key, isStatic],
        [{ title: "t", key: "spread", children: "HTML" }, null, false],
      );
      assert.ok(site.fileName.endsWith(screenFile));
      assert.deepEqual(
        { line: site.lineNumber, column: site.columnNumber },
        at('<b title="t"'),
      );
    });
