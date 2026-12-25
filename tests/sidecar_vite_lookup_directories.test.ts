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
import { lookupFixture } from "./fixtures/vite_lookups.js";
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
    const requests = {
      bundle: async () =>
        (await fixture.compile()).compiled.metadataDirectories[directory],
      stylesheet: async () =>
        (await fixture.transform(site)).metadataDirectories?.[directory],
    };
    for (const [name, request] of Object.entries(requests)) {
      assert.notDeepEqual(await request(), await listed(), name);
      assert.deepEqual(await request(), await listed(), name);
      assert.deepEqual(await request(), await listed(), name);
    }
    await fixture.sidecar.call("shutdown");
  },
);

test("a directory that changes between two folder graphs keeps its first list one time", async (context) => {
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
    [appStory]: storySource(
      "value",
      `import value from "../../../${directory}/value";`,
    ),
    [loose]: `import React from "react";
      import { defineScreen } from "@mokly/mokly";
      import value from "../${directory}/value";
      export default defineScreen({ title: "Loose", description: "",
        render: () => <output>{value}</output> });`,
  });
  const compile = async () => {
    const { compiled } = await fixture.compile();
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
