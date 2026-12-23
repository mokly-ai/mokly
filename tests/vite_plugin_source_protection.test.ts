import assert from "node:assert/strict";
import test from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import {
  component,
  htmlScreen,
  stylesheetBuild,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const plugin = `import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const copy = resolve(import.meta.dirname, "data/copy.svg");
export default { plugins: [{ name: "inline-copy", transform(code, id) {
  if (!/\\.mockup\\.tsx?$/.test(id)) return;
  this.addWatchFile(copy);
  this.addWatchFile(resolve(import.meta.dirname, "data/absent.svg"));
  return code.replace("__COPY__", JSON.stringify(readFileSync(copy, "utf8")));
} }] };`;

test("a file that a Vite plugin reads into a module is a protected source", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "vite.config.ts": plugin,
    "data/copy.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "src/card.mockup.tsx": component("", "<p>{__COPY__}</p>"),
    "src/home.screen.html":
      htmlScreen + '<img src="../../data/copy.svg" alt="Copy">',
  });
  const referenced = await stylesheetBuild(root);
  assert.equal(referenced.code, 1, referenced.stderr);
  assert.match(
    referenced.stderr,
    /protected target \.\.\/\.\.\/data\/copy\.svg/,
  );
  await write(root, "src/home.screen.html", htmlScreen);
  const unreferenced = await stylesheetBuild(root);
  assert.equal(unreferenced.code, 0, unreferenced.stderr);
});

test("a plugin read that stops being a rebuild match keeps its setup", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("vite.config.ts", plugin);
  await fixture.write("data/copy.svg", "copy");
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  const compile = (rebuildFiles: string[]) =>
    fixture.sidecar.call("bundle", {
      ...fixture.params,
      viteInputs: { rebuildFiles },
    });
  await compile(["data/copy.svg"]);
  await assert.doesNotReject(compile([]));
  await fixture.sidecar.call("shutdown");
});
