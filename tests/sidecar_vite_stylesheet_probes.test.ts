import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const stylesheet = "src/styles/site.css";
const nearer = "src/styles/node_modules/palette/package.json";

testViteVersions(
  "a stylesheet passes the places that its lookup cannot use",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "vite.config.ts",
      'export default { root: "setup", resolve: { dedupe: ["palette"] } };',
    );
    await fixture.installed("setup", "palette", "teal");
    await fixture.write(stylesheet, '@import "palette/theme";');
    const outside = path.join(fixture.parent, "outside");
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, "package.json"), "{}");
    await fs.mkdir(path.join(fixture.root, "src/styles/node_modules"));
    for (const link of ["node_modules/palette", "palette"])
      await fs.symlink(
        outside,
        path.join(fixture.root, "src/styles", link),
        "junction",
      );
    const result = await fixture.transform(stylesheet);
    assert.match(result.text, /color: teal/u);
    const probed = Object.keys(result.metadataInputs).filter((name) =>
      /^src\/.*palette/u.test(name),
    );
    assert.deepEqual(probed, []);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a package folder with no manifest does not hide a nearer place",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src", "palette", "teal");
    const source = "src/styles/one/two/site.css";
    await fixture.write(source, '@import "palette/theme";');
    for (const left of [
      "two/node_modules/palette/left.txt",
      "node_modules/palette/package.json/left.txt",
    ])
      await fixture.write(`src/styles/one/${left}`, "left by an install");
    const before = await fixture.transform(source);
    assert.match(before.text, /color: teal/u);
    assert.equal(before.metadataInputs[nearer], null);
    await fixture.installed("src/styles", "palette", "maroon");
    const after = await fixture.transform(source);
    assert.match(after.text, /color: maroon/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a stylesheet reports the directory of a path from the Vite root",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(stylesheet, '@import "/src/shared/base";');
    await fixture.write("src/shared/base.css", ".old { color: teal }");
    const before = await fixture.transform(stylesheet);
    assert.match(before.text, /color: teal/u);
    assert.deepEqual(before.metadataDirectories?.["src/shared"], ["base.css"]);
    await fixture.write("src/shared/base", ".new { color: maroon }");
    const after = await fixture.transform(stylesheet);
    assert.match(after.text, /color: maroon/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a new manifest in a local folder replaces the package of a kept value",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src", "palette", "teal");
    await fixture.write(stylesheet, '@import "palette/theme";');
    const folder = "src/styles/palette/theme";
    await fixture.write(`${folder}/theme.css`, ".local { color: maroon }");
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("text", 'import text from "./styles/site.css?inline";'),
    );
    const before = await fixture.compile();
    assert.match((await fixture.render(before)).html, /color: teal/u);
    await fixture.write(`${folder}/package.json`, '{"style":"./theme.css"}');
    const after = await fixture.compile();
    assert.match((await fixture.render(after)).html, /color: maroon/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a package root that a stylesheet does not need is not its input",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src/styles", "palette", "teal");
    await fixture.write(stylesheet, '@import "palette/theme";');
    const result = await fixture.transform(stylesheet);
    assert.match(result.text, /color: teal/u);
    const directories = Object.keys(result.metadataDirectories ?? {});
    assert.deepEqual(
      directories.filter((name) => name.includes("palette")).sort(),
      ["src/styles/palette", "src/styles/palette/theme"],
    );
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a place that cannot be read fails no request",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "vite.config.ts",
      `import { resolve } from "node:path";
      export default {
        root: "setup",
        resolve: { dedupe: ["palette"] },
        plugins: [{ name: "mapped", enforce: "pre", resolveId(source) {
          if (source === "./mapped") return resolve(import.meta.dirname, "src/actual.ts");
        } }],
      };`,
    );
    await fixture.write("src/actual.ts", 'export default "actual";');
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("mapped", 'import mapped from "./mapped";'),
    );
    await fs.mkdir(path.join(fixture.root, "setup"));
    const loop = path.join(fixture.root, "src/mapped");
    await fs.symlink(loop, loop, "junction");
    const result = await fixture.compile();
    assert.match((await fixture.render(result)).html, /actual/u);
    await fixture.sidecar.call("shutdown");
  },
);
