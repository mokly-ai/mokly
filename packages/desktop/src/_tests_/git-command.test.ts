import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, join } from "node:path";
import test, { type TestContext } from "node:test";
import { promisify } from "node:util";

import { createGitCommand } from "../git-command.js";
import { systemGitReader } from "../git-reader.js";

async function scratch(context: TestContext) {
  const temporary = await mkdtemp(join(tmpdir(), "mokly-git-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  return realpath(temporary);
}

test("Git reads use the first executable regular file on the absolute login PATH and harden its options", async (context) => {
  const root = await scratch(context);
  const entries = ["directory", "non-executable", "first", "second"].map(
    (name) => join(root, name),
  );
  for (const path of entries) await mkdir(path);
  await mkdir(join(entries[0], "git"));
  await writeFile(join(entries[1], "git"), "", { mode: 0o600 });
  for (const path of entries.slice(2))
    await writeFile(join(path, "git"), "", { mode: 0o700 });

  const run = createGitCommand(
    {
      HOME: "/reader",
      XDG_CONFIG_HOME: "relative/config",
      PATH: "/desktop/bin",
      LC_ALL: "en_US.UTF-8",
      LD_LIBRARY_PATH: ":relative:/desktop/lib;another-relative:/other/lib",
      LD_PRELOAD: "/desktop/preload.so",
      DYLD_INSERT_LIBRARIES: "/desktop/insert.dylib",
      GIT_CONFIG_GLOBAL: "/reader/gitconfig",
      GIT_CONFIG_SYSTEM: "/desktop/gitconfig",
      GIT_CONFIG_NOSYSTEM: "0",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "core.quotePath",
      GIT_CONFIG_VALUE_0: "false",
      GIT_LITERAL_PATHSPECS: "1",
      GIT_CEILING_DIRECTORIES: "/other",
      GIT_DIR: "/other/.git",
      GIT_WORK_TREE: "/other",
      GIT_INDEX_FILE: "/other/index",
      GIT_COMMON_DIR: "/other/common",
      GIT_OBJECT_DIRECTORY: "/other/objects",
      GIT_ALTERNATE_OBJECT_DIRECTORIES: "/other/alternate",
      GIT_NAMESPACE: "other",
      GIT_PREFIX: "other/",
      GIT_SHALLOW_FILE: "/other/shallow",
      GIT_GRAFT_FILE: "/other/grafts",
      GIT_REPLACE_REF_BASE: "refs/other/",
      GIT_NO_REPLACE_OBJECTS: "1",
      GIT_IMPLICIT_WORK_TREE: "0",
      GIT_NO_LAZY_FETCH: "0",
      GIT_ALLOW_PROTOCOL: "file",
    },
    async () => ["", ".", "bin", ...entries].join(delimiter),
    async (executable, args, options) => {
      assert.equal(executable, join(entries[2], "git"));
      assert.deepEqual(args, ["-c", "core.fsmonitor=false", "ls-files", "-z"]);
      assert.deepEqual(options, {
        cwd: root,
        env: {
          HOME: "/reader",
          GIT_CONFIG_GLOBAL: "/reader/gitconfig",
          GIT_CONFIG_SYSTEM: "/desktop/gitconfig",
          GIT_CONFIG_NOSYSTEM: "0",
          LD_LIBRARY_PATH: "/desktop/lib:/other/lib",
          PATH: entries.join(delimiter),
          LC_ALL: "C",
          GIT_NO_LAZY_FETCH: "1",
          GIT_ALLOW_PROTOCOL: ":",
        },
        encoding: "utf8",
        timeout: 10_000,
        maxBuffer: 8 * 1024 * 1024,
        killSignal: "SIGKILL",
      });
      return { stdout: "mokly.config.json\0" };
    },
  );
  assert.equal(await run(root, ["ls-files", "-z"]), "mokly.config.json\0");
});

test("a missing absolute Git reports ENOENT without launching a command", async (context) => {
  const root = await scratch(context);
  const run = createGitCommand(
    {},
    async () => ["", ".", root].join(delimiter),
    async () => assert.fail("Git should not start"),
  );
  await assert.rejects(run(root, ["worktree", "list"]), { code: "ENOENT" });
});

async function gitFixture(context: TestContext) {
  const root = await scratch(context);
  const environment = {
    HOME: root,
    XDG_CONFIG_HOME: root,
    PATH: process.env.PATH,
    GIT_CONFIG_NOSYSTEM: "1",
    LC_ALL: "C",
  };
  const execute = promisify(execFile);
  const setup = (cwd: string, args: string[]) =>
    execute("git", args, { cwd, env: environment });
  async function repository(name: string) {
    const folder = join(root, name);
    await mkdir(folder);
    await setup(folder, ["init", "--quiet"]);
    return folder;
  }
  return { environment, setup, repository };
}

test("real Git lists configs from a repository and its subfolder despite inherited Git settings", async (context) => {
  const { environment, repository, setup } = await gitFixture(context);
  const selected = await repository("selected");
  const other = await repository("other");
  const subfolder = join(selected, "src");
  await mkdir(subfolder);
  await writeFile(join(selected, "mokly.config.json"), "{}");
  await setup(selected, ["add", "mokly.config.json"]);

  const reader = systemGitReader(
    {
      ...environment,
      GIT_DIR: join(other, ".git"),
      GIT_LITERAL_PATHSPECS: "1",
      GIT_CEILING_DIRECTORIES: selected,
    },
    async () => ["", ".", environment.PATH].join(delimiter),
    assert.fail,
  );
  const expected = {
    repositoryFolder: selected,
    name: basename(selected),
    realRoot: selected,
    configurations: ["mokly.config.json"],
  };
  assert.deepEqual(await reader.readFolder(selected), expected);
  assert.deepEqual(await reader.readFolder(subfolder), expected);
});

test("the nonempty Git allowlist denies a fetch even when the desktop allows local transport", async (context) => {
  const { environment, repository, setup } = await gitFixture(context);
  const local = await repository("local");
  const remote = await repository("remote");
  await setup(remote, [
    "-c",
    "user.name=Mokly",
    "-c",
    "user.email=mokly@example.invalid",
    "commit",
    "--quiet",
    "--allow-empty",
    "-m",
    "Test repository",
  ]);
  const run = createGitCommand(
    { ...environment, GIT_ALLOW_PROTOCOL: "file" },
    async () => environment.PATH,
  );
  await assert.rejects(run(local, ["fetch", remote, "HEAD"]), {
    code: 128,
    stderr: /fatal: transport 'file' not allowed/,
  });
});
