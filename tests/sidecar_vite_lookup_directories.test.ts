import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  app,
  appStory,
  folderGraphFiles,
  folderGraphSidecar,
  loose,
} from "./fixtures/storybook_folder_graphs.js";
import { storySource } from "./fixtures/storybook_vite.js";
import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture, repeatedRequest } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const page = "src/review.mockup.ts";
const site = "src/site.css";
const directory = "src/shared";

/** A Vite setup that writes into the lookup directory after each lookup in it. */
const writer = (write: string) => `import fs from "node:fs";
  const directory = new URL("./${directory}/", import.meta.url);
  let count = 0;
  const write = () => { count += 1; ${write} };
  export default {
    css: { postcss: { plugins: [{ postcssPlugin: "writer", OnceExit: write }] } },
    plugins: [{ name: "writer", enforce: "post", transform(_code, id) {
      if (id.includes("/${directory}/value.")) write();
    } }],
  };`;

testViteVersions(
  "a request reports a lookup directory as the lookup read it",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write(
      "vite.config.ts",
      writer(`fs.writeFileSync(new URL("value.mjs", directory), 'export default "new";');
        fs.writeFileSync(new URL("theme", directory), ".new { color: navy }");`),
    );
    await fixture.write(
      page,
      reviewPage("value", 'import value from "./shared/value";'),
    );
    await fixture.write(site, '@import "./shared/theme";');
    const requests = {
      bundle: async () => {
        const bundle = await fixture.compile();
        return {
          text: (await fixture.render(bundle)).html,
          names: bundle.compiled.metadataDirectories[directory],
        };
      },
      stylesheet: async () => {
        const { text, metadataDirectories } = await fixture.transform(site);
        return { text, names: metadataDirectories?.[directory] };
      },
    };
    for (const [name, request] of Object.entries(requests)) {
      await fs.rm(path.join(fixture.root, directory), {
        recursive: true,
        force: true,
      });
      await fixture.write(`${directory}/value.js`, 'export default "old";');
      await fixture.write(`${directory}/theme.css`, ".old { color: teal }");
      await fixture.replaceWorker();
      const first = await request();
      assert.match(first.text, /old/u, name);
      assert.deepEqual(first.names, ["theme.css", "value.js"], name);
      const second = await request();
      assert.match(second.text, /new/u, name);
    }
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a directory that changes in each request keeps its later list",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const listed = async () =>
      (await fs.readdir(path.join(fixture.root, directory))).sort();
    await fixture.write(
      "vite.config.ts",
      writer(
        'fs.writeFileSync(new URL(`log-${count}.txt`, directory), "log");',
      ),
    );
    await fixture.write(`${directory}/value.js`, 'export default "value";');
    await fixture.write(`${directory}/theme.css`, ".value { color: teal }");
    await fixture.write(
      page,
      reviewPage("value", 'import value from "./shared/value";'),
    );
    await fixture.write(site, '@import "./shared/theme";');
    const transform = repeatedRequest((expected) =>
      fixture.transform(site, expected),
    );
    const requests = {
      bundle: async () =>
        (await fixture.repeatedBundle()).compiled.metadataDirectories[
          directory
        ],
      stylesheet: async () =>
        (await transform()).metadataDirectories?.[directory],
    };
    for (const [name, request] of Object.entries(requests)) {
      assert.notDeepEqual(await request(), await listed(), name);
      await fixture.replaceWorker();
      assert.deepEqual(await request(), await listed(), name);
      assert.deepEqual(await request(), await listed(), name);
    }
    await fixture.sidecar.call("shutdown");
  },
);

test("a file that can win a lookup stays out of the later list until one appears twice", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    writer(`fs.writeFileSync(new URL(\`log-\${count}.txt\`, directory), "");
      if (count > 1) fs.writeFileSync(new URL(\`value.\${count}.txt\`, directory), "");
      if (count === 2) fs.writeFileSync(new URL("value.mjs", directory), 'export default "new";');`),
  );
  await fixture.write(`${directory}/value.js`, 'export default "old";');
  await fixture.write(
    page,
    reviewPage("value", 'import value from "./shared/value";'),
  );
  const logs = ["log-1.txt", "log-2.txt", "log-3.txt"];
  for (const [text, names] of [
    [/old/u, ["value.js"]],
    [/old/u, [...logs.slice(0, 2), "value.js"]],
    [/new/u, [...logs, "value.2.txt", "value.3.txt", "value.js", "value.mjs"]],
  ] as const) {
    const bundle = await fixture.repeatedBundle();
    assert.match((await fixture.render(bundle)).html, text);
    assert.deepEqual(bundle.compiled.metadataDirectories[directory], names);
  }
  await fixture.sidecar.call("shutdown");
});

