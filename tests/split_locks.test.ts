/**
 * The generated root files and the checks of the pruned locks. A stub runner
 * writes the lock that Cargo or npm would write; Git runs for real.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { promisify } from "node:util";

import { PUBLIC_PATHS } from "../scripts/split/glob-lists.mjs";
import {
  CopyFailure,
  copyPublicPaths,
  type ToolRunner,
} from "../scripts/split/public-copy.mjs";

import { isolatedGitEnvironment } from "./helpers/source_tree_types.js";

const execute = promisify(execFile);
const registry = "registry+https://github.com/rust-lang/crates.io-index";

/** A Cargo.lock package: name, version, and its source and checksum, if any. */
type CargoPackage = readonly [string, string, string?, string?];
type NpmEntry = Readonly<Record<string, string | boolean>>;
type NpmEntries = Readonly<Record<string, NpmEntry>>;

const core: CargoPackage = ["core", "0.1.0"];
const serde: CargoPackage = ["serde", "1.0.200", registry, "a".repeat(64)];
const tokio: CargoPackage = ["tokio", "1.40.0", registry, "b".repeat(64)];

const leftPad: NpmEntry = {
  version: "1.3.0",
  resolved: "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz",
  integrity: "sha512-left",
  dev: true,
};
const workerDependency: NpmEntry = {
  version: "2.0.0",
  resolved: "https://registry.npmjs.org/worker-dep/-/worker-dep-2.0.0.tgz",
  integrity: "sha512-worker",
};
const ghostLink: NpmEntry = { resolved: "packages/ghost", link: true };
/** The npm lock entries that the public copy keeps. */
const publicNpm: NpmEntries = {
  "": { name: "fixture" },
  "node_modules/@fixture/app": { resolved: "packages/app", link: true },
  "node_modules/left-pad": leftPad,
  "packages/app": { name: "@fixture/app", version: "0.1.0" },
};
const sourceNpm: NpmEntries = {
  ...publicNpm,
  "apps/worker": { name: "@fixture/worker", version: "0.1.0" },
  "apps/worker/node_modules/worker-dep": workerDependency,
  "node_modules/@fixture/ghost": ghostLink,
  "node_modules/@fixture/worker": { resolved: "apps/worker", link: true },
};

function cargoLock(packages: readonly CargoPackage[]): string {
  const fields = ["name", "version", "source", "checksum"];
  const records = packages.map((values) =>
    [
      "[[package]]",
      ...values.map((value, at) => `${fields[at]} = "${value}"`),
    ].join("\n"),
  );
  return `${["version = 4", ...records].join("\n\n")}\n`;
}

function npmLock(packages: NpmEntries): string {
  const lock = { name: "fixture", lockfileVersion: 3, packages };
  return `${JSON.stringify(lock, null, 2)}\n`;
}

const sourceFiles: Readonly<Record<string, string>> = {
  [PUBLIC_PATHS]:
    "Cargo.toml\nCargo.lock\npackage.json\npackage-lock.json\ncrates/core/**\npackages/app/**\napps/README.md\n",
  "Cargo.toml": `[workspace]
members = ["crates/*"]

[workspace.dependencies]
core = { path = "crates/core" }
cloud = { path = "crates/cloud" }
serde = "1"
tokio = "1"

[profile.dev.package.serde]
opt-level = 3

[profile.dev.package.tokio]
opt-level = 3
`,
  "Cargo.lock": cargoLock([["cloud", "0.1.0"], core, serde, tokio]),
  "crates/core/Cargo.toml": '[package]\nname = "core"\n',
  "crates/cloud/Cargo.toml": '[package]\nname = "cloud"\n',
  "package.json":
    '{ "name": "fixture", "packageManager": "npm@11.21.0", "workspaces": ["packages/app", "apps/worker"] }\n',
  "package-lock.json": npmLock(sourceNpm),
  "packages/app/package.json": '{ "name": "@fixture/app" }\n',
  "apps/README.md": "The apps.\n",
  "apps/worker/package.json": '{ "name": "@fixture/worker" }\n',
};

/** The locks that the stub writes, as Cargo and npm would prune them. */
interface PrunedLocks {
  readonly cargo: readonly CargoPackage[];
  readonly npm: NpmEntries;
}

const pruned: PrunedLocks = {
  cargo: [core, serde],
  npm: { ...publicNpm, "node_modules/left-pad": { ...leftPad, dev: false } },
};

/** A runner that answers as Cargo and npm do, and writes the pruned locks. */
function stubRunner(locks: PrunedLocks, calls: string[]): ToolRunner {
  const metadata = {
    packages: [
      { name: "core", dependencies: [{ name: "serde", rename: null }] },
    ],
  };
  return async (tool, args, cwd) => {
    const command = [tool, ...args].join(" ");
    calls.push(command);
    let stdout = "";
    if (command === "cargo metadata --format-version 1 --no-deps")
      stdout = JSON.stringify(metadata);
    else if (command === "cargo metadata --format-version 1")
      await fs.writeFile(path.join(cwd, "Cargo.lock"), cargoLock(locks.cargo));
    else if (command === "npm --version") stdout = "11.20.0\n";
    else if (command.startsWith("npm install "))
      await fs.writeFile(
        path.join(cwd, "package-lock.json"),
        npmLock(locks.npm),
      );
    else return { status: 1, stdout, stderr: `unexpected ${command}` };
    return { status: 0, stdout, stderr: "" };
  };
}

