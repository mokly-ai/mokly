import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { testViteVersions } from "./fixtures/vite/support.js";
import { logoSvg } from "./fixtures/vite_assets.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build, git } from "./helpers/static_changes.js";

const imports = {
  outside: "../shared/a b.js?url",
  query: "../shared/a b.js?url&v=1",
  text: "../shared/notes.txt",
  stylesheet: "../shared/sheet.css?url",
  worker: "../shared/a b.js?worker&url",
  inside: "./inside.js?url",
  prefixed: "./@fs/inside.js?url",
  icon: "../shared/icon.svg?url&v=1",
};

async function fileUrls(
  fixture: ReviewFixture,
  config: string,
): Promise<Record<keyof typeof imports, string>> {
  await fixture.write("vite.config.ts", `export default { ${config} };`);
  await fixture.write("shared/a b.js", "export default 1;");
  await fixture.write("shared/icon.svg", logoSvg);
  await fixture.write("shared/notes.txt", "notes");
  await fixture.write("shared/sheet.css", "p { color: teal }");
  await fixture.write("src/inside.js", "export default 1;");
  await fixture.write("src/@fs/inside.js", "export default 1;");
  const names = Object.keys(imports);
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `JSON.stringify({ ${names.join(", ")} })`,
      Object.entries(imports)
        .map(([name, file]) => `import ${name} from ${JSON.stringify(file)};`)
        .join("\n"),
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  return JSON.parse(/<body>(.*)<\/body>/u.exec(html)![1]!);
}

testViteVersions(
  "Vite gives a file URL without the path of the checkout",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const config = 'root: "src", build: { assetsInlineLimit: 0 }';
    assert.deepEqual(await fileUrls(fixture, config), {
      outside: "/@fs/shared/a%20b.js",
      query: "/@fs/shared/a%20b.js?v=1",
      text: "/@fs/shared/notes.txt",
      stylesheet: "/@fs/shared/sheet.css",
      worker: "/@fs/shared/a b.js?worker_file&type=module",
      inside: "/inside.js",
      prefixed: "/@fs/inside.js",
      icon: "/@fs/shared/icon.svg?v=1",
    });
  },
);

test("Vite keeps the configured base path in a file URL", async (context) => {
  const fixture = await reviewFixture(context);
  const urls = await fileUrls(
    fixture,
    `root: "src", base: "/docs/", plugins: [{ name: "fixture-base",
      configResolved(config) { config.base = "/late/"; } }]`,
  );
  assert.equal(urls.outside, "/docs/@fs/shared/a%20b.js");
  assert.equal(urls.worker, "/docs/@fs/shared/a b.js?worker_file&type=module");
  assert.equal(urls.inside, "/docs/inside.js");
});

test("Vite keeps its own file URL for a setup with a server origin", async (context) => {
  const fixture = await reviewFixture(context);
  const origin = "http://localhost:5173";
  const urls = await fileUrls(
    fixture,
    `root: "src", server: { origin: ${JSON.stringify(origin)} }`,
  );
  const root = (await fs.realpath(fixture.root)).replaceAll(path.sep, "/");
  const file = encodeURI(path.posix.join("/@fs/", root, "shared/a b.js"));
  assert.equal(urls.outside, origin + file);
  assert.equal(urls.inside, `${origin}/inside.js`);
});

test("The base side gives the file URLs of a Vite root in the checkout of its installation", async (context) => {
  const fixture = await reviewFixture(context, "base");
  const root = path.join(await fs.realpath(fixture.parent), "app/src");
  const urls = await fileUrls(fixture, `root: ${JSON.stringify(root)}`);
  assert.equal(urls.inside, "/inside.js");
  assert.equal(urls.outside, "/@fs/shared/a%20b.js");
});

testViteVersions(
  "The callbacks of a Vite setup see its own server settings",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const urls = await fileUrls(
      fixture,
      `root: "src",
      build: { assetsInlineLimit: () => globalThis.fixtureServer.origin === undefined },
      plugins: [Object.freeze({ name: "vite:asset", load() {} }),
      { name: "fixture-server", configResolved(config) {
        config.server = { ...config.server };
        globalThis.fixtureServer = config.server;
      } }]`,
    );
    assert.match(urls.icon, /^data:image\/svg\+xml/u);
    assert.equal(urls.outside, "/@fs/shared/a%20b.js");
  },
);

test("Changes lists no page for a file URL when only the folder of its base differs", async (context) => {
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      roots: [{ dir: "app/src" }],
      review: { base: "fixture-base" },
    }),
    "vite.config.js": 'export default { root: "app" };',
    "shared/worklet.js": "export default 1;",
    "app/src/home.mockup.tsx": `
      import { defineScreen } from "@mokly/mokly";
      import outside from "../../shared/worklet.js?url";
      import installed from "autoprefixer/package.json?url";
      export const home = defineScreen({ path: "home", title: "Home",
        description: "", render: () => <p>{outside} {installed}</p> });`,
  });
  await git(root, "init", "-q");
  await git(root, "config", "user.name", "Mokly Test");
  await git(root, "config", "user.email", "test@example.com");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "base");
  await git(root, "branch", "fixture-base");
  await fs.writeFile(path.join(root, "shared/worklet.js"), "export default 2;");
  await git(root, "commit", "-qam", "head");
  const { index, stderr } = await build(root);
  assert.deepEqual(
    index.screens.map(({ path, changes }) => ({ path, ...changes })),
    [{ path: "home", status: "ready", included: false, kind: "unmodified" }],
    stderr,
  );
});
