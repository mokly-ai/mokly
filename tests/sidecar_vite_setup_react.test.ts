import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { restore, setupFixture, use } from "./fixtures/vite_setup_react.js";

const fresh = { code: "fresh-worker-required" };

for (const [name, loads, imports, expression] of [
  [
    "a CommonJS package",
    'import "fixture-common";',
    'import common from "fixture-common";',
    "common.React === React",
  ],
  [
    "an ES module package",
    'import "fixture-module";',
    'import * as module from "fixture-module";',
    "module.React === React",
  ],
  [
    "a package that imports it",
    'import "fixture-common";',
    'import over from "fixture-over";',
    "over.React === React",
  ],
  [
    "a package that the setup loads with the one that imports it",
    'import "fixture-over";',
    'import over from "fixture-over";',
    "over.React === React",
  ],
  [
    "another file of its folder",
    'import "fixture-common";',
    'import sibling from "fixture-common/sibling.js";',
    "sibling.React === React",
  ],
  [
    "a package that catches the error",
    'import "fixture-module";',
    'import caught from "fixture-common/caught.js";',
    "caught.React === React",
  ],
  [
    "a function that requires it in the render",
    'import "fixture-common";',
    'import late from "fixture-common/late.js";',
    "late.load() === React",
  ],
  [
    "a package that names another file in createRequire",
    'import "fixture-esm/anchor.js";',
    'import * as anchor from "fixture-esm/anchor.js";',
    "anchor.React === React",
  ],
  [
    "a package that names another loaded file in createRequire",
    'import "fixture-esm/plain.js"; import "fixture-esm/other.js";',
    'import * as other from "fixture-esm/other.js";',
    "other.React === React",
  ],
  [
    "a package that imports one React and requires another",
    'import "fixture-both";',
    'import * as both from "fixture-both";',
    "both.React === React",
  ],
  [
    "a package that the setup still loads",
    'import { gate } from "fixture-esm/gate.js"; void import("fixture-esm/slow.js"); await gate.started;',
    'import * as wait from "fixture-esm/wait.js";',
    "wait.React === React",
  ],
  [
    "a package that requires the path of React",
    'import "fixture-path";',
    'import found from "fixture-path";',
    "found.React === React",
  ],
  [
    "a package that requires the relative folder of React",
    'import "fixture-path/folder.js";',
    'import found from "fixture-path/folder.js";',
    "found.React === React",
  ],
  [
    "a package that imports the address of React",
    'import "fixture-esm/path.js";',
    'import * as found from "fixture-esm/path.js";',
    "found.React === React",
  ],
  [
    "a package that the setup still loads and that requires the path of React",
    'import { gate } from "fixture-esm/gate.js"; void import("fixture-esm/resumes.js"); await gate.started;',
    'import * as waits from "fixture-esm/waits.js";',
    "waits.React === React",
  ],
  [
    "React DOM",
    'import "fixture-dom";',
    'import dom from "fixture-dom";',
    "dom.createPortal === DOM.createPortal",
  ],
] as const)
  test(`a page gets the selected React after the setup loaded the package: ${name}`, async (context) => {
    const fixture = await setupFixture(context, loads);
    await use(fixture, expression, imports);
    const bundle = await fixture.compile();
    await assert.rejects(fixture.render(bundle), fresh);
    await restore(fixture, bundle);
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);

    // The next edit loads the setup in the process that holds the page.
    await use(fixture, `"edit " + (${expression})`, imports);
    const edited = await fixture.compile();
    assert.match((await fixture.render(edited)).html, /<body>edit true</);
    await fixture.sidecar.call("shutdown");
  });

