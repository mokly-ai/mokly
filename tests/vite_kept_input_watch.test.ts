import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import {
  component,
  htmlScreen,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const layout = "packages/local/layout.json";
const helper = "data/helper.js";
const stylesheet = "styles/src/site.css";
const card = "card/index.mobile.html";
const options = (define: boolean) =>
  JSON.stringify({ compilerOptions: { useDefineForClassFields: define } });
const note = (edit: number) => htmlScreen.replace("</", ` note ${edit}</`);

/** A package whose text depends on a compiler option that its configuration extends. */
const optionPackage = {
  "packages/local/package.json":
    '{"name":"local","type":"module","exports":"./value.ts"}',
  "packages/local/tsconfig.json": '{"extends":"./layout.json"}',
  [layout]: options(true),
  "packages/local/value.ts": `class Base {
    get value(): string { return "assigned"; }
    set value(_: string) {}
  }
  class Card extends Base { value = "defined"; }
  export const value = new Card().value;`,
  "src/card.mockup.tsx": component(
    'import { value } from "local";',
    "<p>{value}</p>",
  ),
};

/** `compiled` runs in each transform of the package or of the stylesheet. */
async function site(
  context: TestContext,
  compiled: string,
  files: Record<string, string>,
) {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig(["src/site.css"]),
    "vite.config.ts": `import fs from "node:fs";
      const at = (file) => import.meta.dirname + "/" + file;
      export default { plugins: [{ name: "site", enforce: "pre",
        async transform(code, id) {
          if (!/\\/(?:value\\.ts|site\\.css)/.test(id)) return;
          fs.appendFileSync(at("compiles.log"), id.includes("/site.css") ? "s" : "m");
          const compile = fs.readFileSync(at("compiles.log"), "utf8").length;
          const nested = async () => /text-\\w+/.exec((await
            this.environment.transformRequest("/@fs/" + at("${helper}"))).code)[0];
          ${compiled}
        } }] };`,
    "compiles.log": "",
    [helper]: 'export default "text-first";',
    "src/site.css": ".site { color: teal }",
    "src/note.screen.html": note(0),
    ...files,
  });
  const modules = path.join(root, "src/node_modules");
  await fs.mkdir(modules);
  await fs.mkdir(path.join(root, "packages/local"), { recursive: true });
  await fs.symlink(
    path.join(root, "packages/local"),
    path.join(modules, "local"),
    "junction",
  );
  return root;
}

const nestedText =
  'if (id.includes("/site.css")) return code + " ." + (await nested()) + " { color: red }";';

const twoStylesheets = {
  "mokly.config.json": stylesheetConfig(["src/site.css", "src/two/site.css"]),
  "src/two/site.css": ".two { color: teal }",
};

const setup = 'export { default } from "../vite.config.ts";';
/** Two parts that each load the setup in their own folder. */
const twoSetups = {
  "mokly.config.json": JSON.stringify({
    compiler: "vite",
    parts: ["src", "two"].map((dir) => ({
      dir,
      roots: [{ dir: "." }],
      stylesheets: [{ match: "**", stylesheets: ["site.css"] }],
    })),
  }),
  "src/vite.config.ts": setup,
  "two/vite.config.ts": setup,
  "two/site.css": ".two { color: teal }",
  "two/other.screen.html": htmlScreen,
};

test("Serve shows an edit of a compiler option that a workspace package extends", async (context) => {
  const root = await site(context, "", optionPackage);
  await withSetupWatch(context, root, async ({ read, publish, write }) => {
    assert.match(await read(card), /defined/u);
    await publish(() => write(layout, options(false)));
    assert.match(await read(card), /assigned/u);
  });
});

for (const edited of [false, true])
  test(`Serve shows an edit of a file that a stylesheet hook transforms ${edited ? "after" : "without"} a stylesheet edit`, async (context) => {
    const root = await site(context, nestedText, {});
    await withSetupWatch(context, root, async ({ read, publish, write }) => {
      if (edited)
        await publish(() => write("src/site.css", ".site { color: navy }"));
      assert.match(await read(stylesheet), /text-first/u);
      await publish(() => write(helper, 'export default "text-second";'));
      assert.match(await read(stylesheet), /text-second/u);
    });
  });

for (const [name, compiled, files, compiles, edit] of [
  [
    "a compiler option of a package",
    `if (id.includes("/value.ts")) fs.writeFileSync(at("${layout}"),
       JSON.stringify({ compilerOptions: { jsxFragmentFactory: "part" + compile } }));`,
    optionPackage,
    /^[ms]{3,4}$/u,
    [
      "packages/local/value.ts",
      'export const value = "edited";',
      card,
      /edited/u,
    ],
  ],
  [
    "the file of its nested transform",
    `if (id.includes("/site.css"))
       fs.writeFileSync(at("${helper}"), 'export default "text-' + compile + '";');
     ${nestedText}`,
    {},
    /^s$/u,
    [
      "src/site.css",
      ".site { color: teal } .edited { color: navy }",
      stylesheet,
      /edited/u,
    ],
  ],
  [
    "a file that the hooks of two stylesheets transform",
    `if (id.includes("/site.css"))
       fs.writeFileSync(at("${helper}"), 'export default "text-' + compile + '";');
     ${nestedText}`,
    twoStylesheets,
    /^s{2,6}$/u,
    [
      "src/site.css",
      ".site { color: teal } .edited { color: navy }",
      stylesheet,
      /edited/u,
    ],
  ],
  [
    "a file that the stylesheets of two setups transform",
    `if (id.includes("/site.css"))
       fs.writeFileSync(at("${helper}"), 'export default "text-' + compile + '";');
     ${nestedText}`,
    twoSetups,
    /^s{2,6}$/u,
    [
      "src/site.css",
      ".site { color: teal } .edited { color: navy }",
      stylesheet,
      /edited/u,
    ],
  ],
] as const)
  test(`Serve does not loop when each compile writes ${name}`, async (context) => {
    const root = await site(context, compiled, files);
    const log = () => fs.readFile(path.join(root, "compiles.log"), "utf8");
    await withSetupWatch(context, root, async ({ reach, write }) => {
      const editNotes = async (first: number) => {
        for (let edit = first; edit < first + 3; edit++) {
          await write("src/note.screen.html", note(edit));
          await reach(
            "note/index.mobile.html",
            new RegExp(`note ${edit}<`, "u"),
          );
        }
      };
      await editNotes(1);
      assert.match(await log(), compiles);
      const [file, text, route, expected] = edit;
      await write(file, text);
      await reach(route, expected);
      await editNotes(4);
      const settled = await log();
      await editNotes(7);
      assert.equal(await log(), settled);
    });
  });
