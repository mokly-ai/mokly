import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { htmlScreen, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { folders } from "./fixtures/vite_workspace_layout.js";
import { consumer } from "./helpers/mokly_serve.js";

const pkg = "packages/local";
const stylesheet = "styles/src/site.css";
const note = (edit: number) => htmlScreen.replace("</", ` note ${edit}</`);

const component = (name: string) => `import { value } from "local";
import { defineScreen } from "@mokly/mokly";
export default defineScreen({ path: "${name}", title: "${name}", description: "",
  render: () => <p>{value}</p> });`;

/**
 * A workspace package whose layout file selects its sources. `edit` is what the
 * setup does to `layout` when it compiles a file that reads the package for the
 * `compile`th time.
 */
async function workspace(
  context: TestContext,
  config: string,
  edit: string,
  files: Record<string, string>,
) {
  const root = await consumer(context, {
    "mokly.config.json": config,
    "setup.mjs": `import fs from "node:fs";
      const layout = new URL("./${pkg}/layout.json", import.meta.url);
      const log = new URL("./compiles.log", import.meta.url);
      const compiled = () => {
        fs.appendFileSync(log, "compile\\n");
        const compile = fs.readFileSync(log, "utf8").trim().split("\\n").length;
        ${edit}
      };
      export default {
        css: { postcss: { plugins: [{ postcssPlugin: "writer", OnceExit(root) {
          if (root.source.input.file.includes("/site.css")) compiled();
        } }] } },
        plugins: [{ name: "writer", enforce: "pre", transform(_code, id) {
          if (id.includes("/value.")) compiled();
        } }],
      };`,
    "vite.config.ts": 'export { default } from "./setup.mjs";',
    "compiles.log": "",
    "src/note.screen.html": note(0),
    ...files,
    [`${pkg}/package.json`]: JSON.stringify({
      name: "local",
      type: "module",
      exports: {
        ".": "./compiled/value.js",
        "./theme.css": "./compiled/theme.css",
      },
    }),
    [`${pkg}/tsconfig.json`]: '{"extends":"./layout.json"}',
    [`${pkg}/layout.json`]: folders("compiled"),
    [`${pkg}/compiled/value.js`]: 'export const value = "built";',
    [`${pkg}/compiled/theme.css`]: ".built { color: red }",
    [`${pkg}/source/value.ts`]: 'export const value: string = "source";',
    [`${pkg}/source/theme.css`]: ".source { color: teal }",
  });
  for (const part of ["src", "other"]) {
    const modules = path.join(root, part, "node_modules");
    await fs.mkdir(modules, { recursive: true });
    await fs.symlink(
      path.join(root, pkg),
      path.join(modules, "local"),
      "junction",
    );
  }
  return root;
}

/** Remove the build output from the layout, so the package gives its build. */
const moved = (compile: number) =>
  `if (compile === ${compile}) fs.writeFileSync(layout, ${JSON.stringify(folders("other"))});`;
/** Write the same layout with other bytes. */
const rewritten = `fs.writeFileSync(layout, ${JSON.stringify(folders("compiled"))} + " ".repeat(compile));`;

test("Serve publishes a layout edit during the compile of a module", async (context) => {
  const root = await workspace(context, stylesheetConfig([]), moved(2), {
    "src/card.mockup.tsx": component("card"),
  });
  await withSetupWatch(context, root, async ({ reach, write }) => {
    await reach("card/index.mobile.html", /source/u);
    await write(
      `${pkg}/source/value.ts`,
      'export const value: string = "edited source";',
    );
    await reach("card/index.mobile.html", /built/u);
  });
});

test("Serve publishes a layout edit during the compile of a stylesheet", async (context) => {
  const root = await workspace(
    context,
    stylesheetConfig(["src/site.css"]),
    moved(1),
    { "src/site.css": '@import "local/theme.css";' },
  );
  await withSetupWatch(context, root, ({ reach }) =>
    reach(stylesheet, /built/u),
  );
});

/** Without its layout file the package gives its build too. */
const deleted = (compile: number) =>
  `if (compile === ${compile}) fs.rmSync(layout);`;

test("Serve publishes a layout deletion during the first compile of a stylesheet import", async (context) => {
  const root = await workspace(
    context,
    stylesheetConfig(["src/site.css"]),
    deleted(2),
    { "src/site.css": ".first { color: navy }" },
  );
  await withSetupWatch(context, root, async ({ reach, write }) => {
    await reach(stylesheet, /first/u);
    await write("src/site.css", '@import "local/theme.css";');
    await reach(stylesheet, /built/u);
  });
});

/** A loop compiles the package again in each rebuild before the last edit here. */
async function editNotes(
  root: string,
  { reach, write }: Parameters<Parameters<typeof withSetupWatch>[2]>[0],
) {
  for (const edit of [1, 2, 3, 4]) {
    await write("src/note.screen.html", note(edit));
    await reach("note/index.mobile.html", new RegExp(`note ${edit}`, "u"));
  }
  const log = await fs.readFile(path.join(root, "compiles.log"), "utf8");
  return log.trim().split("\n").length;
}

test("Serve does not loop when each graph of a bundle writes the layout file", async (context) => {
  const setup = 'export { default } from "../setup.mjs";';
  const root = await workspace(
    context,
    JSON.stringify({
      compiler: "vite",
      parts: ["src", "other"].map((dir) => ({
        dir,
        roots: [{ dir: "." }],
      })),
    }),
    rewritten,
    {
      "src/card.mockup.tsx": component("card"),
      "src/vite.config.ts": setup,
      "other/page.mockup.tsx": component("page"),
      "other/vite.config.ts": setup,
    },
  );
  await withSetupWatch(
    context,
    root,
    async (watch) => {
      // Each of the two graphs compiles the package, and again after its write.
      assert.equal(await editNotes(root, watch), 4);
    },
    3,
  );
});

test("Serve does not loop when each compile of a stylesheet writes the layout file", async (context) => {
  const source = '@import "local/theme.css";';
  const root = await workspace(
    context,
    stylesheetConfig(["src/site.css"]),
    rewritten,
    { "src/site.css": source },
  );
  await withSetupWatch(context, root, async (watch) => {
    assert.equal(await editNotes(root, watch), 2);
    await watch.write("src/site.css", `${source} .edited { color: navy }`);
    await watch.reach(stylesheet, /edited/u);
    assert.equal(await editNotes(root, watch), 3);
  });
});

for (const sidecars of [1, 3])
  test(`Serve does not loop when modules and stylesheets write one layout file, with ${sidecars} sidecars`, async (context) => {
    const source = '@import "local/theme.css";';
    const sheets = ["site.css", "two/site.css", "three/site.css"];
    const [first, second] = sheets;
    const root = await workspace(
      context,
      stylesheetConfig([`src/${first}`, `src/${second}`]),
      'fs.appendFileSync(layout, " ");',
      {
        "src/card.mockup.tsx": `import "./three/site.css"; ${component("card")}`,
        ...Object.fromEntries(sheets.map((sheet) => [`src/${sheet}`, source])),
      },
    );
    await withSetupWatch(
      context,
      root,
      async (watch) => {
        await editNotes(root, watch);
        const compiles = await editNotes(root, watch);
        assert.equal(await editNotes(root, watch), compiles);
        await watch.write(`${pkg}/layout.json`, folders("other"));
        for (const sheet of [first, second])
          await watch.reach(`styles/src/${sheet}`, /built/u);
        await watch.reach("card/index.mobile.html", /built/u);
      },
      sidecars,
    );
  });