for (const [name, loaded, only] of [
  ["a package", "fixture-jsx", false],
  [
    "a package that requires its path when only this runtime has an alias",
    "fixture-jsx/path.js",
    true,
  ],
] as const)
  test(`a page gets the selected JSX runtime after the setup loaded ${name}`, async (context) => {
    const fixture = await setupFixture(context, `import "${loaded}";`);
    const runtime = path.join(
      fixture.root,
      "selected/node_modules/react/jsx-runtime.js",
    );
    if (only)
      await fixture.write(
        "vite.config.mjs",
        `import "${loaded}"; export default { resolve: { alias: ${JSON.stringify({ "react/jsx-runtime": runtime })} } };`,
      );
    await use(
      fixture,
      "jsx.jsx === selected.jsx",
      `import jsx from "${loaded}"; import { createRequire } from "node:module";
     const selected = createRequire(import.meta.url)(${JSON.stringify(runtime)});`,
    );
    const bundle = await fixture.compile();
    await assert.rejects(fixture.render(bundle), fresh);
    await restore(fixture, bundle);
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
    await fixture.sidecar.call("shutdown");
  });

test("only a page that loads a React package of the setup needs a fresh worker", async (context) => {
  const fixture = await setupFixture(
    context,
    'import "fixture-common"; import "fixture-module";',
  );
  await use(fixture, "React.version.length > 0", "");
  const plain = await fixture.compile();
  assert.match((await fixture.render(plain)).html, /<body>true<\/body>/);

  await use(
    fixture,
    "over.React === React",
    'import over from "fixture-over";',
  );
  const bundle = await fixture.compile();
  await assert.rejects(fixture.render(bundle), fresh);
  await restore(fixture, bundle);
  assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
  await fixture.sidecar.call("shutdown");
});

for (const [name, loads, file] of [
  [
    "only finds a React package of the setup with require.resolve",
    'import "fixture-module";',
    "fixture-common/found.js",
  ],
  [
    "only finds a React package of the setup with import.meta.resolve",
    'import "fixture-module";',
    "fixture-esm/found.js",
  ],
  [
    "loads the React that failed in the setup",
    'import "fixture-failed/setup.js";',
    "fixture-failed",
  ],
  [
    "loads a package of the setup whose React passes on the selected one",
    'import "fixture-passes";',
    "fixture-passes",
  ],
  [
    "loads another file of a package whose React the setup loaded first",
    `import { createRequire } from "node:module"; const load = createRequire(import.meta.url);
     load("react"); load("fixture-common");`,
    "fixture-common/sibling.js",
  ],
  [
    "loads a file that a package of the setup names in createRequire",
    'import "fixture-esm/plain.js"; import "fixture-esm/other.js";',
    "fixture-esm/holds.js",
  ],
] as const)
  test(`a page needs no fresh worker when it ${name}`, async (context) => {
    const fixture = await setupFixture(context, loads);
    await use(
      fixture,
      "used.React === React",
      `import * as used from "${file}";`,
    );
    const bundle = await fixture.compile();
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
    await fixture.sidecar.call("shutdown");
  });

for (const [name, loaded] of [
  ["asks for the path of React and reads its version", "fixture-path/asks.js"],
  ["imports the manifest of React with a query", "fixture-esm/asks.js"],
  [
    "loads React by a path that only another file of it asked for",
    "fixture-path/fixed.js",
  ],
  [
    "loads React by a path that only another package asked for",
    "fixture-helper",
  ],
] as const)
  test(`a page needs no fresh worker for a package of the setup that ${name}`, async (context) => {
    const fixture = await setupFixture(
      context,
      `import "fixture-path/asks.js"; import "${loaded}";`,
    );
    await use(
      fixture,
      "used.version === React.version",
      `import used from "${loaded}";`,
    );
    const bundle = await fixture.compile();
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
    await fixture.sidecar.call("shutdown");
  });

test("a React package of the setup needs no fresh worker without another React", async (context) => {
  const fixture = await setupFixture(context, "");
  await use(
    fixture,
    "over.React === React",
    'import over from "fixture-over";',
  );
  await fixture.write(
    "vite.config.mjs",
    'import "fixture-common"; export default {};',
  );
  const bundle = await fixture.compile();
  assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
  await fixture.sidecar.call("shutdown");
});
