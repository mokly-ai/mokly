import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { folder, storyProject } from "./fixtures/storybook_vite.js";
import { stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

const page = (name: string) => `import { definePage } from "@mokly/mokly";
export const page = definePage({ path: "${name}", title: "${name}", description: "",
  render: () => '<!doctype html><html><head><link rel="stylesheet" href="../styles/src/${name}.css"></head><body><p>${name}</p></body></html>' });`;

/** Each stylesheet shows the color in its text file, which the config can write while it loads. */
const config = (
  setup: string,
) => `import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const file = (name) => path.join(import.meta.dirname, "data", name + ".txt");
${setup}
export default { plugins: [{ name: "colors", transform(code, id) {
  const name = /(\\w+)\\.css/.exec(id)?.[1];
  if (!name) return;
  this.addWatchFile(file(name));
  return code.replace("COLOR", fs.readFileSync(file(name), "utf8"));
} }] };`;

/** A commit whose config runs `setup`, and a working tree with these `files`. */
async function project(
  context: TestContext,
  setup: string,
  files: Record<string, string>,
) {
  const names = ["first", "second"];
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "mokly.config.json": stylesheetConfig(
      names.map((name) => `src/${name}.css`),
      { review: { base: "fixture-base" } },
    ),
    "vite.config.mjs": config(setup),
    ...Object.fromEntries(
      names.flatMap((name) => [
        [`data/${name}.txt`, "gray"],
        [`src/${name}.css`, "p { color: COLOR; }"],
        [`src/${name}.mockup.ts`, page(name)],
      ]),
    ),
  });
  await commitBase(root);
  for (const [name, text] of Object.entries(files))
    await write(root, name, text);
  return root;
}

async function commitBase(root: string) {
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
}

test("a base stylesheet shows the text that the Vite setup of the base writes into a committed file", async (context) => {
  const root = await project(
    context,
    'fs.writeFileSync(file("first"), "teal"); fs.writeFileSync(file("second"), "teal");',
    {
      "vite.config.mjs": config('fs.writeFileSync(file("first"), "navy");'),
      "data/second.txt": "teal",
    },
  );
  const { index, stderr } = await build(root, ["--sidecars=1"]);
  assert.equal(index.changesStatus, "ready", stderr);
  assert.deepEqual(
    index.pages.map(({ path, changes }) => [
      path,
      "kind" in changes ? changes.kind : changes.status,
    ]),
    [
      ["first", "changed"],
      ["second", "unmodified"],
    ],
  );
});

const child = `execFileSync(process.execPath, ["-e", "require('fs').writeFileSync(process.argv[1], 'navy')", file("first")]);`;
const copied = `const source = fs.mkdtempSync(path.join(os.tmpdir(), "mokly-copy-"));
fs.writeFileSync(path.join(source, "first.txt"), "teal");
fs.cpSync(source, path.dirname(file("first")), { recursive: true, force: false });
fs.rmSync(source, { recursive: true });`;

for (const [name, setup] of [
  [
    "after the Vite setup wrote it",
    `fs.writeFileSync(file("first"), "teal"); ${child}`,
  ],
  ["and a folder copy of the Vite setup skips it", `${child} ${copied}`],
] as const)
  test(`Changes is unavailable when another process writes a base file ${name}`, async (context) => {
    const root = await project(context, setup, {
      "vite.config.mjs": config(""),
    });
    const { index, stderr } = await build(root, ["--sidecars=1", "--strict"]);
    assert.equal(index.changesStatus, "unavailable", stderr);
    assert.match(
      stderr,
      /Base file changed during the build: data\/first\.txt\. If the setup of the base does not write this file/u,
    );
  });

test("a base Storybook setup can write a file again that its folder copy made", async (context) => {
  const root = await storyProject(context, {
    [`${folder}/main.ts`]: `import fs from "node:fs";
      import { createRequire } from "node:module";
      const require = createRequire(import.meta.url);
      const at = (name) => new URL(name, import.meta.url);
      const made = require.resolve("./made/value.json");
      fs.cpSync(at("template"), at("made"), { recursive: true });
      fs.writeFileSync(made, JSON.stringify(String(process.hrtime.bigint())));
      export default { framework: "@storybook/react-vite" };`,
    [`${folder}/template/value.json`]: "0",
    [`${folder}/made/value.json`]: "0",
  });
  await commitBase(root);
  const { index, stderr } = await build(root, ["--sidecars=1"]);
  assert.equal(index.changesStatus, "ready", stderr);
});

test("a base PostCSS module can write a file again that its folder copy made", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "mokly.config.json": stylesheetConfig(["src/first.css"], {
      compiler: undefined,
      postcss: "postcss.mjs",
      review: { base: "fixture-base" },
    }),
    "postcss.mjs": `import fs from "node:fs";
      const at = (name) => new URL(name, import.meta.url);
      fs.cpSync(at("template"), at("made"), { recursive: true });
      fs.writeFileSync(at("made/value.txt"), String(process.hrtime.bigint()));
      export default { plugins: [] };`,
    "template/value.txt": "0",
    "made/value.txt": "0",
    "src/first.css": "p { color: red; }",
    "src/first.mockup.ts": page("first"),
  });
  await commitBase(root);
  const { index, stderr } = await build(root, ["--sidecars=1"]);
  assert.equal(index.changesStatus, "ready", stderr);
});
