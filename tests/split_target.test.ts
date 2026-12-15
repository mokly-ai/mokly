/** The targets that the copy of the public paths refuses, with real Git. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { PUBLIC_PATHS } from "../scripts/split/glob-lists.mjs";

import {
  copyFailure,
  files,
  repository,
  workspace,
  type Workspace,
} from "./helpers/split_repositories.js";

const notRoot = (target: string) =>
  `TARGET ${target} is not the root of a Git work tree. Run git init in a new folder, or clone the public repository, and pass the root of that work tree.`;

async function folder(name: string) {
  await fs.mkdir(name);
  return name;
}

/** Each target that the copy refuses: how to create it, and its problem. */
const refusals: readonly {
  readonly name: string;
  target(space: Workspace, source: string): Promise<string>;
  problem(target: string, source: string): string;
}[] = [
  {
    name: "is a folder outside Git",
    target: (space) => folder(path.join(space.folder, "plain")),
    problem: notRoot,
  },
  {
    name: "is a folder below the root of a work tree",
    target: async (space) =>
      folder(path.join(await repository(space, "other"), "sub")),
    problem: notRoot,
  },
  {
    name: "is the source through a symlink",
    async target(space, source) {
      const link = path.join(space.folder, "link");
      await fs.symlink(source, link);
      return link;
    },
    problem: (target) =>
      `TARGET ${target} is the source repository. Pass the root of another work tree, such as a clone of the public repository.`,
  },
  {
    name: "is a work tree inside the source",
    target: (space) => repository(space, "outer/source/nested"),
    problem: (target, source) =>
      `TARGET ${target} is inside the source repository ${source}. Pass a folder outside the source.`,
  },
  {
    name: "is a work tree that contains the source",
    async target(space, source) {
      await space.git(path.dirname(source), "init", "-q");
      return path.dirname(source);
    },
    problem: (target, source) =>
      `TARGET ${target} contains the source repository ${source}. Pass a folder outside the source.`,
  },
];

for (const refusal of refusals)
  test(`refuses a target that ${refusal.name}`, async (t) => {
    const space = await workspace(t);
    const source = await repository(space, "outer/source", {
      [PUBLIC_PATHS]: "README.md\n",
      "README.md": "readme\n",
    });
    const target = await refusal.target(space, source);

    const failure = await copyFailure(space.copy(source, target));

    assert.deepEqual(failure.problems, [refusal.problem(target, source)]);
    assert.equal(failure.written, false);
    assert.deepEqual(await files(space, source), ["README.md", PUBLIC_PATHS]);
  });

test("refuses a target that is a linked worktree of the source", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\n",
    "README.md": "readme\n",
  });
  const target = path.join(space.folder, "worktree");
  await space.git(source, "worktree", "add", "-q", "--detach", target);

  const failure = await copyFailure(space.copy(source, target));

  assert.deepEqual(failure.problems, [
    `TARGET ${target} shares the Git repository of the source repository ${source}. Run git init in a new folder, or clone the public repository, and pass the root of that work tree.`,
  ]);
  assert.equal(failure.written, false);
  const worktreeFiles = await files(space, target, "--others");
  assert.deepEqual(worktreeFiles, ["README.md", PUBLIC_PATHS]);
});

/**
 * Local data in a target: a path, the content that must stay, and the bit of
 * `git update-index` that hides the edit from `git status`, if any.
 */
const localData: readonly (readonly [string, string, string, string?])[] = [
  ["a changed tracked file", "README.md", "local edit\n"],
  ["an untracked crate", "crates/extra/Cargo.toml", '[package]\nname = "x"\n'],
  ["an ignored file", "build/cache.txt", "cache\n"],
  [
    "an assume-unchanged edit",
    "README.md",
    "hidden edit\n",
    "--assume-unchanged",
  ],
  ["a skip-worktree edit", "README.md", "hidden edit\n", "--skip-worktree"],
];

/** The refusal of local data that `git status` shows, and of hidden entries. */
const refusal = (target: string, file: string, hidden?: string) =>
  hidden === undefined
    ? `TARGET ${target} holds untracked, ignored, or changed files: ${file}. The copy would overwrite or delete them. Copy into a fresh clone of the public repository.`
    : `TARGET ${target} holds index entries that Git hides with assume-unchanged or skip-worktree: ${file}. The copy could delete a hidden edit. Copy into a fresh clone without these settings.`;

for (const [kind, file, content, hidden] of localData)
  test(`refuses a target with ${kind} before any write`, async (t) => {
    const space = await workspace(t);
    const source = await repository(space, "source", {
      [PUBLIC_PATHS]: "README.md\n",
      "README.md": "public\n",
    });
    const target = await repository(space, "target", {
      ".gitignore": "build/\n",
      "README.md": "committed\n",
    });
    if (hidden !== undefined)
      await space.git(target, "update-index", hidden, "README.md");
    await fs.mkdir(path.dirname(path.join(target, file)), { recursive: true });
    await fs.writeFile(path.join(target, file), content);

    const failure = await copyFailure(space.copy(source, target));

    assert.deepEqual(failure.problems, [refusal(target, file, hidden)]);
    assert.equal(failure.written, false);
    assert.equal(await fs.readFile(path.join(target, file), "utf8"), content);
  });

test("refuses a file that appears in the target while Cargo and npm run", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\npackage.json\n",
    "README.md": "public\n",
    "package.json": '{ "name": "fixture", "packageManager": "npm@11.21.0" }\n',
  });
  const target = await repository(space, "target", { "old.txt": "old\n" });
  const index = await files(space, target, "--stage");
  const late = path.join(target, "README.md");
  const runner = async () => {
    await fs.writeFile(late, "late\n");
    return { status: 0, stdout: "11.21.0\n", stderr: "" };
  };

  const failure = await copyFailure(space.copy(source, target, runner));

  assert.deepEqual(failure.problems, [refusal(target, "README.md")]);
  assert.equal(failure.written, false);
  assert.deepEqual(await files(space, target, "--stage"), index);
  assert.equal(await fs.readFile(late, "utf8"), "late\n");
  assert.equal(
    await fs.readFile(path.join(target, "old.txt"), "utf8"),
    "old\n",
  );
});
