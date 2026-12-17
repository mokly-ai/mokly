import assert from "node:assert/strict";
import test from "node:test";

import { createGitReader } from "../git-reader.js";

const worktrees =
  [
    "worktree /git/main",
    "HEAD 123abc",
    "branch refs/heads/main",
    "",
    "worktree /git/other\ncheckout",
    "HEAD 123abc",
    "detached",
    "",
    "worktree /git/bare",
    "bare",
    "",
    "worktree /git/missing",
    "HEAD 123abc",
    "branch refs/heads/branch/missing",
    "",
  ].join("\0") + "\0";

test("Git reports main first, keeps detached checkouts and skips bare and missing folders", async () => {
  const directories: string[] = [];
  const reader = createGitReader({
    run: async (folder, args) => {
      assert.equal(folder, "/git/main");
      assert.deepEqual(args, ["worktree", "list", "--porcelain", "-z"]);
      return worktrees;
    },
    directory: async (folder) => {
      directories.push(folder);
      switch (folder) {
        case "/git/main":
          return "/real/main";
        case "/git/other\ncheckout":
          return "/real/other\ncheckout";
        default:
          return null;
      }
    },
    warn: assert.fail,
  });
  assert.deepEqual(
    await reader.checkouts({
      folder: "/git/main",
      configPath: "apps/a/mokly.config.json",
    }),
    [
      { id: "888cb91e513e124e", folder: "/git/main", branch: "main" },
      { id: "25c4cf01bf915262", folder: "/git/other\ncheckout", branch: null },
    ],
  );
  assert.deepEqual(directories, [
    "/git/main",
    "/git/other\ncheckout",
    "/git/missing",
  ]);
});

test("a picked subfolder uses the main repository name and lists configs at its own worktree root", async () => {
  const calls: [string, string[]][] = [];
  const reader = createGitReader({
    run: async (folder, args) => {
      calls.push([folder, args]);
      if (args[0] === "worktree") return worktrees;
      if (args[0] === "rev-parse") return "/git/other\ncheckout\n";
      return "x/y/mokly.config.json\0z/mokly.config.json\0a/mokly.config.json\0mokly.config.json\0a/mokly.config.json\0";
    },
    directory: async () => "/real/other\ncheckout",
    warn: assert.fail,
  });
  assert.deepEqual(await reader.readFolder("/git/other\ncheckout/src"), {
    repositoryFolder: "/git/main",
    name: "main",
    realRoot: "/real/other\ncheckout",
    configurations: [
      "mokly.config.json",
      "a/mokly.config.json",
      "z/mokly.config.json",
      "x/y/mokly.config.json",
    ],
  });
  assert.deepEqual(calls, [
    ["/git/other\ncheckout/src", ["worktree", "list", "--porcelain", "-z"]],
    ["/git/other\ncheckout/src", ["rev-parse", "--show-toplevel"]],
    [
      "/git/other\ncheckout",
      ["ls-files", "-z", "--", ":(glob)**/mokly.config.json"],
    ],
  ]);
});

test("Git status 129 uses LF worktree records and recovers the exact main folder", async () => {
  const mainFolder = "/git/main\ncheckout";
  const picked = "/git/linked/src";
  const calls: [string, string[]][] = [];
  const reader = createGitReader({
    run: async (folder, args) => {
      calls.push([folder, args]);
      if (args[1] === "--git-common-dir")
        return (
          (folder === picked ? "../../gitdir-link" : "../gitdir-link") + "\n\n"
        );
      if (args[1] === "--show-toplevel") return "/git/linked\n";
      if (args[0] === "ls-files") return "apps/a/mokly.config.json\0";
      if (args.includes("-z"))
        throw Object.assign(new Error("unknown switch `z'"), { code: 129 });
      return (
        `worktree ${mainFolder}\nHEAD 123abc\nbranch refs/heads/main\n\n` +
        "worktree /git/linked\nHEAD 123abc\ndetached\n\n" +
        "worktree /git/other\ncheckout\nHEAD 123abc\ndetached\n\n"
      );
    },
    directory: async (folder) => {
      if (folder === "/git/gitdir-link\n") return `${mainFolder}/.git`;
      if (folder === mainFolder) return "/real/main";
      if (folder === "/git/linked") return "/real/linked";
      return null;
    },
    warn: assert.fail,
  });
  assert.deepEqual(await reader.readFolder(picked), {
    repositoryFolder: mainFolder,
    name: "main\ncheckout",
    realRoot: "/real/linked",
    configurations: ["apps/a/mokly.config.json"],
  });
  assert.deepEqual(
    await reader.checkouts({
      folder: mainFolder,
      configPath: "apps/a/mokly.config.json",
    }),
    [
      { id: "888cb91e513e124e", folder: mainFolder, branch: "main" },
      { id: "2f3014d7ef9a98e4", folder: "/git/linked", branch: null },
    ],
  );
  assert.deepEqual(calls, [
    [picked, ["worktree", "list", "--porcelain", "-z"]],
    [picked, ["worktree", "list", "--porcelain"]],
    [picked, ["rev-parse", "--git-common-dir"]],
    [picked, ["rev-parse", "--show-toplevel"]],
    ["/git/linked", ["ls-files", "-z", "--", ":(glob)**/mokly.config.json"]],
    [mainFolder, ["worktree", "list", "--porcelain", "-z"]],
    [mainFolder, ["worktree", "list", "--porcelain"]],
    [mainFolder, ["rev-parse", "--git-common-dir"]],
  ]);
});

test("Git's outside-repository result is distinct from its read failures", async () => {
  const readError = Object.assign(new Error("blocked"), {
    code: 128,
    stderr: "fatal: dubious ownership",
  });
  const reader = createGitReader({
    run: async (folder) => {
      if (folder === "/outside")
        throw Object.assign(new Error("outside"), {
          code: 128,
          stderr:
            "fatal: not a git repository (or any of the parent directories): .git\n",
        });
      throw readError;
    },
    directory: async () => null,
    warn: assert.fail,
  });
  assert.equal(await reader.readFolder("/outside"), null);
  await assert.rejects(reader.readFolder("/blocked"), readError);
});
