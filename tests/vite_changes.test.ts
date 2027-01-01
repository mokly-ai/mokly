import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { viteFixture } from "./fixtures/vite/support.js";
import {
  viteChangesFixture,
  viteComparisonDocument,
} from "./fixtures/vite_changes.js";
import { reportDuration } from "./helpers/durations.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { link, write } from "./helpers/native_resolution.js";
import { build, git } from "./helpers/static_changes.js";

test("Vite Changes compiles the extracted base with its own setup and the selected installation", async (context) => {
  await reportDuration(
    "Vite base Changes",
    (line) => context.diagnostic(line),
    async () => {
      const fixture = await viteChangesFixture(context);
      const result = await build(fixture.root);
      assert.ok(result.index.comparisonUrl, result.stderr);
      assert.equal(result.index.baseCommit, fixture.base);
      assert.deepEqual(
        result.index.screens.map(({ path, changes }) => ({ path, ...changes })),
        [{ path: "vite", status: "ready", included: true, kind: "changed" }],
      );
      const before = await fs.readFile(
        viteComparisonDocument(
          result.output,
          result.index.comparisonUrl,
          "before",
        ),
        "utf8",
      );
      const after = await fs.readFile(
        viteComparisonDocument(
          result.output,
          result.index.comparisonUrl,
          "after",
        ),
        "utf8",
      );
      assert.match(
        before,
        /base setup\|base env\|base source\|dependency\|configured\|modules=false/,
      );
      assert.match(
        after,
        /head setup\|head env\|head source\|dependency\|configured\|modules=true/,
      );
      assert.doesNotMatch(result.stderr, /base-dependencies/);
    },
  );
});

test("Vite Changes shows a setup file that a plugin reports when another page imports a module beside it", async (context) => {
  const page = (body: string, imports = "") =>
    `import { definePage } from "@mokly/mokly"; ${imports}
     export const page = definePage({ title: "Page", description: "",
       render: () => "<!doctype html><html><head></head><body>" + ${body} + "</body></html>" });`;
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "mokly.config.json":
      '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
    "vite.config.mjs": `import fs from "node:fs";
import path from "node:path";
const label = (file) => JSON.parse(fs.readFileSync(file, "utf8")).label;
const tool = path.join(import.meta.dirname, "tools/package.json");
const theme = path.join(import.meta.dirname, "theme/tsconfig.json");
export default {
  plugins: [{ name: "tool", transform(code, id) {
    if (!id.endsWith("/plugin.mockup.ts")) return;
    this.addWatchFile(tool);
    return code.replace("__LABEL__", label(tool));
  } }],
  css: { postcss: { plugins: [{ postcssPlugin: "theme", Once(root, { result }) {
    result.messages.push({ type: "dependency", plugin: "theme", file: theme });
    root.append({ selector: "p", nodes: [{ prop: "color", value: label(theme) }] });
  } }] } },
};`,
    "tools/package.json": '{ "label": "one" }',
    "tools/value.ts": "export const tool = 1;",
    "theme/tsconfig.json": '{ "label": "teal" }',
    "theme/value.ts": "export const theme = 2;",
    "src/a.css": "",
    "src/plugin.mockup.ts": page('"__LABEL__"'),
    "src/postcss.mockup.ts": page("css", 'import css from "./a.css?inline";'),
    "src/beside.mockup.ts": page(
      "tool + theme",
      'import { tool } from "../tools/value"; import { theme } from "../theme/value";',
    ),
  });
  await git(root, "init", "-q");
  await commit(root, "base");
  await git(root, "branch", "fixture-base");
  await write(path.join(root, "tools/package.json"), '{ "label": "two" }');
  await write(path.join(root, "theme/tsconfig.json"), '{ "label": "navy" }');

  const { index, stderr } = await build(root);

  assert.deepEqual(
    index.pages.map(({ path, changes }) => [
      path,
      changes?.status === "ready" && changes.kind,
    ]),
    [
      ["beside", "unmodified"],
      ["plugin", "changed"],
      ["postcss", "changed"],
    ],
    stderr,
  );
});

