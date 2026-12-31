import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { currentDocumentPath } from "@mokly/model";

import {
  fontEnvironment,
  fontFixture,
} from "./fixtures/storybook_vite_fonts.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build } from "./helpers/static_changes.js";

const screens = ["card", "notice"];
const linkTables = [
  "links.desktop.dark.json",
  "links.desktop.light.json",
  "links.mobile.dark.json",
  "links.mobile.light.json",
];

function screenProject(context: TestContext, vite: boolean) {
  return consumer(context, {
    "mokly.config.json": vite ? '{"compiler":"vite"}' : "{}",
    "package.json": '{"type":"module"}',
    "specs/mark.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
    "specs/view.tsx": `import React from "react";
      import mark from "./mark.svg";
      export const View = ({title}) => <section><img src={mark} alt="Mark" />{title}</section>;`,
    ...Object.fromEntries(
      screens.map((label) => [
        `specs/${label}.mockup.tsx`,
        `import React from "react";
        import { defineScreen } from "@mokly/mokly";
        import { View } from "./view";
        export default defineScreen({
          path: ${JSON.stringify(label)}, title: ${JSON.stringify(label)}, description: "",
          render() { return <View title={${JSON.stringify(label)}} />; }
        });`,
      ]),
    ),
  });
}

for (const [compiler, vite, storybook] of [
  ["esbuild", false, false],
  ["Vite", true, false],
  ["Next Storybook on Vite", true, true],
] as const) {
  test(`${compiler} emits the same live files in two checkout folders`, async (context) => {
    const compile = async () => {
      const root = await (storybook
        ? fontFixture(context, true)
        : screenProject(context, vite));
      const { output } = await build(
        root,
        ["--no-changes", "--strict", "--sidecars=1"],
        "plain",
        context.signal,
        storybook ? fontEnvironment(root) : {},
      );
      return path.join(output, currentDocumentPath("mokly.live"));
    };
    const first = await compile();
    const second = await compile();
    const names = (await fs.readdir(first)).sort();
    assert.equal(names.filter((name) => name.startsWith("view-")).length, 2);
    assert.ok(names.some((name) => name.startsWith("chunk-")));
    assert.deepEqual(
      names.filter((name) => name.endsWith(".json")),
      linkTables,
    );
    assert.deepEqual((await fs.readdir(second)).sort(), names);
    for (const name of names) {
      const expected = await fs.readFile(path.join(first, name));
      const actual = await fs.readFile(path.join(second, name));
      assert.ok(actual.equals(expected), `Different bytes in ${name}`);
    }
  });
}
