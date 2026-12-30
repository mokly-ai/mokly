/**
 * The place that a failure of the Vite setup names, under the adapter's
 * diagnostics rule: the file that the error names, else the config import whose
 * hook threw, else the file or the Storybook folder that gave the setup, and never an absolute path or a
 * virtual module. A `bundle` and a `transformViteCss` request both open the
 * setup, so both give the same failure.
 */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { configFile, folder, storySidecar } from "./fixtures/storybook_vite.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { failure } from "./helpers/failed_lookups.js";

const PREFIX = "vite: envPrefix option contains value ''";
/** A file that an error names, but that no config imports. */
const FLAGS = "config/flags.ts";
const INVALID = 'export default { envPrefix: "" };';

/** A config import with a plugin whose `configResolved` hook throws `error`. */
const hook = (error: string) => ({
  "vite.config.ts":
    'import { broken } from "./config/hook.ts"; export default { plugins: [broken()] };',
  "config/hook.ts": `export const broken = () => ({
    name: "broken",
    configResolved() { throw ${error}; },
  });`,
});

const optional = (setup: string) =>
  `import { defineMoklyVite } from "@mokly/mokly/vite";
   export default defineMoklyVite(${setup});`;

/** Each broken setup, with the start of its failure. */
const cases: readonly [string, Record<string, string>, string][] = [
  [
    "the config file of an invalid setting",
    { "vite.config.ts": INVALID },
    `vite.config.ts: ${PREFIX}`,
  ],
  [
    "the config file of a setting that Mokly reads",
    { "vite.config.ts": "export default { root: 17 };" },
    "vite.config.ts: vite: ",
  ],
  [
    "the file in the location of an error",
    {
      ...hook(
        'Object.assign(new Error("bad flags"), { loc: { file: import.meta.dirname + "/flags.ts", line: 1, column: 0 } })',
      ),
      [FLAGS]: "export {};",
    },
    "config/flags.ts: vite: bad flags (Vite ",
  ],
  [
    "the file in the id of an error before the file in its location",
    {
      ...hook(
        'Object.assign(new Error("bad flags"), { id: import.meta.dirname + "/flags.ts", loc: { file: "vite.config.ts", line: 1, column: 0 } })',
      ),
      [FLAGS]: "export {};",
    },
    "config/flags.ts: vite: bad flags (Vite ",
  ],
  [
    "the file in the relative location of an error",
    {
      ...hook(
        'Object.assign(new Error("bad flags"), { loc: { file: "config/flags.ts", line: 1, column: 0 } })',
      ),
      [FLAGS]: "export {};",
    },
    "config/flags.ts: vite: bad flags (Vite ",
  ],
  [
    "the config import of a hook whose error names a URL of another host",
    hook(
      'Object.assign(new Error("bad flags"), { loc: { file: "file://build.invalid/flags.ts", line: 1, column: 0 } })',
    ),
    "config/hook.ts: vite: bad flags (Vite ",
  ],
  [
    "the config import of a hook whose error names a folder",
    hook(
      'Object.assign(new Error("no page"), { id: import.meta.dirname + "/../" })',
    ),
    "config/hook.ts: vite: no page (Vite ",
  ],
  [
    "the config import of a hook that throws",
    hook('new Error("hook failed")'),
    "config/hook.ts: vite: hook failed (Vite ",
  ],
  [
    "the config import of a hook whose error names a virtual module",
    hook(
      'Object.assign(new Error("no \\0virtual:icons"), { id: "\\0virtual:icons" })',
    ),
    "config/hook.ts: vite: no virtual module (Vite ",
  ],
  [
    "the config file of a hook that throws no error object",
    hook('"text"'),
    "vite.config.ts: vite: text (Vite ",
  ],
  [
    "the optional file that changes the setup",
    {
      "vite.config.ts": "export default {};",
      [configFile]: optional(
        'async ({ app }) => ({ ...(await app()), envPrefix: "" })',
      ),
    },
    `${configFile}: ${PREFIX}`,
  ],
  [
    "the optional file that changes the setup in place",
    {
      "vite.config.ts": "export default { plugins: [] };",
      [configFile]: optional(
        'async ({ app }) => { const config = await app(); config.envPrefix = ""; return config; }',
      ),
    },
    `${configFile}: ${PREFIX}`,
  ],
  [
    "the config file whose setup the optional file returns",
    {
      "vite.config.ts": INVALID,
      [configFile]: optional("({ app }) => app()"),
    },
    `vite.config.ts: ${PREFIX}`,
  ],
];

for (const [name, files, expected] of cases)
  test(`a failed Vite setup names ${name}, also for a stylesheet`, async (context) => {
    const fixture = await reviewFixture(context);
    await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
    await fixture.write("src/site.css", ".site { color: red; }");
    for (const [file, text] of Object.entries(files))
      await fixture.write(file, text);
    if (configFile in files)
      fixture.params.viteInputs = { rebuildFiles: [], config: configFile };
    const bundled = await failure(fixture.compile());
    await fixture.replaceWorker();
    const transformed = await failure(
      fixture.sidecar.call("transformViteCss", {
        setup: fixture.params,
        stylesheet: "src/site.css",
        file: path.join(fixture.root, "src/site.css"),
      }),
    );
    assert.equal(bundled.message.slice(0, expected.length), expected);
    assert.equal(transformed.message, bundled.message);
    // Serve watches these files for the correction.
    for (const { lookups } of [bundled, transformed])
      for (const file of Object.keys(files).filter((name) => name !== FLAGS))
        assert.equal(typeof lookups[file], "string", file);
    await fixture.sidecar.call("shutdown");
  });

test("a failed Vite setup that names no file has a fixed place, also for a stylesheet", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("src/site.css", ".site { color: red; }");
  await fixture.write(
    "vite.config.ts",
    `import fs from "node:fs";
     import "./config/value.ts";
     export default { plugins: [{ name: "writer", configResolved() {
       fs.writeFileSync(import.meta.dirname + "/config/value.ts", "export const value = 2;");
     } }] };`,
  );
  const requests = [
    () => fixture.compile(),
    () =>
      fixture.sidecar.call("transformViteCss", {
        setup: fixture.params,
        stylesheet: "src/site.css",
        file: path.join(fixture.root, "src/site.css"),
      }),
  ];
  for (const request of requests) {
    await fixture.write("config/value.ts", "export const value = 1;");
    const { message } = await failure(request());
    assert.match(
      message,
      /^Vite setup: vite: Vite setup changed during compilation at config\/value\.ts \(Vite /,
    );
    await fixture.replaceWorker();
  }
  await fixture.sidecar.call("shutdown");
});

test("a Storybook setup that Vite rejects names the config import of a hook, or else its folder", async (context) => {
  const project = path.posix.dirname(folder);
  const cases = [
    [
      {
        [`${folder}/main.ts`]: `export default {
          framework: "@storybook/react-vite",
          viteFinal: (config) => ({ ...config, envPrefix: "" }),
        };`,
      },
      `${folder}: ${PREFIX}`,
    ],
    [
      Object.fromEntries(
        Object.entries(hook('new Error("hook failed")')).map(([file, text]) => [
          path.posix.join(project, file),
          text,
        ]),
      ),
      `${project}/config/hook.ts: vite: hook failed (Vite `,
    ],
  ] as const;
  for (const [files, expected] of cases) {
    const { compile, worker } = await storySidecar(context, files);
    const { message } = await failure(compile());
    assert.equal(message.slice(0, expected.length), expected);
    await worker.sidecar.call("shutdown");
  }
});
