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
import { link } from "./helpers/native_resolution.js";

const color = "tools/color.cjs";
const stylesheet = "styles/src/site.css";
const note = (edit: number) => htmlScreen.replace("</", ` note ${edit}</`);

/** `before` runs in each transform of a stylesheet before the plugin requires its module. */
function site(context: TestContext, before = "") {
  return consumer(context, {
    "mokly.config.json": stylesheetConfig(["src/site.css", "src/two.css"]),
    "postcss.config.cjs": `const fs = require("node:fs");
      module.exports = { plugins: [{ postcssPlugin: "late", Once(root) {
        fs.appendFileSync(__dirname + "/transforms.log", "t");
        ${before}
        const { color } = require("./${color}");
        root.walkDecls("color", (declaration) => { declaration.value = color; });
      } }] };`,
    "transforms.log": "",
    [color]: 'exports.color = "navy";',
    "src/site.css": ".site { color: red }",
    "src/two.css": ".two { color: red }",
    "src/note.screen.html": note(0),
  });
}

test("Serve shows each edit of a module that a PostCSS plugin requires for a stylesheet", async (context) => {
  const root = await site(context);
  const log = () => fs.readFile(path.join(root, "transforms.log"), "utf8");
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(stylesheet), /navy/u);
    for (const value of ["maroon", "olive"]) {
      const before = (await log()).length;
      await publish(() => write(color, `exports.color = "${value}";`));
      assert.match(await read(stylesheet), new RegExp(value, "u"));
      assert.match(await read("styles/src/two.css"), new RegExp(value, "u"));
      assert.equal((await log()).length, before + 2);
    }
  });
});

test("Serve does not loop when each stylesheet writes the module that its plugin requires", async (context) => {
  const root = await site(
    context,
    `fs.writeFileSync(__dirname + "/${color}",
       'exports.color = "navy"; // ' + process.hrtime.bigint());`,
  );
  const log = () => fs.readFile(path.join(root, "transforms.log"), "utf8");
  await withSetupWatch(context, root, async ({ reach, write }) => {
    const editNotes = async (first: number) => {
      for (let edit = first; edit < first + 3; edit++) {
        await write("src/note.screen.html", note(edit));
        await reach("note/index.mobile.html", new RegExp(`note ${edit}<`, "u"));
      }
    };
    await editNotes(1);
    await write("src/site.css", ".site { color: red } .edited { margin: 0 }");
    await reach(stylesheet, /edited/u);
    await editNotes(4);
    const settled = await log();
    await editNotes(7);
    assert.equal(await log(), settled);
  });
});

/**
 * `before` runs in each transform of a module before the plugin requires its own module, which
 * `name` selects.
 */
function modules(
  context: TestContext,
  before = "",
  name = color,
  files: Record<string, string> = {},
) {
  return consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "vite.config.mjs": `import fs from "node:fs";
      import { createRequire } from "node:module";
      const load = createRequire(import.meta.url);
      export default { plugins: [{ name: "late", transform(code, id) {
        if (!id.endsWith("/color.ts")) return;
        fs.appendFileSync(import.meta.dirname + "/transforms.log", "t");
        ${before}
        return code.replace("__COLOR__", load("./${name}").color);
      } }] };`,
    "transforms.log": "",
    [color]: 'exports.color = "navy";',
    "src/color.ts": 'export const color = "__COLOR__";',
    "src/card.mockup.tsx": component(
      'import { color } from "./color";',
      "<p>{color}</p>",
    ),
    "src/note.screen.html": note(0),
    ...files,
  });
}

const card = "card/index.mobile.html";

test("Serve shows each edit of a module that a plugin requires for a JavaScript module", async (context) => {
  const root = await modules(context);
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(card), /navy/u);
    for (const value of ["maroon", "olive"]) {
      await publish(() => write(color, `exports.color = "${value}";`));
      assert.match(await read(card), new RegExp(value, "u"));
    }
  });
});

test("Serve shows each edit of a manifest and of a link that select the module of a plugin", async (context) => {
  const main = (file: string) => JSON.stringify({ main: file });
  const root = await modules(context, "", "current", {
    "tools/package.json": main("color.cjs"),
    "tools/other.cjs": 'exports.color = "maroon";',
    "third/package.json": main("color.cjs"),
    "third/color.cjs": 'exports.color = "olive";',
  });
  const current = path.join(root, "current");
  const target = async (folder: string) => {
    await fs.rm(current, { force: true });
    await link(path.join(root, folder), current);
  };
  await target("tools");
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(card), /navy/u);
    for (const [value, edit] of [
      ["maroon", () => write("tools/package.json", main("other.cjs"))],
      ["navy", () => write("tools/package.json", main("color.cjs"))],
      ["olive", () => target("third")],
      ["navy", () => target("tools")],
    ] as const) {
      await publish(edit);
      assert.match(await read(card), new RegExp(value, "u"));
    }
  });
});

test("Serve does not loop when a transform of a JavaScript module writes the module that its plugin requires", async (context) => {
  const root = await modules(
    context,
    `fs.writeFileSync(import.meta.dirname + "/${color}",
       'exports.color = "navy"; // ' + process.hrtime.bigint());`,
  );
  const log = () => fs.readFile(path.join(root, "transforms.log"), "utf8");
  await withSetupWatch(context, root, async ({ reach, write }) => {
    const editNotes = async (first: number) => {
      for (let edit = first; edit < first + 3; edit++) {
        await write("src/note.screen.html", note(edit));
        await reach("note/index.mobile.html", new RegExp(`note ${edit}<`, "u"));
      }
    };
    await editNotes(1);
    await write("src/color.ts", 'export const color = "__COLOR__ edited";');
    await reach(card, /navy edited/u);
    await editNotes(4);
    const settled = await log();
    await editNotes(7);
    assert.equal(await log(), settled);
  });
});
