import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import {
  testViteVersions,
  viteFixture,
  viteScreenFile,
} from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { build, git, write } from "./helpers/static_changes.js";

const setup = `export default {
  root: "site",
  resolve: { dedupe: ["react", "react-dom", "loaded", "compiled"] },
  ssr: { noExternal: ["compiled"] },
};`;
const styles = "static/mokly-generated/styles/src/screen.mockup.tsx.css";

/** A copy of a package whose files name the folder that holds it. */
const copy = (folder: string, name: string) => ({
  [`${folder}/node_modules/${name}/package.json`]: JSON.stringify({
    name,
    type: "module",
    main: "index.js",
  }),
  [`${folder}/node_modules/${name}/index.js`]: `export default "${name} of ${folder}";`,
  [`${folder}/node_modules/${name}/theme.css`]: `.${name}-of-${folder} { color: teal }`,
  [`${folder}/node_modules/${name}/plugin.js`]: `export default ({ addUtilities }) =>
    addUtilities({ ".${name}": { fontFamily: "${folder}" } });`,
});

/**
 * Compare two commits that differ in a note. The Vite root is `site`, and the
 * sources in `src` have their own copy of each package.
 */
async function noteChange(context: TestContext, files: Record<string, string>) {
  const { root } = await viteFixture(context);
  await fs.rm(path.join(root, "src"), { recursive: true });
  await fs.rm(path.join(root, "vite.config.ts"));
  for (const [file, text] of Object.entries({
    ".gitignore": "node_modules\n.context\n",
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      roots: [{ dir: "src" }],
      review: { base: "fixture-base" },
    }),
    "site/index.html": "",
    ...files,
  }))
    await write(root, file, text);
  await git(root, "init", "-q");
  await git(root, "config", "user.name", "Mokly Test");
  await git(root, "config", "user.email", "test@example.com");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "base");
  await git(root, "branch", "fixture-base");
  await write(root, "note.txt", "changed");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "note");
  const { index, output, stderr } = await build(root);
  assert.deepEqual(
    index.screens.map(({ path, changes }) => ({ path, ...changes })),
    [{ path: "vite", status: "ready", included: false, kind: "unmodified" }],
    stderr,
  );
  return {
    page: await fs.readFile(viteScreenFile(output), "utf8"),
    css: await fs.readFile(path.join(output, styles), "utf8"),
  };
}

const screen = (imports: string, contents: string) => `
  import { defineScreen } from "@mokly/mokly";
  import "./site.css";
  ${imports}
  export const screen = defineScreen({
    path: "vite", title: "Vite", description: "", render: () => <p className="tools">${contents}</p>,
  });`;

test("both sides of Changes take a deduped package from the Vite root", async (context) => {
  const { page, css } = await noteChange(context, {
    "vite.config.mjs": setup,
    ...copy("site", "loaded"),
    ...copy("site", "compiled"),
    ...copy("src", "loaded"),
    ...copy("src", "compiled"),
    "src/site.css": '@import "loaded/theme.css";',
    "src/screen.mockup.tsx": screen(
      'import loaded from "loaded"; import compiled from "compiled";',
      "{loaded}, {compiled}",
    ),
  });
  assert.match(page, /loaded of site, compiled of site/u);
  assert.match(css, /\.loaded-of-site /u);
  assert.doesNotMatch(css, /-of-src/u);
});

testViteVersions(
  "a base takes a deduped package from the root of the installation",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "base", vite);
    for (const [file, text] of Object.entries({
      ...copy("site", "loaded"),
      ...copy("site", "compiled"),
      ...copy("src", "loaded"),
      ...copy("src", "compiled"),
    }))
      await write(path.join(fixture.parent, "app"), file, text);
    await fixture.write("site/index.html", "");
    await fixture.write("vite.config.mjs", setup);
    await fixture.write("src/site.css", '@import "loaded/theme.css";');
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage(
        'loaded + ", " + compiled + css',
        'import loaded from "loaded"; import compiled from "compiled"; import css from "./site.css?inline";',
      ),
    );
    const bundle = await fixture.compile();
    const passed = "src/node_modules/loaded/package.json";
    assert.equal(bundle.compiled.metadataInputs[passed], undefined);
    const { html } = await fixture.render(bundle);
    assert.match(html, /loaded of site, compiled of site/u);
    assert.match(html, /\.loaded-of-site /u);
    assert.doesNotMatch(html, /of-src/u);
    await fixture.sidecar.call("shutdown");
  },
);

