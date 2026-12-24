import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  component,
  generated,
  stylesheetBuild,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const plain = ".plain { color: teal }";
const card = ".card { color: teal }";
const hash = createHash("sha256")
  .update("src/card.module.css")
  .digest("hex")
  .slice(0, 12);

test("Vite gives the text of a stylesheet that a query imports as a value, and links no stylesheet", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "src/card.mockup.tsx": component(
      `import plainRaw from "./plain.css?raw";
      import plainInline from "./plain.css?inline";
      import cardRaw from "./card.module.css?raw";
      import cardInline from "./card.module.css?inline";`,
      "<pre>{[plainRaw, plainInline, cardRaw, cardInline].join('|')}</pre>",
    ),
    "src/plain.css": plain,
    "src/card.module.css": card,
  });
  const built = await stylesheetBuild(root);
  assert.equal(built.code, 0, built.stderr);
  const html = await generated(root, "card/index.mobile.html");
  assert.equal(
    /<pre>([\s\S]*)<\/pre>/u.exec(html)?.[1],
    [plain, plain, card, card.replace("card", `mokly_${hash}_card`)].join("|"),
  );
  assert.doesNotMatch(html, /rel="stylesheet"/u);
});

test("Vite rejects an import outside the source root in the text of an inline stylesheet", async (context) => {
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-outside-"));
  context.after(() => fs.rm(outside, { recursive: true, force: true }));
  await fs.writeFile(path.join(outside, "secret.css"), plain);
  const file = path.join(outside, "secret.css").replaceAll("\\", "/");
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "src/card.mockup.tsx": component(
      'import text from "./card.css?inline";',
      "<pre>{text}</pre>",
    ),
    "src/card.css": `@import ${JSON.stringify(file)};`,
  });
  const built = await stylesheetBuild(root);
  assert.notEqual(built.code, 0);
  assert.match(built.stderr, /outside/u);
});
