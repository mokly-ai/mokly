import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";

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
    await fixture.write("src/styles/deep/site.css", '@import "palette/theme";');
    await fixture.write(
      "src/styles/deep/node_modules/palette/left.txt",
      "left by an install",
    );
    const before = await fixture.transform("src/styles/deep/site.css");
    assert.match(before.text, /color: teal/u);
    assert.equal(before.metadataInputs[nearer], null);
    await fixture.installed("src/styles", "palette", "maroon");
    const after = await fixture.transform("src/styles/deep/site.css");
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
  "only a lookup that tries an index file reports the folder at its path",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src/styles", "palette", "teal");
    await fixture.write(stylesheet, '@import "palette/theme";');
    const folder = "src/styles/palette/theme";
    const css = await fixture.transform(stylesheet);
    assert.deepEqual(css.metadataDirectories?.["src/styles/palette"], []);
    assert.ok(!Object.hasOwn(css.metadataDirectories, folder));
    await fixture.write("src/styles/site.scss", '@import "palette/theme";');
    const sass = await fixture.transform("src/styles/site.scss");
    assert.deepEqual(sass.metadataDirectories?.[folder], []);
    await fixture.sidecar.call("shutdown");
  },
);