/** A source with root manifests and locks, and an empty target. */
async function fixture(t: TestContext) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-split-"));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const folder = await fs.realpath(temporary);
  const config = path.join(folder, "global.gitconfig");
  const env = await isolatedGitEnvironment(config);
  await fs.writeFile(
    config,
    "[user]\n\tname = Split Fixture\n\temail = split@example.invalid\n",
  );
  const git = async (cwd: string, ...args: string[]) =>
    (await execute("git", args, { cwd, env })).stdout;
  const source = path.join(folder, "source");
  const target = path.join(folder, "target");
  for (const [file, text] of Object.entries(sourceFiles)) {
    await fs.mkdir(path.dirname(path.join(source, file)), { recursive: true });
    await fs.writeFile(path.join(source, file), text);
  }
  await git(folder, "init", "-q", source);
  await git(source, "add", "-A");
  await git(source, "commit", "-q", "-m", "fixture");
  await git(folder, "init", "-q", target);
  const copy = (locks: PrunedLocks, calls: string[] = []) =>
    copyPublicPaths({
      source,
      target,
      runner: stubRunner(locks, calls),
      environment: env,
    });
  return { staged: (file: string) => git(target, "show", `:${file}`), copy };
}

test("generates the root files of the copy from public data", async (t) => {
  const { staged, copy } = await fixture(t);
  const calls: string[] = [];

  const copied = copy(pruned, calls);

  await assert.doesNotReject(copied);
  const report = await copied;
  assert.deepEqual(calls, [
    "cargo metadata --format-version 1 --no-deps",
    "cargo metadata --format-version 1",
    "npm --version",
    "npm install --package-lock-only --ignore-scripts --no-audit --no-fund",
  ]);
  assert.deepEqual(report.generatedFiles, [
    "Cargo.toml",
    "Cargo.lock",
    "package.json",
    "package-lock.json",
  ]);
  assert.equal(
    await staged("Cargo.toml"),
    `[workspace]
members = ["crates/*"]

[workspace.dependencies]
core = { path = "crates/core" }
serde = "1"

[profile.dev.package.serde]
opt-level = 3
`,
  );
  assert.equal(
    await staged("package.json"),
    `{
  "name": "fixture",
  "packageManager": "npm@11.21.0",
  "workspaces": [
    "packages/app"
  ]
}
`,
  );
  assert.deepEqual(report.warnings, [
    "package.json: dropped the workspace apps/worker, because the copy holds no package.json at it",
    "npm --version prints 11.20.0, but packageManager pins npm 11.21.0; the pinned npm can write another package-lock.json",
  ]);
});

const withSerde = (version: string, checksum: string): PrunedLocks => ({
  ...pruned,
  cargo: [core, ["serde", version, registry, checksum]],
});
const withNpm = (key: string, entry: NpmEntry): PrunedLocks => ({
  ...pruned,
  npm: { ...pruned.npm, [key]: entry },
});
const withLeftPad = (change: NpmEntry) =>
  withNpm("node_modules/left-pad", { ...leftPad, ...change });

/** Each pruned lock that the copy refuses, and its one problem. */
const lockFailures: readonly (readonly [string, PrunedLocks, string])[] = [
  [
    "a changed Cargo version",
    withSerde("1.0.201", "a".repeat(64)),
    "Cargo.lock changes the version of serde to 1.0.201; the source lock holds 1.0.200",
  ],
  [
    "a changed Cargo checksum",
    withSerde("1.0.200", "c".repeat(64)),
    "Cargo.lock changes the checksum of serde 1.0.200",
  ],
  [
    "an added Cargo package",
    { ...pruned, cargo: [...pruned.cargo, ["itoa", "1.0.11", registry]] },
    "Cargo.lock adds the package itoa 1.0.11, which the source lock does not hold",
  ],
  [
    "a changed npm resolved",
    withLeftPad({ resolved: "https://registry.example.invalid/left-pad.tgz" }),
    "package-lock.json changes the resolved of node_modules/left-pad",
  ],
  [
    "a changed npm integrity",
    withLeftPad({ integrity: "sha512-other" }),
    "package-lock.json changes the integrity of node_modules/left-pad",
  ],
  [
    "an added npm package",
    withNpm("node_modules/right-pad", leftPad),
    "package-lock.json adds node_modules/right-pad, which the source lock does not hold",
  ],
  [
    "an npm entry under a private path",
    withNpm("apps/worker/node_modules/worker-dep", workerDependency),
    "package-lock.json holds apps/worker/node_modules/worker-dep, which is at or under the private path apps/worker",
  ],
  [
    "an npm link to a folder that the copy does not hold",
    withNpm("node_modules/@fixture/ghost", ghostLink),
    "package-lock.json names packages/ghost, which the copy does not hold",
  ],
];

for (const [name, locks, problem] of lockFailures)
  test(`fails on ${name} in a pruned lock`, async (t) => {
    const { copy } = await fixture(t);

    const copied = copy(locks);

    await assert.rejects(copied, (error) => {
      assert.ok(error instanceof CopyFailure);
      assert.deepEqual(error.problems, [problem]);
      assert.equal(error.written, false);
      return true;
    });
  });