for (const [moment, plugin, winner = "value.mjs"] of [
  [
    "its lookup resolves",
    `async resolveId(source, importer) {
      if (source !== "./shared/value") return;
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      write();
      return resolved;
    }`,
  ],
  [
    "its exact path resolves to another file",
    `async resolveId(source, importer) {
      if (source !== "./shared/value") return;
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      write();
      return resolved;
    }`,
    "value",
  ],
  [
    "Vite keeps its importer",
    `transform(code) { if (code.includes("written by the sibling")) write(); }`,
  ],
  [
    "a folder of that name goes away",
    `load(id) {
      if (!id.endsWith("/shared/value.js")) return;
      fs.rmSync(winner, { recursive: true, force: true });
      write();
    }`,
  ],
] as const)
  test(`the next bundle selects a file that appears while ${moment}`, async (context) => {
    const fixture = await lookupFixture(context, "vite");
    await fixture.write(
      "vite.config.ts",
      `import fs from "node:fs";
      const winner = new URL("./${directory}/${winner}", import.meta.url);
      const write = () => fs.writeFileSync(winner, 'export default "new";');
      export default { plugins: [{ name: "writer", enforce: "pre", ${plugin} }] };`,
    );
    await fixture.write(`${directory}/value.js`, 'export default "old";');
    if (moment.startsWith("a folder"))
      await fixture.write(`${directory}/value.mjs/readme.txt`, "folder");
    await fixture.write(
      "src/kept.ts",
      'export { default as value } from "./shared/value";',
    );
    await fixture.write("src/sibling.ts", 'export const text = "first";');
    await fixture.write(
      page,
      reviewPage(
        "value + text",
        'import { value } from "./kept"; import { text } from "./sibling";',
      ),
    );
    if (moment.startsWith("Vite")) {
      await fixture.compile();
      await fixture.write(
        "src/sibling.ts",
        'export const text = "written by the sibling";',
      );
    }
    const first = await fixture.compile();
    assert.match((await fixture.render(first)).html, /old/u);
    assert.deepEqual(first.compiled.metadataDirectories[directory], [
      "value.js",
    ]);
    const second = await fixture.compile();
    assert.match((await fixture.render(second)).html, /new/u);
    await fixture.sidecar.call("shutdown");
  });

test("a public file that no request read can go away without a fresh worker", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    `import fs from "node:fs";
    const directory = new URL("./${directory}/", import.meta.url);
    let count = 0;
    export default { publicDir: "${directory}", plugins: [{ name: "writer", load(id) {
      if (!id.endsWith("/value.js")) return;
      fs.rmSync(new URL(\`out-\${count}.txt\`, directory), { force: true });
      count += 1;
      fs.writeFileSync(new URL(\`out-\${count}.txt\`, directory), "output");
    } }] };`,
  );
  await fixture.write(`${directory}/value.js`, 'export default "value";');
  await fixture.write(
    page,
    reviewPage("value", 'import value from "./shared/value";'),
  );
  const names = async () =>
    (await fixture.repeatedBundle()).compiled.metadataDirectories[directory];
  assert.deepEqual(await names(), ["value.js"]);
  assert.deepEqual(await names(), ["out-2.txt", "value.js"]);
  await fs.rm(path.join(fixture.root, directory, "out-2.txt"));
  assert.deepEqual(await names(), ["out-3.txt", "value.js"]);
  await fixture.sidecar.call("shutdown");
});

for (const reader of ["both graphs", "the first graph"])
  test(`a directory of ${reader} that the second folder graph changes keeps its first list one time`, async (context) => {
    const main = folderGraphFiles()[`${app}/main.ts`]!;
    const hook = "transform(code, id) {";
    assert.ok(main.includes(hook));
    const fixture = await folderGraphSidecar(context, {
      [`${app}/main.ts`]: `import fs from "node:fs";
      let count = 0;
      ${main.replace(
        hook,
        `${hook}
          if (id.endsWith("/${appStory}")) {
            count += 1;
            fs.writeFileSync(new URL("../../../${directory}/log-" + count + ".txt", import.meta.url), "log");
          }`,
      )}`,
      [`${directory}/value.js`]: 'export default "value";',
      [appStory]:
        reader === "both graphs"
          ? storySource(
              "value",
              `import value from "../../../${directory}/value";`,
            )
          : storySource('"no value"'),
      [loose]: `import React from "react";
      import { defineScreen } from "@mokly/mokly";
      import value from "../${directory}/value";
      export default defineScreen({ title: "Loose", description: "",
        render: () => <output>{value}</output> });`,
    });
    const bundle = repeatedRequest((expected) =>
      fixture.compile({ ...fixture.params, ...expected }),
    );
    const compile = async () => {
      const { compiled } = await bundle();
      assert.equal(compiled.vite?.folderGraphs?.length, 2);
      const file = path.join(await fs.realpath(fixture.root), directory);
      const names = compiled.metadataDirectories[directory];
      assert.deepEqual(compiled.inputDirectories[file], names);
      return names;
    };
    const listed = () => fs.readdir(path.join(fixture.root, directory));
    assert.deepEqual(await compile(), ["value.js"]);
    const story = path.join(fixture.root, appStory);
    await fs.appendFile(story, "// edited\n");
    const names = await compile();
    assert.deepEqual(names, ["log-1.txt", "log-2.txt", "value.js"]);
    assert.deepEqual(names, (await listed()).sort());
    await fixture.worker.sidecar.call("shutdown");
  });
