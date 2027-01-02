import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

/** A page whose source is the same on both sides, and which counts its renders. */
const page = (text: string) => `import fs from "node:fs";
import { definePage } from "@mokly/mokly";
export const page = definePage({ title: "Home", description: "", render: () => {
  fs.appendFileSync(process.env.RENDERS, "x");
  return "<!doctype html><html><head><title>Home</title></head><body>" + ${text} + "</body></html>";
} });`;

test("Changes compares a page when only a file changed that a module of NODE_OPTIONS loads", async (context) => {
  for (const [name, files, text, kind, renders] of [
    [
      "an import",
      (side: string) => ({
        "pre.mjs": 'import value from "./value.mjs"; globalThis.value = value;',
        "value.mjs": `export default "${side}";`,
      }),
      "globalThis.value",
      "changed",
      2,
    ],
    [
      "a file that the module loads during a render",
      (side: string) => ({
        "pre.mjs":
          'import { createRequire } from "node:module"; const require = createRequire(import.meta.url); globalThis.value = () => require("./value.cjs");',
        "value.cjs": `module.exports = "${side}";`,
      }),
      "globalThis.value()",
      "changed",
      2,
    ],
    [
      "a file that the module loads for a page module before a render",
      (side: string) => ({
        "pre.mjs":
          'import { createRequire } from "node:module"; const require = createRequire(import.meta.url); globalThis.value = () => require("./value.cjs");',
        "value.cjs": `module.exports = "${side}";`,
        "src/home.mockup.ts": `const value = globalThis.value();\n${page("value")}`,
      }),
      "value",
      "changed",
      2,
    ],
    [
      "an edit between the processes of the head",
      () => ({
        "pre.mjs":
          'import fs from "node:fs"; import value from "./value.mjs"; globalThis.value = value; if (process.argv[1]?.endsWith("sidecar.js") && process.cwd() !== process.env.WORK) fs.writeFileSync(process.env.WORK + "/value.mjs", "export default `after`;");',
        "value.mjs": 'export default "before";',
      }),
      "globalThis.value",
      "changed",
      2,
    ],
    [
      "another Node process and no change",
      (side: string) => ({
        "pre.mjs":
          'import { execFileSync } from "node:child_process"; if (!process.env.INNER) execFileSync(process.execPath, ["-e", ""], { env: { ...process.env, INNER: "1" } }); globalThis.value = "both";',
        "other.mjs": `// ${side}`,
      }),
      "globalThis.value",
      "unmodified",
      2,
    ],
    [
      "a file that Git ignores and no change",
      (side: string) => ({
        "pre.mjs":
          'import fs from "node:fs"; import value from "./value.mjs"; try { globalThis.value = value + fs.readFileSync("ignored.txt", "utf8"); } catch { globalThis.value = "none"; }',
        "value.mjs": 'export default "both";',
        "other.mjs": `// ${side}`,
      }),
      "globalThis.value",
      "unmodified",
      1,
    ],
  ] as const)
    await context.test(name, async (context) => {
      const root = await consumer(context, {
        "mokly.config.json":
          '{"roots":[{"dir":"src"}],"review":{"base":"base"}}',
        ".gitignore": "node_modules\n.context/\nignored.txt\nrenders\n",
        "ignored.txt": "ignored",
        "src/home.mockup.ts": page(text),
        ...files("base"),
      });
      for (const args of [
        ["init", "-q"],
        ["config", "user.name", "Mokly Test"],
        ["config", "user.email", "test@example.com"],
        ["add", "."],
        ["commit", "-qm", "base"],
        ["branch", "base"],
      ])
        await git(root, ...args);
      for (const [file, text] of Object.entries(files("head")))
        await write(root, file, text);
      const log = path.join(root, "renders");
      const { index, stderr } = await build(
        root,
        ["--sidecars=1"],
        "rich",
        undefined,
        { NODE_OPTIONS: "--import=./pre.mjs", RENDERS: log, WORK: root },
      );
      assert.equal(index.changesStatus, "ready", stderr);
      const changes = index.pages[0]!.changes;
      assert.equal(changes?.status === "ready" && changes.kind, kind);
      assert.equal((await fs.readFile(log, "utf8")).length, renders);
    });
});
