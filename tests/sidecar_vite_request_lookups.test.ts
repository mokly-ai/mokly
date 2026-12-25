import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { app, appStory } from "./fixtures/storybook_folder_graphs.js";
import {
  localPackage,
  ownerAliasSidecar,
} from "./fixtures/storybook_owner_aliases.js";
import { storySource } from "./fixtures/storybook_vite.js";
import {
  testViteVersions,
  viteFixtureWorker,
} from "./fixtures/vite/support.js";
import type { ViteTestPackage } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { entry, pkg, probe, workspace } from "./fixtures/vite_workspace.js";
import { write } from "./helpers/static_changes.js";

const page = "src/review.mockup.ts";

async function lookupFixture(context: TestContext, vite: ViteTestPackage) {
  const fixture = await reviewFixture(context, "head", vite);
  await fixture.write(
    "vite.config.ts",
    `import { resolve } from "node:path";
    export default { resolve: { alias: { "@": resolve(import.meta.dirname, "src/aliased") } } };`,
  );
  const installed = async (directory: string, name: string, color: string) => {
    await fixture.write(
      `${directory}/node_modules/${name}/package.json`,
      JSON.stringify({
        name,
        type: "module",
        exports: { ".": "./index.js", "./theme": "./theme.css" },
      }),
    );
    await fixture.write(
      `${directory}/node_modules/${name}/index.js`,
      `export default "${name}";`,
    );
    await fixture.write(
      `${directory}/node_modules/${name}/theme.css`,
      `.${name} { color: ${color} }`,
    );
  };
  return Object.assign(fixture, {
    installed,
    transform: (stylesheet: string) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: fixture.params,
        stylesheet,
        file: path.join(fixture.root, stylesheet),
      }),
  });
}

const inputs = ({ compiled }: BundleResult) => ({
  metadataInputs: compiled.metadataInputs,
  metadataDirectories: compiled.metadataDirectories,
});

testViteVersions(
  "each Vite request reports only its own lookups on a shared worker",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src", "script", "teal");
    await fixture.installed("src", "palette", "teal");
    await fixture.write("src/site.css", '@import "palette/theme";');
    await fixture.write(
      page,
      reviewPage("script", 'import script from "script";'),
    );

    const script = inputs(await fixture.compile());
    await fixture.replaceWorker();
    const stylesheet = await fixture.transform("src/site.css");
    await fixture.replaceWorker();
    assert.deepEqual(inputs(await fixture.compile()), script);
    assert.deepEqual(await fixture.transform("src/site.css"), stylesheet);
    assert.deepEqual(inputs(await fixture.compile()), script);
    assert.deepEqual(await fixture.transform("src/site.css"), stylesheet);
    await fixture.sidecar.call("shutdown");

    const names = (result: object) => JSON.stringify(result);
    assert.match(names(script), /script/u);
    assert.doesNotMatch(names(script), /palette/u);
    assert.match(names(stylesheet), /palette/u);
    assert.doesNotMatch(names(stylesheet), /node_modules\/script/u);
  },
);

testViteVersions(
  "a later bundle reports the lookups of the modules that Vite keeps",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "vite.config.ts",
      `import { createRequire } from "node:module";
      import { resolve } from "node:path";
      const require = createRequire(import.meta.url);
      let loaded = false;
      export default {
        resolve: { alias: { "@": resolve(import.meta.dirname, "src/aliased") } },
        plugins: [{ name: "late", transform(code, id) {
          if (loaded || !id.endsWith("kept.ts")) return;
          loaded = true;
          require("react/package.json");
        } }],
      };`,
    );
    for (const name of ["script", "palette", "loaded"])
      await fixture.installed("src/parts", name, "teal");
    await fixture.write("src/aliased/theme/index.ts", 'export default "a";');
    await fixture.write("src/parts/text.css", '@import "palette/theme";');
    await fixture.write(
      "src/parts/kept.ts",
      `import script from "script";
      import aliased from "@/theme";
      import text from "./text.css?inline";
      export const kept = script + aliased + text;`,
    );
    const imports = 'import { kept } from "./parts/kept";';
    await fixture.write(page, reviewPage("kept", imports));
    await fixture.compile();
    await fixture.write(page, reviewPage('kept + "edited"', imports));
    const kept = await fixture.compile();
    assert.match((await fixture.render(kept)).html, /edited/u);
    await fixture.replaceWorker();
    assert.deepEqual(inputs(kept), inputs(await fixture.compile()));
    await fixture.sidecar.call("shutdown");
    const directories = kept.compiled.metadataDirectories ?? {};
    for (const directory of ["src/aliased", "src/parts/palette"])
      assert.ok(Object.hasOwn(directories, directory), directory);
  },
);

