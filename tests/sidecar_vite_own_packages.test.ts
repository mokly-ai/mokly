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
  "theme.css": `.new-${name}-of-the-${side} { color: teal }`,
  "old-theme.css": `.old-${name}-of-the-${side} { color: teal }`,
  "self.js": `import css from "./self.css?inline";
    import value from "${name}/value.js";
    export default value + " " + css;`,
  "self.css": `@import "${name}/theme.css";`,
});

test("a base takes the own files of a package unless the Vite root has another package", async (context) => {
  const fixture = await reviewFixture(context, "base");
  const head = path.join(fixture.parent, "app");
  const site = path.join(head, "site");
  const place = async (folder: string, files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files))
      await write(path.join(folder, file), text);
  };
  const install = (name: string, version: string, files = {}) =>
    place(path.join(site, "node_modules", name), {
      ...source(name, "head", version),
      ...files,
    });
  const names = [
    ...["linked", "copied", "stale", "moved", "narrow", "partial"],
    ...["other", "mapped", "wrapped", "aliased"],
  ];
  for (const name of names)
    await place(path.join(fixture.root, "src", name), source(name, "base"));
  for (const name of names.slice(4))
    await place(path.join(head, "src", name), source(name, "head"));
  // The head moved two packages and gave each a new version.
  for (const name of ["linked", "moved"])
    await place(
      path.join(head, "packages", name),
      source(name, "head", "3.0.0"),
    );
  await link(
    path.join(head, "packages/linked"),
    path.join(site, "node_modules/linked"),
  );
  await install("moved", "3.0.0");
  // The head has a new version of two packages, and one copy is still the old one.
  for (const name of ["copied", "stale"])
    await place(path.join(head, "src", name), source(name, "head", "3.0.0"));
  await install("copied", "3.0.0");
  await install("stale", "2.0.0");
  const narrow = { name: "narrow", version: "1.0.0", exports: "./value.js" };
  await install("narrow", "1.0.0", { "package.json": JSON.stringify(narrow) });
  for (const name of ["other", "mapped", "wrapped", "aliased"])
    await install(name, "1.0.0");
  // Only the files of an installed package are links to the repository.
  await place(path.join(site, "node_modules/partial"), {
    "package.json": JSON.stringify({
      name: "partial",
      version: "1.0.0",
      exports: { "./*": "./linked/*" },
    }),
  });
  await link(
    path.join(head, "src/partial"),
    path.join(site, "node_modules/partial/linked"),
  );
  await fixture.write("site/index.html", "");
  await fixture.write(
    "vite.config.mjs",
    `import path from "node:path";
     export default {
       root: "site",
       resolve: {
         dedupe: ${JSON.stringify(names)},
         alias: [{
           find: /^aliased\\/(.*)$/,
           replacement: "$1",
           async customResolver(file, importer) {
             return (await this.resolve("./old-" + file, importer)) ??
               this.resolve("other/" + file, importer);
           },
         }],
       },
       ssr: { noExternal: true },
       plugins: [{
         name: "map",
         enforce: "pre",
         async resolveId(id, importer, options) {
           const own = () => path.join(path.dirname(importer), "value.js");
           if (id === "mapped/value.js") return own();
           if (id !== "wrapped/value.js" || !importer.endsWith("self.js")) return;
           await this.resolve(id, importer, { ...options, skipSelf: true });
           return own();
         },
       }],
     };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `[${names.join(", ")}].join(" ")`,
      names.map((name) => `import ${name} from "./${name}/self.js";`).join(""),
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  const taken = [...html.matchAll(/(?:new|old)[ -][\w -]*?(?:head|base)/gu)];
  assert.deepEqual(
    taken.map(([text]) => text),
    [
      ...names
        .slice(0, 6)
        .flatMap((name) => [
          `old ${name} of the base`,
          `old-${name}-of-the-base`,
        ]),
      ...["new other of the head", "new-other-of-the-head"],
      ...["new mapped of the base", "new-mapped-of-the-head"],
      ...["new wrapped of the base", "new-wrapped-of-the-head"],
      ...["old aliased of the base", "old-aliased-of-the-base"],
    ],
  );
  await fixture.sidecar.call("shutdown");
});
