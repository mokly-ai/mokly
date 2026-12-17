import assert from "node:assert/strict";
import test from "node:test";

import { findHostCli } from "../host-cli.js";

const checkout = {
  id: "1234567890abcdef",
  folder: "/work/main",
  branch: "main",
  configPath: "apps/ui/mokly.config.json",
};

test("CLI lookup stops at the checkout root even if a parent has an executable", async () => {
  const paths: string[] = [];
  assert.deepEqual(
    await findHostCli(checkout, {
      executable: async (path) => {
        paths.push(path);
        return path === "/work/node_modules/.bin/mokly";
      },
      read: async () => "{}",
    }),
    { state: "cli-missing" },
  );
  assert.deepEqual(paths, [
    "/work/main/apps/ui/node_modules/.bin/mokly",
    "/work/main/apps/node_modules/.bin/mokly",
    "/work/main/node_modules/.bin/mokly",
  ]);
});

test("CLI lookup uses the nearest executable and reads its sibling manifest", async () => {
  const paths: string[] = [];
  const manifests: string[] = [];
  assert.deepEqual(
    await findHostCli(checkout, {
      executable: async (path) => {
        paths.push(path);
        return (
          path === "/work/main/apps/node_modules/.bin/mokly" ||
          path === "/work/main/node_modules/.bin/mokly"
        );
      },
      read: async (path) => {
        manifests.push(path);
        return "{}";
      },
    }),
    { state: "found", executable: "/work/main/apps/node_modules/.bin/mokly" },
  );
  assert.deepEqual(paths, [
    "/work/main/apps/ui/node_modules/.bin/mokly",
    "/work/main/apps/node_modules/.bin/mokly",
  ]);
  assert.deepEqual(manifests, [
    "/work/main/apps/node_modules/@mokly/mokly/package.json",
  ]);
});

test("the CLI floor compares numeric SemVer parts and prerelease precedence", async () => {
  const executable = "/work/main/apps/ui/node_modules/.bin/mokly";
  for (const [version, expected] of [
    ["0.9.99", { state: "cli-old", version: "0.9.99", floor: "0.31.0" }],
    [
      "0.31.0-rc.1+build",
      { state: "cli-old", version: "0.31.0-rc.1+build", floor: "0.31.0" },
    ],
    ["0.31.0+build", { state: "found", executable }],
    ["0.31.1-rc.1", { state: "found", executable }],
    ["1.0.0", { state: "found", executable }],
    ["unknown", { state: "found", executable }],
  ]) {
    assert.deepEqual(
      await findHostCli(checkout, {
        executable: async () => true,
        read: async () => JSON.stringify({ version }),
      }),
      expected,
      String(version),
    );
  }
});
