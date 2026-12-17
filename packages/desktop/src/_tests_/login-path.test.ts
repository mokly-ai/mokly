import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";

import { createLoginPath, systemLoginPath } from "../login-path.js";

test("the first login shell read shares a mixed marked PATH unchanged", async () => {
  const calls: [string, string[], string][] = [];
  const loginPath = createLoginPath({
    environment: { SHELL: "/unused", PATH: "/fallback" },
    shell: () => "/bin/zsh",
    marker: () => "marker",
    run: async (shell, args, argv0) => {
      calls.push([shell, args, argv0]);
      return "welcome\n__MOKLY_PATH_START_marker__:/login/bin:.:/with spaces:relative__MOKLY_PATH_END_marker__\ngoodbye";
    },
    warn: assert.fail,
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(await Promise.all([loginPath(), loginPath()]), [
    ":/login/bin:.:/with spaces:relative",
    ":/login/bin:.:/with spaces:relative",
  ]);
  assert.deepEqual(calls, [
    [
      "/bin/zsh",
      [
        "-i",
        "-c",
        "/bin/sh -c 'set -f; IFS=; printf %s%s%s __MOKLY_PATH_START_marker__ $PATH __MOKLY_PATH_END_marker__'",
      ],
      "-zsh",
    ],
  ]);
});

test("the system login shell reads PATH from a real profile", async (context) => {
  const home = await mkdtemp(join(tmpdir(), "mokly-login-"));
  context.after(() => rm(home, { recursive: true, force: true }));
  const profileBin = join(home, "profile tools");
  await mkdir(profileBin);
  await writeFile(
    join(home, ".profile"),
    'export PATH="$HOME/profile tools:$PATH"\n',
  );
  const warnings: unknown[] = [];
  const loginPath = systemLoginPath(
    { HOME: home, PATH: "/usr/bin:/bin" },
    (warning) => warnings.push(warning),
    () => "/bin/sh",
  );
  const path = await loginPath();
  assert.ok(
    path?.split(delimiter).includes(profileBin),
    `Expected ${profileBin} in the login PATH, got ${path}`,
  );
  assert.deepEqual(warnings, []);
});

test("missing markers or shell failure warn and keep the app PATH", async () => {
  const seen: string[] = [];
  const warnings: unknown[] = [];
  for (const envShell of ["/reader/shell", undefined]) {
    const loginPath = createLoginPath({
      environment: { SHELL: envShell, PATH: "/fallback/bin" },
      shell: () => null,
      marker: () => "marker",
      run: async (shell) => {
        seen.push(shell);
        if (shell === "/bin/sh") throw new Error("shell failed");
        return "shell banner without markers";
      },
      warn: (warning) => warnings.push(warning),
    });
    assert.equal(await loginPath(), "/fallback/bin");
  }
  assert.deepEqual(seen, ["/reader/shell", "/bin/sh"]);
  assert.deepEqual(warnings, [
    { code: "LOGIN_PATH_UNAVAILABLE" },
    { code: "LOGIN_PATH_UNAVAILABLE" },
  ]);
  for (const path of ["", ".", ":", "$PATH"]) {
    const warnings: unknown[] = [];
    const loginPath = createLoginPath({
      environment: { PATH: "/fallback/bin" },
      shell: () => "/bin/sh",
      marker: () => "marker",
      run: async () =>
        `__MOKLY_PATH_START_marker__${path}__MOKLY_PATH_END_marker__`,
      warn: (warning) => warnings.push(warning),
    });
    assert.equal(await loginPath(), "/fallback/bin", JSON.stringify(path));
    assert.deepEqual(warnings, [{ code: "LOGIN_PATH_UNAVAILABLE" }]);
  }
});
