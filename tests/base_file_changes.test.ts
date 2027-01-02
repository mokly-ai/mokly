import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

const message =
  /Base file changed during the build: color\.txt\. If the setup/u;

/** A page that runs `before` in each render, outside the working tree only. */
const page = (
  html: string,
  before = "",
) => `import { definePage } from "@mokly/mokly";
import fs from "node:fs";
export const page = definePage({ path: "first", title: "First", description: "", render() {
  if (!fs.existsSync(".git")) { ${before} }
  return ${html};
} });`;
const document = (text: string) =>
  `'<!doctype html><html><head></head><body><p>${text}</p></body></html>'`;

/** Build a working tree with the `head` files over a commit of the `base` files. */
async function compare(
  context: TestContext,
  base: Record<string, string>,
  head: Record<string, string>,
) {
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "color.txt": "gray",
    ...base,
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
  for (const [name, text] of Object.entries(head))
    await write(root, name, text);
  return build(root, ["--sidecars=1"]);
}

const postcss = {
  "mokly.config.json": stylesheetConfig(["src/first.css"], {
    compiler: undefined,
    postcss: "postcss.mjs",
    review: { base: "fixture-base" },
  }),
  "postcss.mjs": `import fs from "node:fs";
    export default { plugins: [{ postcssPlugin: "color", Once(root) {
      const value = fs.readFileSync("color.txt", "utf8");
      root.walkDecls("color", (declaration) => { declaration.value = value; });
    } }] };`,
  "src/first.css": "p { color: black; }",
};
const change = 'fs.writeFileSync("color.txt", "navy");';

test("a base page that changes a read file makes Changes unavailable after the comparison", async (context) => {
  const { index, stderr } = await compare(
    context,
    { ...postcss, "src/first.mockup.ts": page(document("Before"), change) },
    { "src/first.mockup.ts": page(document("After")) },
  );
  assert.equal(index.changesStatus, "unavailable", stderr);
  assert.match(stderr, message);
});

test("a base page that changes a read file and then fails names both faults", async (context) => {
  const { index, stderr } = await compare(
    context,
    { ...postcss, "src/first.mockup.ts": page('"no document"', change) },
    { "src/first.mockup.ts": page(document("After")) },
  );
  assert.equal(index.changesStatus, "unavailable", stderr);
  assert.match(stderr, message);
  assert.match(stderr, /first\/index\.html/u);
});

test("a changed file of an imported base stylesheet makes Changes unavailable", async (context) => {
  const config = (
    setup = "",
  ) => `import { execFileSync } from "node:child_process";
    import fs from "node:fs";
    import { fileURLToPath } from "node:url";
    const file = fileURLToPath(new URL("color.txt", import.meta.url));
    ${setup}
    export default { plugins: [{ name: "color", transform(code, id) {
      if (!id.includes("first.module.css")) return;
      this.addWatchFile(file);
      return code.replace("COLOR", fs.readFileSync(file, "utf8"));
    } }] };`;
  const { index, stderr } = await compare(
    context,
    {
      "mokly.config.json": stylesheetConfig([], {
        review: { base: "fixture-base" },
      }),
      "vite.config.mjs": config(
        `execFileSync(process.execPath, ["-e", "require('fs').writeFileSync(process.argv[1], 'navy')", file]);`,
      ),
      "src/first.module.css": ".first { color: COLOR; }",
      "src/first.mockup.ts": `import styles from "./first.module.css";
${page(`\`<!doctype html><html><head></head><body><p class="\${styles.first}">First</p></body></html>\``)}`,
    },
    { "vite.config.mjs": config() },
  );
  assert.equal(index.changesStatus, "unavailable", stderr);
  assert.match(stderr, message);
});
