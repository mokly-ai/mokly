import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { testViteVersions } from "./fixtures/vite/support.js";
import type { ViteTestPackage } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const far = "src/node_modules/ui";
const near = "src/parts/node_modules/ui";

/**
 * A page whose module imports `source` of the package `ui` after another module.
 * While `arrives` is there, the transform of that other module writes its files,
 * and a text with `link:` makes a link to another path of the project. The transform
 * ends when the clock is past the change time of each file that it writes. A lookup in
 * the same millisecond counts the file as absent, and then asks for no fresh worker.
 */
async function arriving(
  context: TestContext,
  vite: ViteTestPackage,
  source: string,
) {
  const fixture = await lookupFixture(context, vite);
  const { write } = fixture;
  await write(`${far}/package.json`, '{"name":"ui","main":"index.js"}');
  await write(`${far}/index.js`, 'module.exports = "earlier";');
  await write(`${far}/dir/index.js`, 'module.exports = "earlier";');
  await write(
    "src/parts/value.ts",
    `import "./first.js"; export { default } from "${source}";`,
  );
  await write(
    "src/review.mockup.ts",
    reviewPage("value", 'import value from "./parts/value.js";'),
  );
  await write(
    "vite.config.ts",
    `import fs from "node:fs";
    import path from "node:path";
    const arrives = path.join(import.meta.dirname, "arrives.json");
    export default { plugins: [{ name: "arrives", transform(code, id) {
      if (!id.endsWith("first.ts") || !fs.existsSync(arrives)) return;
      const files = JSON.parse(fs.readFileSync(arrives, "utf8"));
      for (const [name, text] of Object.entries(files)) {
        const file = path.join(import.meta.dirname, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (!text.startsWith("link:")) {
          fs.writeFileSync(file, text);
          while (Date.now() <= fs.statSync(file).ctimeMs);
        } else if (!fs.existsSync(file))
          fs.symlinkSync(path.join(import.meta.dirname, text.slice(5)), file);
      }
    } }] };`,
  );
  return Object.assign(fixture, {
    /** Save the other module, and compile. */
    edit: async (text: string) => {
      await write("src/parts/first.ts", `export const text = "${text}";`);
      return fixture.compile();
    },
    html: async (bundle: Awaited<ReturnType<typeof fixture.compile>>) =>
      (await fixture.render(bundle)).html,
  });
}

for (const [what, source, files] of [
  [
    "a nearer package",
    "ui",
    {
      [`${near}/index.js`]: 'module.exports = "later";',
      [`${near}/package.json`]: '{"name":"ui","main":"index.js"}',
    },
  ],
  [
    "a better file of the package",
    "ui/dir",
    { [`${far}/dir.js`]: 'module.exports = "later";' },
  ],
  ["a link to a nearer package", "ui", { [near]: "link:linked" }],
  [
    "a link to a better file of the package",
    "ui/dir",
    { [`${far}/dir.js`]: "link:linked/index.js" },
  ],
] as const)
  testViteVersions(
    `a Vite request needs a fresh worker for ${what} that arrives while it compiles, and the next ones keep their worker`,
    async (context, vite) => {
      const fixture = await arriving(context, vite, source);
      await fixture.write("linked/package.json", '{"name":"ui"}');
      await fixture.write("linked/index.js", 'export default "later";');
      assert.match(await fixture.html(await fixture.edit("first")), /earlier/u);
      await fixture.write("arrives.json", JSON.stringify(files));
      await assert.rejects(fixture.edit("second"), {
        code: "fresh-worker-required",
      });
      await fixture.replaceWorker();
      for (const text of ["second", "third", "fourth"])
        assert.match(await fixture.html(await fixture.edit(text)), /later/u);
      await fixture.sidecar.call("shutdown");
    },
  );

testViteVersions(
  "a Vite plugin that writes a missed package file in each build keeps its worker",
  async (context, vite) => {
    const fixture = await arriving(context, vite, "ui/dir");
    const files = { [`${far}/dir.js`]: 'module.exports = "later";' };
    await fixture.write("arrives.json", JSON.stringify(files));
    await fixture.edit("first");
    for (const text of ["second", "third", "fourth"])
      assert.match(await fixture.html(await fixture.edit(text)), /later/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite plugin that writes the missing file it watches keeps its worker",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("value", 'import value from "./counter.js";'),
    );
    await fixture.write(
      "vite.config.ts",
      `import fs from "node:fs";
      import path from "node:path";
      export default { plugins: [{ name: "next", transform(code, id) {
        if (!id.endsWith("counter.ts")) return;
        const count = Number(/\\d+/.exec(code)[0]);
        const file = (at) => path.join(import.meta.dirname, at + ".json");
        fs.writeFileSync(file(count), "{}", { flag: "wx" });
        this.addWatchFile(file(count + 1));
      } }] };`,
    );
    for (const count of [1, 2, 3]) {
      await fixture.write("src/counter.ts", `export default ${count};`);
      const { html } = await fixture.render(await fixture.compile());
      assert.match(html, new RegExp(`>${count}<`, "u"));
    }
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a Vite request keeps a package file when a better one arrives as a link to itself",
  async (context, vite) => {
    const fixture = await arriving(context, vite, "ui/dir");
    await fixture.write(
      "vite.config.ts",
      `import fs from "node:fs";
      import path from "node:path";
      export default { plugins: [{ name: "loop", transform(code, id) {
        if (id.endsWith("first.ts") && code.includes("second"))
          fs.symlinkSync("dir.js", path.join(import.meta.dirname, "${far}/dir.js"));
      } }] };`,
    );
    for (const text of ["first", "second"])
      assert.match(await fixture.html(await fixture.edit(text)), /earlier/u);
    await fixture.sidecar.call("shutdown");
  },
);
