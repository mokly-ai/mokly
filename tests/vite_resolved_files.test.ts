import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { installPackage } from "./helpers/installed_package.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import { build, git, write } from "./helpers/static_changes.js";

const page = (
  name: string,
  imports: string,
  text: string,
) => `import { definePage } from "@mokly/mokly"; ${imports}
export const page = definePage({ path: "${name}", title: "${name}", description: "",
  render: () => "<!doctype html><html><head></head><body>" + ${text} + "</body></html>" });`;

test("Changes shows an edit of a data file that a page or its package finds with `require.resolve`", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "mokly.config.json": stylesheetConfig([], {
      review: { base: "fixture-base" },
    }),
    "data/page.json": '"before"',
    "data/installed.json": '"before"',
    "data/render.json": '"before"',
    "src/read.ts": `import fs from "node:fs";
import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
export const read = (name: string) => JSON.parse(fs.readFileSync(resolve("../data/" + name), "utf8"));`,
    "src/page.mockup.ts": page(
      "page",
      'import { read } from "./read"; const text = read("page.json");',
      "text",
    ),
    "src/render.mockup.ts": page(
      "render",
      'import { read } from "./read";',
      'read("render.json")',
    ),
    "src/installed.mockup.ts": page(
      "installed",
      'import text from "fixture-found-data";',
      "text",
    ),
    "src/other.mockup.ts": page("other", "", '"other"'),
  });
  await installPackage(context, root, "fixture-found-data", {
    "index.js": `const { resolve } = require("node:module").createRequire(process.cwd() + "/src/read.ts");
module.exports = JSON.parse(require("node:fs").readFileSync(resolve("../data/installed.json"), "utf8"));`,
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  const kinds = async () => {
    const { index, stderr } = await build(root, ["--sidecars=1"]);
    assert.equal(index.changesStatus, "ready", stderr);
    return Object.fromEntries(
      index.pages.map(({ path, changes }) => [
        path,
        "kind" in changes ? changes.kind : changes.status,
      ]),
    );
  };
  for (const name of ["page", "installed", "render"])
    await write(root, `data/${name}.json`, '"after"');
  assert.deepEqual(await kinds(), {
    page: "changed",
    installed: "changed",
    render: "changed",
    other: "unmodified",
  });
});

test("Serve shows each edit of a file that a Vite setup finds with `require.resolve`", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "data/copy.json": '"before"',
    "themes/first/value.json": "{}",
    "themes/second/value.json": "{}",
    "vite.config.ts": `import fs from "node:fs";
import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
const [, theme] = /(\\w+)[\\\\/]value\\.json$/u.exec(resolve("./theme/value.json"))!;
export default { define: {
  COPY: fs.readFileSync(resolve("./data/copy"), "utf8"), THEME: JSON.stringify(theme),
} };`,
    "src/card.mockup.tsx": component("", "<p>{COPY} {THEME}</p>"),
  });
  const theme = path.join(root, "theme");
  const select = async (name: string) => {
    await fs.rm(theme, { recursive: true, force: true });
    await link(path.join(root, "themes", name), theme);
  };
  await select("first");
  const route = "card/index.mobile.html";
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(route), /before/u);
    for (const [file, text] of [
      ["copy.json", "first"],
      ["copy.json", "second"],
      ["copy.js", "third"],
    ] as const) {
      await publish(() => write(`data/${file}`, JSON.stringify(text)));
      assert.match(await read(route), new RegExp(`${text}.* first`, "u"));
    }
    // Both files have the same text, and the setup shows the folder.
    await publish(() => select("second"));
    assert.match(await read(route), /third.* second/u);
  });
});
