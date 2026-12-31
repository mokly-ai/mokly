import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

/** A package that imports itself, with other exports on each side. */
const source = (name: string, side: "head" | "base", version = "2.0.0") => ({
  "package.json": JSON.stringify({
    name,
    version,
    type: "module",
    exports: { "./*": side === "head" ? "./*" : "./old-*" },
  }),
  "value.js": `export default "new ${name} of the ${side}";`,
  "old-value.js": `export default "old ${name} of the ${side}";`,
  "self.js": `export { default } from "${name}/value.js";`,
});

test("a base keeps the own file of a package that the Vite root links or copies", async (context) => {
  const fixture = await reviewFixture(context, "base");
  const head = path.join(fixture.parent, "app");
  const place = async (folder: string, files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files))
      await write(path.join(folder, file), text);
  };
  const names = ["linked", "copied", "other", "mapped"];
  for (const name of names)
    await place(path.join(fixture.root, "src", name), source(name, "base"));
  const installed = path.join(head, "site/node_modules");
  // The head moved the linked package and gave it another version.
  const moved = path.join(head, "packages/linked");
  await place(moved, source("linked", "head", "3.0.0"));
  await link(moved, path.join(installed, "linked"));
  await place(path.join(head, "src/copied"), source("copied", "head"));
  await place(path.join(installed, "copied"), source("copied", "head"));
  for (const name of ["other", "mapped"]) {
    await place(path.join(head, "src", name), source(name, "head"));
    const files = source(name, "head", "1.0.0");
    await place(path.join(installed, name), files);
  }
  await fixture.write("site/index.html", "");
  await fixture.write(
    "vite.config.mjs",
    `import path from "node:path";
     export default {
       root: "site",
       resolve: { dedupe: ${JSON.stringify(names)} },
       ssr: { noExternal: true },
       plugins: [{
         name: "map",
         enforce: "pre",
         resolveId: (id, importer) => id === "mapped/value.js"
           ? path.join(path.dirname(importer), "value.js")
           : undefined,
       }],
     };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `[${names.join(", ")}].join(", ")`,
      names.map((name) => `import ${name} from "./${name}/self.js";`).join(""),
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  assert.match(
    html,
    /old linked of the base, old copied of the base, new other of the head, new mapped of the base/u,
  );
  await fixture.sidecar.call("shutdown");
});