testViteVersions(
  "a new file in a reported lookup directory changes the stylesheet",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src/styles", "palette", "teal");
    await fixture.write("src/aliased/base.css", ".base { color: teal }");
    await fixture.write("src/styles/exact.css", ".exact { color: teal }");
    for (const [source, directory, file] of [
      ["palette/theme", "src/styles/palette", "theme.css"],
      ["@/base", "src/aliased", "base"],
    ] as const) {
      await fixture.write("src/styles/site.css", `@import "${source}";`);
      const before = await fixture.transform("src/styles/site.css");
      assert.match(before.text, /color: teal/u);
      const names = before.metadataDirectories?.[directory];
      assert.ok(names, source);
      assert.ok(!names.includes(file));
      await fixture.write(`${directory}/${file}`, ".new { color: maroon }");
      const after = await fixture.transform("src/styles/site.css");
      assert.match(after.text, /color: maroon/u);
      assert.ok(
        after.metadataDirectories === undefined ||
          !Object.hasOwn(after.metadataDirectories, directory) ||
          after.metadataDirectories[directory]?.includes(file),
      );
    }
    await fixture.write("src/styles/site.css", '@import "./exact.css";');
    const exact = await fixture.transform("src/styles/site.css");
    assert.ok(
      !Object.hasOwn(exact.metadataDirectories ?? {}, "src/styles"),
      "an exact path needs no directory",
    );
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a stylesheet reports each nearer place for its package",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src", "palette", "teal");
    await fixture.write("src/styles/site.css", '@import "palette/theme";');
    const before = await fixture.transform("src/styles/site.css");
    const nearer = "src/styles/node_modules/palette/package.json";
    assert.match(before.text, /color: teal/u);
    assert.equal(before.metadataInputs[nearer], null);
    await fixture.installed("src/styles", "palette", "maroon");
    const after = await fixture.transform("src/styles/site.css");
    assert.match(after.text, /color: maroon/u);
    assert.equal(typeof after.metadataInputs[nearer], "string");
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a new file replaces the folder index that a kept module imports",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write("src/shared/widget/index.ts", 'export default "old";');
    await fixture.write(
      page,
      reviewPage(
        "widget + aliased",
        'import widget from "./shared/widget"; import aliased from "@/theme";',
      ),
    );
    await fixture.write("src/aliased/theme/index.ts", 'export default "old";');
    const before = await fixture.compile();
    assert.match((await fixture.render(before)).html, /oldold/u);
    for (const directory of ["src/shared", "src/aliased"])
      assert.deepEqual(before.compiled.metadataDirectories?.[directory], []);
    await fixture.write("src/shared/widget.ts", 'export default "new";');
    await fixture.write("src/aliased/theme.ts", 'export default "new";');
    const after = await fixture.compile();
    assert.match((await fixture.render(after)).html, /newnew/u);
    await fixture.sidecar.call("shutdown");
  },
);

test("a later bundle reports the workspace lookups of a kept module", async (context) => {
  const fixture = await workspace(context, probe);
  const params = fixture.params("head");
  await fixture.write(
    "head",
    `${pkg}/tsconfig.json`,
    '{"extends":"./config/base.json"}',
  );
  await fixture.write("head", `${pkg}/config/base.json`, "{}");
  for (const name of ["dropped", "kept"])
    await fixture.write(
      "head",
      `src/${name}.ts`,
      `export { value as ${name} } from "local";`,
    );
  await fixture.write(
    "head",
    entry,
    'export { dropped } from "./dropped"; export { kept } from "./kept";',
  );
  const worker = await viteFixtureWorker(context, params.sourceRoot);
  const compile = () => worker.sidecar.call<BundleResult>("bundle", params);
  await compile();
  await fixture.write("head", entry, 'export { kept } from "./kept";');
  const kept = inputs(await compile());
  await worker.replaceWorker();
  assert.deepEqual(kept, inputs(await compile()));
  await worker.sidecar.call("shutdown");
  for (const name of ["config/base.json", "dist/package.json"])
    assert.ok(Object.hasOwn(kept.metadataInputs ?? {}, `${pkg}/${name}`), name);
  assert.ok(Object.hasOwn(kept.metadataDirectories ?? {}, `${pkg}/src`));
});

test("a later bundle reports the owner alias lookups of a kept module, and a stylesheet its own", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `export { default as value } from "fixture-local";`,
  );
  const stylesheet = "packages/ui/src/button.css";
  await write(fixture.root, stylesheet, '@import "fixture-palette";');
  const probed = "packages/ui/src/node_modules/fixture-palette";
  const css = await fixture.transformStylesheet(stylesheet);
  assert.deepEqual(css.metadataDirectories?.[probed], []);
  assert.ok(!Object.hasOwn(css.metadataDirectories, localPackage));

  await fixture.compile();
  await write(
    fixture.root,
    appStory,
    storySource("value + '!'", "import { value } from '@spike/ui';"),
  );
  const kept = inputs(await fixture.compile());
  await fixture.replaceWorker();
  assert.deepEqual(kept, inputs(await fixture.compile()));
  assert.deepEqual(kept.metadataDirectories?.[localPackage], []);
  assert.ok(!Object.hasOwn(kept.metadataDirectories, probed));
  assert.ok(Object.hasOwn(kept.metadataInputs ?? {}, `${app}/main.ts`));
});
