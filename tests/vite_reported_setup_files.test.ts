import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { reactViteMain } from "./fixtures/storybook_vite.js";
import { consumer } from "./helpers/mokly_serve.js";
import { write } from "./helpers/native_resolution.js";
import { build, git } from "./helpers/static_changes.js";

function page(body: string, imports = "") {
  return `import { definePage } from "@mokly/mokly"; ${imports}
    export const page = definePage({ title: "Page", description: "",
      render: () => "<!doctype html><html><head></head><body>" + ${body} + "</body></html>" });`;
}

test("Vite Changes shows a setup file that a plugin reports for a page that does not use it", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "mokly.config.json":
      '{ "compiler": "vite", "roots": [{ "dir": "src" }], "storybook": ".storybook", "review": { "base": "fixture-base" } }',
    "vite.config.mjs": `import fs from "node:fs";
import path from "node:path";
const label = (file) => /label.*"(.+)"/.exec(fs.readFileSync(file, "utf8"))[1];
const file = (name) => path.join(import.meta.dirname, name);
const reported = { "manifest.mockup.ts": file("tools/package.json"), "preview.mockup.ts": file(".storybook/preview.ts") };
const theme = file("theme/tsconfig.json");
export default {
  plugins: [{ name: "reports", transform(code, id) {
    const source = reported[path.basename(id)];
    if (!source) return;
    this.addWatchFile(source);
    return code.replace("__LABEL__", label(source));
  } }],
  css: { postcss: { plugins: [{ postcssPlugin: "theme", Once(root, { result }) {
    result.messages.push({ type: "dependency", plugin: "theme", file: theme });
    root.append({ selector: "p", nodes: [{ prop: "color", value: label(theme) }] });
  } }] } },
};`,
    ".storybook/main.ts": reactViteMain,
    ".storybook/preview.ts": 'export const label = "first";',
    "tools/package.json": '{ "label": "one" }',
    "tools/value.ts": "export const tool = 1;",
    "theme/tsconfig.json": '{ "label": "teal" }',
    "theme/value.ts": "export const theme = 2;",
    "src/a.css": "",
    "src/manifest.mockup.ts": page('"__LABEL__"'),
    "src/preview.mockup.ts": page('"__LABEL__"'),
    "src/postcss.mockup.ts": page("css", 'import css from "./a.css?inline";'),
    "src/beside.mockup.ts": page(
      "tool + theme",
      'import { tool } from "../tools/value"; import { theme } from "../theme/value";',
    ),
  });
  const names = ["beside", "manifest", "postcss", "preview"];
  const changed = async () => {
    const { index, stderr } = await build(root);
    const kinds = index.pages.map(({ path, changes }) => [
      path,
      changes?.status === "ready" && changes.kind,
    ]);
    assert.deepEqual(
      kinds.map(([path]) => path),
      names,
      stderr,
    );
    return kinds.flatMap(([path, kind]) => (kind === "changed" ? [path] : []));
  };
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);

  await write(
    path.join(root, ".storybook/preview.ts"),
    'export const label = "second";',
  );
  assert.deepEqual(await changed(), ["preview"]);

  await git(root, "checkout", "-q", ".");
  await write(path.join(root, "tools/package.json"), '{ "label": "two" }');
  await write(path.join(root, "theme/tsconfig.json"), '{ "label": "navy" }');
  assert.deepEqual(await changed(), ["manifest", "postcss"]);
});
