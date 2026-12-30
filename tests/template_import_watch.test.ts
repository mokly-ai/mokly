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
const card = (folder: string) =>
  component(
    `let found = "";
for (const n of ["a", "c/d", "e/f/g"])
  (async () => import(\`../${folder}/\${n}.js\`))().then((all) => { found += all.default; }, () => {});`,
    "<p>{found}</p>",
  );

test("Serve publishes each file of a template import in a folder without a bundled file", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card("kit"),
    "kit/notes.txt": "",
    "staged/f/g.js": text("moved"),
  });
  await withSetupWatch(context, root, async ({ reach, write, remove }) => {
    await reach(page, /<p><\/p>/u);
    await write("kit/a.js", text("first"));
    await reach(page, /<p>first<\/p>/u);
    await write("kit/c/d.js", text("new"));
    await reach(page, /<p>firstnew<\/p>/u);
    await fs.rename(path.join(root, "staged"), path.join(root, "kit/e"));
    await reach(page, /<p>firstnewmoved<\/p>/u);
    await remove("kit/c/d.js");
    await reach(page, /<p>firstmoved<\/p>/u);
  });
});

test("Serve follows each link to the folder of a template import", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card("links/way"),
    "one/a.js": text("one"),
    "two/a.js": text("two"),
    "staged/a.js": text("late"),
  });
  const place = (file: string) => path.join(root, file);
  const lead = async (file: string, target: string) => {
    await fs.rm(place(file), { force: true });
    await link(place(target), place(file));
  };
  await lead("hops/mid", "one");
  await lead("links/way", "hops/mid");
  await withSetupWatch(context, root, async ({ reach, write }) => {
    await reach(page, /<p>one<\/p>/u);
    await lead("hops/mid", "two");
    await reach(page, /<p>two<\/p>/u);
    await write("two/a.js", text("edited"));
    await reach(page, /<p>edited<\/p>/u);
    await lead("links/way", "one");
    await reach(page, /<p>one<\/p>/u);
    await lead("links/way", "late");
    await fs.rename(place("staged"), place("late"));
    await reach(page, /<p>late<\/p>/u);
  });
});
