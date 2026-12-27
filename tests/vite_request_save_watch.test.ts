import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import {
  component,
  htmlScreen,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const layout = "packages/local/layout.json";
const helper = "data/helper.js";
const site = "src/site.css";
const options = (define: boolean) =>
  JSON.stringify({ compilerOptions: { useDefineForClassFields: define } });
const value = `class Base {
  get value(): string { return "assigned"; }
  set value(_: string) {}
}
class Card extends Base { value = "defined"; }
export const value = new Card().value;`;

/**
 * A package whose text depends on an extended compiler option, and a stylesheet whose hook
 * keeps the text of a helper. A transform that matches `held` waits while `gate` exists.
 */
async function gatedSite(context: TestContext, held: string, gated: boolean) {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([site]),
    "vite.config.ts": `import fs from "node:fs";
      const at = (file) => import.meta.dirname + "/" + file;
      let kept;
      const wait = async (id) => {
        while (id.includes("${held}") && fs.existsSync(at("gate"))) {
          fs.writeFileSync(at("waiting"), "");
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
      };
      export default { plugins: [
        { name: "css", enforce: "pre", async transform(code, id) {
          if (!id.includes("/site.css")) return;
          kept ??= /text-\\w+/.exec((await
            this.environment.transformRequest("/@fs/" + at("${helper}"))).code)[0];
          await wait(id);
          return code + " ." + kept + " { color: red }";
        } },
        { name: "module", enforce: "post", async transform(_code, id) {
          if (id.includes("/value.ts")) await wait(id);
        } },
      ] };`,
    [helper]: 'export default "text-first";',
    [site]: ".site { color: teal }",
    "src/home.screen.html": htmlScreen,
    "src/card.mockup.tsx": component(
      'import { value } from "local";',
      "<p>{value}</p>",
    ),
    "packages/local/package.json":
      '{"name":"local","type":"module","exports":"./value.ts"}',
    "packages/local/tsconfig.json": '{"extends":"./layout.json"}',
    [layout]: options(true),
    "packages/local/value.ts": value,
    ...(gated && { gate: "" }),
  });
  const modules = path.join(root, "src/node_modules");
  await fs.mkdir(modules);
  await fs.symlink(
    path.join(root, "packages/local"),
    path.join(modules, "local"),
    "junction",
  );
  return root;
}

/** Save a file while a transform waits, and let the transform go on. */
async function save(root: string, file: string, text: string) {
  const at = (name: string) => path.join(root, name);
  while (!(await fs.stat(at("waiting")).catch(() => undefined)))
    await setTimeout(20);
  await fs.writeFile(at(file), text);
  await fs.rm(at("gate"));
}

interface Save {
  name: string;
  held: string;
  saved: [file: string, text: string];
  edit: [file: string, text: string];
  shown: [route: string, expected: RegExp];
}

const saves: Save[] = [
  {
    name: "a compiler option",
    held: "/value.ts",
    saved: [layout, options(false)],
    edit: ["packages/local/value.ts", `${value}\n// edit`],
    shown: ["card/index.mobile.html", /assigned/u],
  },
  {
    name: "a helper of a stylesheet hook",
    held: "/site.css",
    saved: [helper, 'export default "text-second";'],
    edit: [site, ".site { color: teal } .edited { color: navy }"],
    shown: ["styles/src/site.css", /text-second/u],
  },
];

for (const { name, held, saved, shown } of saves)
  test(`Serve shows a save of ${name} during its first request`, async (context) => {
    const root = await gatedSite(context, held, true);
    const saving = save(root, ...saved);
    await withSetupWatch(context, root, ({ reach }) => reach(...shown));
    await saving;
  });

for (const { name, held, saved, edit, shown } of saves)
  test(`Serve shows a save of ${name} during the request of an edit`, async (context) => {
    const root = await gatedSite(context, held, false);
    await withSetupWatch(context, root, async ({ read, reach, write }) => {
      assert.doesNotMatch(await read(shown[0]), shown[1]);
      await write("gate", "");
      await write(...edit);
      await save(root, ...saved);
      await reach(...shown);
    });
  });
