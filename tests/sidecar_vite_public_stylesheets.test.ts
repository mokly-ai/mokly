import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const first = "src/styles/first.css";
const later = "src/styles/later.css";
const publicFile = "subroot/public/assets/colors";

testViteVersions(
  "each CSS transformer selects a public file that is newer than its setup",
  async (context, vite) => {
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      await fixture.write(
        "vite.config.ts",
        `export default { root: "subroot", css: { transformer: "${transformer}" } };`,
      );
      await fixture.write(
        "subroot/assets/colors.css",
        ".source { color: teal }",
      );
      for (const file of [first, later])
        await fixture.write(file, '@import "/assets/colors";');
      const source = await fixture.transform(first);
      assert.match(source.text, /color: teal/u, transformer);
      assert.equal(source.metadataInputs[publicFile], null, transformer);

      await fixture.write(publicFile, ".public { color: maroon }");
      for (const file of [first, later])
        await assert.rejects(
          fixture.transform(file),
          { code: "fresh-worker-required" },
          `${transformer} ${file}`,
        );
      await fixture.replaceWorker();
      for (const file of [first, later]) {
        const result = await fixture.transform(file);
        assert.match(result.text, /color: maroon/u, `${transformer} ${file}`);
      }
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a new import of a bundle selects a public file that is newer than its setup",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const page = "src/review.mockup.ts";
    await fixture.write("assets/colors.css", ".source { color: teal }");
    await fixture.write("src/value.css", '@import "/assets/colors";');
    await fixture.write(page, reviewPage('"page"'));
    await fixture.compile();
    await fixture.write("public/assets/colors", ".public { color: maroon }");
    await fixture.write(
      page,
      reviewPage("css", 'import css from "./value.css?inline";'),
    );
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    const { html } = await fixture.render(await fixture.compile());
    assert.match(html, /color: maroon/u);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a kept setup finds a new public file that has no source file",
  async (context, vite) => {
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      const requests = [
        () => fixture.transform(first),
        () => fixture.compile(),
      ];
      await fixture.write(
        "vite.config.ts",
        `export default { css: { transformer: "${transformer}" } };`,
      );
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage("css", 'import css from "./styles/first.css?inline";'),
      );
      for (const request of requests) {
        await fixture.write(first, ".before { color: teal }");
        await request();
        await fixture.write("public/only.css", ".public { color: maroon }");
        await fixture.write(first, '@import "/only.css";');
        await assert.rejects(
          request(),
          { code: "fresh-worker-required" },
          `${transformer} ${request}`,
        );
        await fixture.replaceWorker();
        await fs.rm(path.join(fixture.root, "public/only.css"));
      }
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "each CSS transformer reports the public files that a stylesheet imports",
  async (context, vite) => {
    const colors = "public/assets/colors.css";
    const nested = "public/assets/nested.css";
    const relative = "public/assets/relative.css";
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      const requests = {
        stylesheet: async () => {
          const { text, dependencies } = await fixture.transform(first);
          return { text, inputs: dependencies };
        },
        module: async () => {
          const bundle = await fixture.compile();
          return {
            text: (await fixture.render(bundle)).html,
            inputs: {
              ...bundle.compiled.metadataInputs,
              ...Object.fromEntries(
                bundle.modules.map(({ path, digest }) => [path, digest]),
              ),
            },
          };
        },
      };
      await fixture.write(
        "vite.config.ts",
        `export default { css: { transformer: "${transformer}" } };`,
      );
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage("css", 'import css from "./styles/first.css?inline";'),
      );
      await fixture.write(
        first,
        `@import "./later.css"; .text { content: '@import "/assets/text.css"' }`,
      );
      await fixture.write(later, "@import url('/assets/colors.css');");
      await fixture.write("public/assets/text.css", ".unread {}");
      await fixture.write("assets/nested.css", ".source { color: olive }");
      for (const [name, request] of Object.entries(requests)) {
        const label = `${transformer} ${name}`;
        await fixture.write(
          colors,
          `@import '/assets/nested.css'; @import "./relative.css";`,
        );
        await fixture.write(relative, ".relative { color: navy }");
        await fixture.write(nested, ".nested { color: maroon }");
        await fixture.replaceWorker();
        const before = await request();
        assert.match(before.text, /color: maroon/u, label);
        for (const file of [colors, nested, relative])
          assert.equal(
            typeof before.inputs[file],
            "string",
            `${label} ${file}`,
          );
        assert.ok(!Object.hasOwn(before.inputs, "public/assets/text.css"));
        await fixture.write(nested, ".nested { color: purple }");
        assert.match((await request()).text, /color: purple/u, label);
        await fs.rm(path.join(fixture.root, nested));
        await assert.rejects(
          request(),
          { code: "fresh-worker-required" },
          label,
        );
        await fixture.replaceWorker();
        assert.match((await request()).text, /color: olive/u, label);
      }
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a public path that Vite does not select keeps the setup",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.write("assets/colors.css", ".source { color: teal }");
    await fixture.write(
      "public/assets/colors.css",
      ".public { color: maroon }",
    );
    await fixture.write("public/assets/folder/keep.txt", "");
    await fixture.write("assets/folder.css", ".folder { color: navy }");
    await fixture.write("assets/CASE.css", ".case { color: olive }");
    await fixture.write("public/assets/case.css", ".public { color: maroon }");
    await fixture.write(
      first,
      '@import "/assets//colors.css"; @import "/assets/folder"; @import "/assets/CASE.css";',
    );
    for (const request of ["first", "kept"]) {
      const { text, metadataInputs } = await fixture.transform(first);
      assert.equal(metadataInputs["public/assets/folder"], null, request);
      assert.match(text, /color: olive/u, request);
      assert.match(text, /color: teal/u, request);
      assert.match(text, /color: navy/u, request);
    }
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a public file that appears during a transform fails no request",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const file = path.join(fixture.root, "public/colors.css");
    await fixture.write(
      "vite.config.ts",
      `import fs from "node:fs";
      export default { css: { postcss: { plugins: [{ postcssPlugin: "writer", Once() {
        fs.mkdirSync(${JSON.stringify(path.dirname(file))}, { recursive: true });
        fs.writeFileSync(${JSON.stringify(file)}, ".public { color: maroon }");
      } }] } } };`,
    );
    await fixture.write("colors.css", ".source { color: teal }");
    await fixture.write(first, '@import "/colors.css";');
    const result = await fixture.transform(first);
    assert.match(result.text, /color: teal/u);
    assert.equal(result.metadataInputs["public/colors.css"], null);
    await fixture.sidecar.call("shutdown");
  },
);

test(
  "an unreadable object at an absent public path fails no later bundle",
  { skip: process.platform === "win32" },
  async (context) => {
    const fixture = await lookupFixture(context, "vite");
    const page = "src/review.mockup.ts";
    await fixture.write("colors.css", ".source { color: teal }");
    await fixture.write("src/value.css", '@import "/colors.css";');
    await fixture.write(
      page,
      reviewPage("css", 'import css from "./value.css?inline";'),
    );
    await fixture.compile();
    await fs.mkdir(path.join(fixture.root, "public"));
    execFileSync("mkfifo", [path.join(fixture.root, "public/colors.css")]);
    await fixture.write(page, reviewPage('"no stylesheet"'));
    const { html } = await fixture.render(await fixture.compile());
    assert.match(html, /no stylesheet/u);
    await fixture.sidecar.call("shutdown");
  },
);
