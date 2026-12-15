/** The scripts of the public package.json: each form that the filter reads. */
import assert from "node:assert/strict";
import test from "node:test";

import { filterPackageManifest } from "../scripts/split/npm-manifest.mjs";

/**
 * A copy for the script forms: `scripts/cloud/` and `apps/worker/` are
 * private, and `packages/app` is the public workspace `@fixture/app`.
 */
const formCopy = {
  trackedFiles: [
    "scripts/build.mjs",
    "scripts/cloud/dev.mjs",
    "packages/app/package.json",
    "apps/site/package.json",
    "apps/worker/package.json",
    "tsconfig.json",
  ],
  publicFiles: [
    "scripts/build.mjs",
    "packages/app/package.json",
    "apps/site/package.json",
    "tsconfig.json",
  ],
  packageNames: new Map([["packages/app", "@fixture/app"]]),
};

const drop = (reason: string) =>
  `package.json: dropped the script form, because ${reason}`;
const unsure = (reason: string) =>
  `package.json: the script form keeps its text, because the copy cannot read one of its npm commands: ${reason}`;
const unread = (name: string) =>
  `package.json: the script form keeps its text, but it names the dropped script ${name} outside the npm commands that the copy reads; check it`;

/**
 * Each script form: its text, whether the copy keeps it, and the warnings
 * about it. The scripts `gone`, `test`, and `start` drop in every case.
 */
const scriptForms: readonly (readonly [string, string, boolean, string[]])[] = [
  [
    "an option value",
    "node --import=./scripts/cloud/dev.mjs scripts/build.mjs",
    false,
    [
      drop(
        "it names scripts/cloud/dev.mjs, which is at or under the private path scripts/cloud",
      ),
    ],
  ],
  [
    "an assignment",
    "CONFIG=scripts/cloud/env.json node scripts/build.mjs",
    false,
    [
      drop(
        "it names scripts/cloud/env.json, which is at or under the private path scripts/cloud",
      ),
    ],
  ],
  [
    "a glob under a private folder",
    "node --test scripts/cloud/*.test.mjs",
    false,
    [
      drop(
        "it names scripts/cloud, which is at or under the private path scripts/cloud",
      ),
    ],
  ],
  [
    "a path in inline code",
    `node -e "import('./apps/worker/dist/index.js')"`,
    false,
    [
      drop(
        "it names apps/worker/dist/index.js, which is at or under the private path apps/worker",
      ),
    ],
  ],
  [
    "a workspace option after --",
    "npm run build -- --workspace apps/extra",
    true,
    [],
  ],
  ["an option of the command that npx runs", "npx some-tool -w 4 .", true, []],
  [
    "a workspace option of npx",
    "npx -w apps/worker some-tool",
    false,
    [drop("it loses every workspace argument")],
  ],
  [
    "an option value before run",
    "npm --prefix . run gone",
    false,
    [drop("it runs the dropped script gone")],
  ],
  [
    "an option value before test",
    "npm --prefix . test",
    false,
    [drop("it runs the dropped script test")],
  ],
  ["public paths only", "tsc -p tsconfig.json --outDir out/types", true, []],
  ["a forwarded word", "npm run build -- test", true, []],
  ["a forwarded option value", "npm run build -- --mode start", true, []],
  [
    "a run in a public workspace",
    "npm run test --workspace @fixture/app",
    true,
    [],
  ],
  ["a run in every workspace", "npm run test --workspaces", true, []],
  [
    "the prefix of another package",
    "npm --prefix packages/app run test",
    true,
    [],
  ],
  ["npm exec", "npm exec -- playwright test", true, []],
  [
    "quoted option text",
    'npm run lint --message "uses -w @fixture/worker"',
    true,
    [],
  ],
  [
    "an unknown npm option",
    "npm --frobnicate run gone",
    true,
    [unsure("it does not know the npm option --frobnicate"), unread("gone")],
  ],
  [
    "a shell variable",
    "npm run $SCRIPT",
    true,
    [unsure("the npm word $SCRIPT holds a shell variable")],
  ],
  ["sh -c", "sh -c 'npm run gone'", true, [unread("gone")]],
  ["env", "env NODE_ENV=production npm run gone", true, [unread("gone")]],
  [
    "npx cross-env",
    "npx cross-env NODE_ENV=production npm run gone",
    true,
    [unread("gone")],
  ],
  ["a subshell", "(npm run gone)", true, [unread("gone")]],
  ["a command after &", "npm run build & npm run gone", true, [unread("gone")]],
];

for (const [form, script, kept, warnings] of scriptForms)
  test(`filters a package.json script with ${form}`, () => {
    const dropped = "node scripts/cloud/dev.mjs";
    const scripts = {
      form: script,
      gone: dropped,
      test: dropped,
      start: dropped,
    };

    const filtered = filterPackageManifest(
      { workspaces: ["packages/app"], scripts },
      formCopy,
    );

    assert.equal(
      JSON.stringify(filtered.manifest),
      JSON.stringify({
        workspaces: ["packages/app"],
        scripts: kept ? { form: script } : {},
      }),
    );
    const own = filtered.warnings.filter((line) =>
      line.includes("script form"),
    );
    assert.deepEqual(own, warnings);
  });
