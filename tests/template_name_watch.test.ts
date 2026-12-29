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
