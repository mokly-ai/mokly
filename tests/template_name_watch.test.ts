import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";

const page = "card/index.mobile.html";
const text = (value: string) => `export default ${JSON.stringify(value)};`;

/** A page that lists the default export of each named file that its template import finds. */
const card = component(
  `let found = "";
for (const n of ["a", "c/d"])
  (async () => import(\`../kit/\${n}.js\`))().then((all) => { found += all.default; }, () => {});`,
  "<p>{found}</p>",
);

test("Serve publishes the new name of a file that a template import already finds", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card,
    "kit/first.js": text("first"),
    "kit/c/notes.txt": "",
  });
  await withSetupWatch(context, root, async ({ reach, remove }) => {
    const first = path.join(root, "kit/first.js");
    await reach(page, /<p><\/p>/u);
    await link(first, path.join(root, "kit/a.js"), "file");
    await reach(page, /<p>first<\/p>/u);
    await link(first, path.join(root, "kit/c/d.js"), "file");
    await reach(page, /<p>firstfirst<\/p>/u);
    await remove("kit/a.js");
    await reach(page, /<p>first<\/p>/u);
  });
});

test("Serve follows each link among the files of a template import", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": `import "../files/one.js"; import "../files/two.js"; ${card}`,
    "files/one.js": text("one"),
    "files/two.js": text("two"),
    "files/new.js": text("new"),
  });
  const place = (file: string) => path.join(root, file);
  const lead = async (file: string, target: string) => {
    await fs.rm(place(file), { force: true });
    await link(place(target), place(file), "file");
  };
  await lead("kit/a.js", "files/one.js");
  await lead("hops/mid.js", "files/two.js");
  await lead("kit/c/d.js", "hops/mid.js");
  await withSetupWatch(context, root, async ({ reach }) => {
    await reach(page, /<p>onetwo<\/p>/u);
    await lead("kit/a.js", "files/two.js");
    await reach(page, /<p>twotwo<\/p>/u);
    await lead("hops/mid.js", "files/one.js");
    await reach(page, /<p>twoone<\/p>/u);
    await lead("kit/a.js", "files/new.js");
    await reach(page, /<p>newone<\/p>/u);
  });
});
