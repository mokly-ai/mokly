import assert from "node:assert/strict";
import test from "node:test";

import { createLoginPath } from "../login-path.js";

test("the first login shell read shares the exact marked PATH with all callers", async () => {
  const calls: [string, string[]][] = [];
  const loginPath = createLoginPath({
    environment: { SHELL: "/unused", PATH: "/fallback" },
    shell: () => "/bin/zsh",
    marker: () => "marker",
    run: async (shell, args) => {
      calls.push([shell, args]);
      return "welcome\n__MOKLY_PATH_START_marker__/login/bin:/with spaces__MOKLY_PATH_END_marker__\ngoodbye";
    },
    warn: assert.fail,
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(await Promise.all([loginPath(), loginPath()]), [
    "/login/bin:/with spaces",
    "/login/bin:/with spaces",
  ]);
  assert.deepEqual(calls, [
    [
      "/bin/zsh",
      [
        "-i",
        "-l",
        "-c",
        "printf '%s%s%s' '__MOKLY_PATH_START_marker__' \"$PATH\" '__MOKLY_PATH_END_marker__'",
      ],
    ],
  ]);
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
});