test("Vite Changes shows a repository file that only an installed package loads", async (context) => {
  const fixture = await viteFixture(context);
  await fs.rm(path.join(fixture.root, "src"), { recursive: true });
  await fs.rm(path.join(fixture.root, "vite.config.ts"));
  const modules = path.join(fixture.root, "src/node_modules");
  await link(path.join(fixture.root, "local"), path.join(modules, "local"));
  await write(
    path.join(modules, "installed/index.js"),
    'exports.text = require("local");',
  );
  await write(
    path.join(modules, "located/index.js"),
    'require.resolve("local/style.css"); exports.text = "located";',
  );
  const file = (name: string, text: string) =>
    write(path.join(fixture.root, name), text);
  await file(".gitignore", "node_modules/\n.context/\n");
  await file(
    "mokly.config.json",
    '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
  );
  await file(
    "src/reached.mockup.ts",
    `import { definePage } from "@mokly/mokly"; import { text } from "installed";
     export const page = definePage({ path: "reached", title: "reached", description: "",
       render: () => "<!doctype html><html><head></head><body>" + text + "</body></html>" });`,
  );
  await file(
    "src/located.mockup.ts",
    `import { defineScreen } from "@mokly/mokly"; import { text } from "located";
     export const screen = defineScreen({ path: "located", title: "located", description: "", render: () => text });`,
  );
  await file("local/package.json", '{ "name": "local" }');
  await file("local/index.js", 'module.exports = "before";');
  await file("local/style.css", "body { color: red; }");
  await git(fixture.root, "init", "-q");
  await commit(fixture.root, "base");
  await git(fixture.root, "branch", "fixture-base");
  await file("local/index.js", 'module.exports = "after";');
  await commit(fixture.root, "change a repository package");

  const { index, stderr } = await build(fixture.root);

  assert.deepEqual(
    [...index.pages, ...index.screens].map(({ path, changes }) => ({
      path,
      ...changes,
    })),
    [
      { path: "reached", status: "ready", included: true, kind: "changed" },
      { path: "located", status: "ready", included: false, kind: "unmodified" },
    ],
    stderr,
  );
});

test("Vite Changes renders a base page whose render loads another repository file", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\nbuilt/\n",
    "mokly.config.json":
      '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
    "src/node_modules/installed/index.js":
      'exports.text = (name) => require(["pack", name].join("-"));',
  });
  const file = (name: string, text: string) =>
    write(path.join(root, name), text);
  const manifest = (name: string, main: string, target: string) =>
    file(
      `${name}/package.json`,
      JSON.stringify({
        name: `pack-${name}`,
        main,
        imports: { "#text": target },
      }),
    );
  for (const [name, main] of [
    ["changed", "index.js"],
    ["selected", "index.js"],
    ["equal", "index.js"],
    ["unbuilt", "built/index.js"],
  ] as const) {
    await manifest(name, main, "./before.js");
    await file(`${name}/before.js`, 'module.exports = "before";');
    await file(`${name}/after.js`, 'module.exports = "after";');
    await file(`${name}/${main}`, 'module.exports = require("#text");');
    await link(
      path.join(root, name),
      path.join(root, `src/node_modules/pack-${name}`),
    );
    await file(
      `src/${name}.mockup.ts`,
      `import { definePage } from "@mokly/mokly"; import { text } from "installed";
       export const page = definePage({ title: "${name}", description: "",
         render: () => "<!doctype html><html><head></head><body>" + text("${name}") + "</body></html>" });`,
    );
  }
  await file("unbuilt/index.tsx", 'export default "source";');
  await git(root, "init", "-q");
  await commit(root, "base");
  await git(root, "branch", "fixture-base");
  await file("changed/before.js", 'module.exports = "edited";');
  await manifest("selected", "index.js", "./after.js");
  await commit(root, "change two repository packages");

  const { index, stderr } = await build(root);

  assert.deepEqual(
    Object.fromEntries(
      index.pages.map(({ path, changes }) => [
        path,
        changes?.status === "ready" ? changes.kind : changes?.status,
      ]),
    ),
    {
      changed: "changed",
      selected: "changed",
      equal: "unmodified",
      unbuilt: "unmodified",
    },
    stderr,
  );
});

test("Vite Serve follows a moved base for a repository file that only an installed package loads", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "mokly.config.json":
      '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
    "src/reached.mockup.ts": `import { defineScreen } from "@mokly/mokly"; import { text } from "installed";
      export const screen = defineScreen({ path: "reached", title: "reached", description: "", render: () => text });`,
    "src/node_modules/installed/index.js": 'exports.text = require("local");',
    "local/package.json": '{ "name": "local" }',
    "local/index.js": 'module.exports = "before";',
  });
  await link(
    path.join(root, "local"),
    path.join(root, "src/node_modules/local"),
  );
  await git(root, "init", "-q");
  await commit(root, "base");
  const before = await git(root, "rev-parse", "HEAD");
  await write(path.join(root, "local/index.js"), 'module.exports = "after";');
  await commit(root, "change a repository package");
  const after = await git(root, "rev-parse", "HEAD");
  await git(root, "branch", "fixture-base", after);

  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  let afterRevision = 0;
  const keys = new Set<string | undefined>();
  for (const [baseCommit, kind] of [
    [after, "unmodified"],
    [before, "changed"],
  ] as const) {
    await git(root, "update-ref", "refs/heads/fixture-base", baseCommit);
    const { index, detail } = await completed(
      url,
      running.signal,
      "reached",
      fetch,
      { afterRevision, baseCommit, requireReady: true },
    );
    afterRevision = index.revision;
    const changes = index.screens[0]?.changes;
    assert.equal(changes?.status === "ready" && changes.kind, kind);
    keys.add(detail.views[0]?.documentKey);
  }
  assert.equal(keys.size, 1);
  await running.close();
});

async function commit(root: string, message: string) {
  await git(root, "add", ".");
  await git(
    root,
    "-c",
    "user.name=Mokly Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "-qm",
    message,
  );
}