test("a package that imports itself takes another package of its name from the Vite root on both sides of Changes", async (context) => {
  const { page, css } = await noteChange(context, {
    "vite.config.mjs": setup,
    ...copy("site", "loaded"),
    "src/package.json": JSON.stringify({
      name: "loaded",
      version: "2.0.0",
      type: "module",
      exports: { "./*": "./*" },
    }),
    "src/index.js": 'export default "loaded of its own";',
    "src/theme.css": ".loaded-of-its-own { color: teal }",
    "src/site.css": '@import "loaded/theme.css";',
    "src/screen.mockup.tsx": screen(
      'import loaded from "loaded/index.js";',
      "{loaded}",
    ),
  });
  assert.match(page, /loaded of site/u);
  assert.match(css, /\.loaded-of-site /u);
  assert.doesNotMatch(css, /its-own/u);
});

test("both sides of Changes take a plugin of Tailwind from the Vite root", async (context) => {
  const { css } = await noteChange(context, {
    "vite.config.mjs":
      'import tailwindcss from "@tailwindcss/vite"; export default { root: "site", plugins: [tailwindcss()] };',
    ...copy("site", "tools"),
    ...copy("src", "tools"),
    "src/site.css": `@import "tailwindcss" source(none);
      @plugin "tools/plugin.js";
      @source inline("tools");`,
    "src/screen.mockup.tsx": screen("", "Tools"),
  });
  assert.match(css, /font-family: site/u);
});

test("a base starts the lookup of a plugin at the folder that it names", async (context) => {
  const fixture = await reviewFixture(context, "base");
  for (const [file, text] of Object.entries({
    ...copy("site", "tools"),
    ...copy("src", "tools"),
  }))
    await write(path.join(fixture.parent, "app"), file, text);
  await fixture.write("site/index.html", "");
  await fixture.write(
    "vite.config.mjs",
    `import path from "node:path";
     let resolve;
     export default { root: "site", plugins: [{
       name: "lookups",
       configResolved(config) { resolve = config.createResolver(); },
       resolveId: (id) => id === "virtual:lookups" ? "\\0lookups" : undefined,
       async load(id) {
         if (id !== "\\0lookups") return;
         const files = [];
         for (const name of ["*", "absent.js", undefined]) {
           const importer = name && path.join(import.meta.dirname, "src", name);
           const file = await resolve("tools/plugin.js", importer);
           files.push(name + " " + path.basename(path.resolve(file, "../../..")));
         }
         return "export default " + JSON.stringify(files.join(", "));
       },
     }] };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("lookups", 'import lookups from "virtual:lookups";'),
  );
  const { html } = await fixture.render(await fixture.compile());
  assert.match(html, /\* src, absent\.js site, undefined site/u);
  await fixture.sidecar.call("shutdown");
});

test("a head runs the alias of a plugin lookup one time", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write(
    "vite.config.mjs",
    `import path from "node:path";
     let resolve, calls = 0;
     export default {
       resolve: { alias: [{
         find: "target",
         replacement: path.join(import.meta.dirname, "src/review.mockup.ts"),
         customResolver(id) { calls += 1; return id; },
       }] },
       plugins: [{
         name: "lookups",
         configResolved(config) { resolve = config.createResolver(); },
         resolveId: (id) => id === "virtual:calls" ? "\\0calls" : undefined,
         async load(id) {
           if (id !== "\\0calls") return;
           await resolve("target", path.join(import.meta.dirname, "src/review.mockup.ts"));
           return "export default " + calls;
         },
       }],
     };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage('"calls " + calls', 'import calls from "virtual:calls";'),
  );
  const { html } = await fixture.render(await fixture.compile());
  assert.match(html, /calls 1</u);
  await fixture.sidecar.call("shutdown");
});
