/** The public root manifests that the split generates from the copied files. */
import assert from "node:assert/strict";
import test from "node:test";

import { filterCargoManifest } from "../scripts/split/cargo-manifest.mjs";
import { filterPackageManifest } from "../scripts/split/npm-manifest.mjs";

test("filters Cargo.toml to the public members, dependencies, and profiles", () => {
  const input = [
    "[workspace]",
    'members = ["xtask", "crates/*", "tools/private-tool", "vendor/*"]',
    'resolver = "3"',
    "",
    "[workspace.dependencies]",
    'public-core = { path = "crates/public-core" }',
    'public-tools = { path = "./crates/public-tools/" }',
    "",
    "# Shared by the public crates.",
    'serde = { version = "1", features = ["derive"] }',
    "# Used only by the private crates.",
    'private-sdk = "2"',
    'private-client = { git = "https://example.invalid/client.git", rev = "abc" }',
    "",
    'private-api = { path = "crates/private-api" }',
    'private-db = { path = "crates/private-db" }',
    "",
    "# The runner crates, at one revision.",
    'runner-core = "1" # the public members use it',
    'runner-cloud = "1"',
    "",
    "# Lints of the crates that opt in.",
    "[workspace.lints.rust]",
    'unsafe_code = "forbid"',
    "",
    "[workspace.lints.clippy]",
    'unwrap_used = "deny"',
    "",
    "# Hashing builds optimised.",
    "[profile.dev.package.sha2]",
    "opt-level = 3",
    "",
    "[profile.dev.package.xxhash-rust]",
    "opt-level = 3",
    "",
    "# Only a private crate uses it.",
    "[profile.dev.package.scrypt]",
    "opt-level = 3",
    "",
    "# Other builds.",
    "[profile.dev.package.argon2]",
    "opt-level = 3",
    "",
    "[profile.dev.package.md5]",
    "opt-level = 3",
    "",
  ].join("\n");

  const filtered = filterCargoManifest(input, {
    publicFiles: [
      "xtask/Cargo.toml",
      "crates/public-core/Cargo.toml",
      "crates/public-core/src/lib.rs",
      "crates/public-tools/Cargo.toml",
      "tools/private-tool/README.md",
    ],
    usedKeys: new Set(["public-core", "serde", "runner-core"]),
    lockedPackages: new Set([
      "public-core",
      "serde",
      "sha2",
      "xxhash-rust",
      "argon2",
    ]),
  });

  assert.equal(
    filtered.text,
    [
      "[workspace]",
      'members = ["xtask", "crates/*"]',
      'resolver = "3"',
      "",
      "[workspace.dependencies]",
      'public-core = { path = "crates/public-core" }',
      'public-tools = { path = "./crates/public-tools/" }',
      "",
      "# Shared by the public crates.",
      'serde = { version = "1", features = ["derive"] }',
      "",
      'runner-core = "1" # the public members use it',
      "",
      "# Lints of the crates that opt in.",
      "[workspace.lints.rust]",
      'unsafe_code = "forbid"',
      "",
      "[workspace.lints.clippy]",
      'unwrap_used = "deny"',
      "",
      "# Hashing builds optimised.",
      "[profile.dev.package.sha2]",
      "opt-level = 3",
      "",
      "[profile.dev.package.xxhash-rust]",
      "opt-level = 3",
      "",
      "[profile.dev.package.argon2]",
      "opt-level = 3",
      "",
    ].join("\n"),
  );
  const comment = (line: string) =>
    `Cargo.toml: dropped the comment "${line}", because an entry or a section below it goes`;
  assert.deepEqual(filtered.warnings, [
    comment("# Used only by the private crates."),
    comment("# The runner crates, at one revision."),
    comment("# Only a private crate uses it."),
    comment("# Other builds."),
  ]);
});

test("refuses a Cargo.toml dependency entry that spans lines", () => {
  const input = [
    "[workspace.dependencies]",
    'big = { version = "1", features = [',
    '  "a",',
    "] }",
    "",
  ].join("\n");

  assert.throws(() => filterCargoManifest(input, { publicFiles: [] }), {
    message:
      "Cargo.toml line 2: the entry big spans lines; write it on one line",
  });
});

test("filters package.json to the public workspaces and scripts", () => {
  const publicFiles = [
    "packages/app/package.json",
    "apps/site/package.json",
    "scripts/build.mjs",
    "tsconfig.json",
  ];
  const manifest = {
    name: "fixture-workspace",
    private: true,
    scripts: {
      build: "node scripts/build.mjs . ..",
      "check:all":
        "npm run typecheck --workspace packages/app --workspace=apps/worker -w apps/site --workspace @fixture/tests",
      "worker:deploy": "npm run deploy --workspace apps/worker",
      mixed:
        "npm run test --workspace apps/worker && npm run lint --workspace packages/app",
      "dev:cloud": "node scripts/cloud/dev.mjs",
      "dev:all": "npm run -s dev:cloud && npm run build",
      everything: "npm run dev:all",
      serve: "node scripts/build.mjs -w 4",
      typecheck: "tsc -p tsconfig.json --outDir out/types",
    },
    workspaces: ["packages/app", "apps/*", "apps/worker", "tools/*"],
  };

  const filtered = filterPackageManifest(manifest, {
    trackedFiles: [
      ...publicFiles,
      "apps/worker/package.json",
      "apps/tests/package.json",
      "scripts/cloud/dev.mjs",
      "scripts/cloud/config.json",
    ],
    publicFiles,
    packageNames: new Map([
      ["packages/app", "@fixture/app"],
      ["apps/site", "@fixture/site"],
    ]),
  });

  assert.equal(
    JSON.stringify(filtered.manifest),
    JSON.stringify({
      name: "fixture-workspace",
      private: true,
      scripts: {
        build: "node scripts/build.mjs . ..",
        "check:all": "npm run typecheck --workspace packages/app -w apps/site",
        serve: "node scripts/build.mjs -w 4",
        typecheck: "tsc -p tsconfig.json --outDir out/types",
      },
      workspaces: ["packages/app", "apps/*"],
    }),
  );
  assert.deepEqual(filtered.warnings, [
    "package.json: dropped the workspace apps/worker, because the copy holds no package.json at it",
    "package.json: dropped the workspace tools/*, because the copy holds no package.json at it",
    "package.json: removed --workspace=apps/worker from the script check:all",
    "package.json: removed --workspace @fixture/tests from the script check:all",
    "package.json: dropped the script worker:deploy, because it loses every workspace argument",
    "package.json: dropped the script mixed, because it loses every workspace argument",
    "package.json: dropped the script dev:cloud, because it names scripts/cloud/dev.mjs, which is at or under the private path scripts/cloud",
    "package.json: dropped the script dev:all, because it runs the dropped script dev:cloud",
    "package.json: dropped the script everything, because it runs the dropped script dev:all",
  ]);
});
