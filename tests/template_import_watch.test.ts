import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const page = "card/index.mobile.html";
const text = (value: string) => `export default ${JSON.stringify(value)};`;

/** A page that lists the default export of each named file that its template import finds. */
const card = component(
  `let found = "";
for (const n of ["a", "c/d", "e/f/g"])
  (async () => import(\`../kit/\${n}.js\`))().then((all) => { found += all.default; }, () => {});`,
  "<p>{found}</p>",
);

test("Serve publishes each file of a template import in a folder without a bundled file", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card,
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
