import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import {
  config,
  lateModules,
  transform,
} from "./fixtures/vite_late_modules.js";
import { nativeRoot, write } from "./helpers/native_resolution.js";

/** A config with hooks that answer names with files of the working tree, whose address `process.env.WORK` holds. */
const vite = `import { registerHooks } from "node:module";
  ${config(
    transform("colors.join()"),
    `const work = fs.readFileSync(process.env.WORK, "utf8");
     const answers = {
       "virtual-required": { url: work + "required.cjs" },
       "virtual-text": { url: work + "text.conf", format: "commonjs" },
       "virtual-asked": { url: work + "asked.mjs?" },
       "virtual-data": { url: work + "data.json", importAttributes: { type: "json" } },
       "virtual-folder": { url: work + "folder", format: "module" },
     };
     registerHooks({
       resolve: (name, context, next) => answers[name]
         ? { ...answers[name], shortCircuit: true }
         : next(name, context),
       load(url, context, next) {
         if (url === work + "folder")
           return { format: "module", source: 'export default "folder";', shortCircuit: true };
         const loaded = next(url, context);
         return url === work + "asked.mjs?"
           ? { ...loaded, source: String(loaded.source).replace("plain", "edited") }
           : loaded;
       },
     });
     const colors = [load("virtual-required")];
     for (const name of ["text", "asked", "data", "folder"])
       colors.push((await import("virtual-" + name)).default);`,
  )}`;

const sources = (side: string) => ({
  "tools/required.cjs": `module.exports = "${side}";`,
  "tools/text.conf": `module.exports = "${side}";`,
  "tools/asked.mjs": `export default "plain ${side}" + import.meta.url.endsWith("?");`,
  "tools/data.json": `"${side}"`,
  "tools/folder/index.txt": side,
});

test("a base loads its own files when a hook of its config names files of the working tree", async (context) => {
  const work = path.join(await nativeRoot(context), "work.txt");
  const { dependencies, bundle, digest, render, shutdown } = await lateModules(
    context,
    { "vite.config.mjs": vite, ...sources("base") },
    "base",
    { ...process.env, WORK: work },
  );
  for (const [file, text] of Object.entries(sources("head")))
    await write(path.join(dependencies, file), text);
  await write(work, `${pathToFileURL(path.join(dependencies, "tools")).href}/`);
  const built = await bundle();
  const { html } = await render(built);
  assert.match(html!, /<body>base,base,edited basetrue,base,folder</);
  const { metadataInputs } = built.compiled;
  for (const file of ["required.cjs", "text.conf", "asked.mjs", "data.json"])
    assert.equal(
      metadataInputs[`tools/${file}`],
      await digest(`tools/${file}`),
    );
  await shutdown();
});
