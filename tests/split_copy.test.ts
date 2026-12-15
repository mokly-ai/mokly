/** The copy of the public paths into a target work tree, with real Git. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  EXPECTED_EMPTY_GLOBS,
  PUBLIC_PATHS,
} from "../scripts/split/glob-lists.mjs";

import {
  copyFailure,
  files,
  repository,
  workspace,
} from "./helpers/split_repositories.js";

test("copies exactly the files that a glob matches, also inside a public folder", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]:
      "# Fixture globs\n\npub/**\n  README.md  \nsrc/*.txt\npub/a.md\n",
    "README.md": "readme\n",
    "pub/a.md": "a\n",
    "pub/deep/b.md": "b\n",
    "pub.md": "private\n",
    "src/one.txt": "one\n",
    "src/nested/two.txt": "two\n",
    "secret/key.txt": "key\n",
  });
  const target = await repository(space, "target");

  const report = await space.copy(source, target);

  const copied = ["README.md", "pub/a.md", "pub/deep/b.md", "src/one.txt"];
  assert.deepEqual(await files(space, target), copied);
  assert.deepEqual(await files(space, target, "--others"), copied);
  assert.deepEqual(report, {
    commit: (await space.git(source, "rev-parse", "HEAD")).trim(),
    trackedFiles: 8,
    globs: [
      { glob: "pub/**", files: 2 },
      { glob: "README.md", files: 1 },
      { glob: "src/*.txt", files: 1 },
      { glob: "pub/a.md", files: 1 },
    ],
    publicFiles: 4,
    privateFiles: 4,
    removedFiles: 0,
    generatedFiles: [],
    warnings: [],
  });
});

test("fails on the globs that match no file, and names each of them", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\nmissing-one/**\nmissing-two.md\n",
    "README.md": "readme\n",
  });
  const target = await repository(space, "target");

  const failure = await copyFailure(space.copy(source, target));

  assert.deepEqual(failure.problems, [
    `these globs of ${PUBLIC_PATHS} match no tracked file: missing-one/**, missing-two.md. Fix each glob, or list it in ${EXPECTED_EMPTY_GLOBS} with a comment that names the change that creates its path.`,
  ]);
  assert.equal(failure.written, false);
});

test("only warns for a glob that the expected-empty list names", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\nlater/**\n",
    [EXPECTED_EMPTY_GLOBS]:
      "# A later change creates later/.\nlater/**\nREADME.md\nnot-listed/**\n",
    "README.md": "readme\n",
  });
  const target = await repository(space, "target");

  const copy = space.copy(source, target);

  await assert.doesNotReject(copy);
  assert.deepEqual((await copy).warnings, [
    `later/** matches no tracked file; ${EXPECTED_EMPTY_GLOBS} lists it`,
    `${EXPECTED_EMPTY_GLOBS} lists README.md, which matches tracked files now; remove it from the list`,
    `${EXPECTED_EMPTY_GLOBS} lists not-listed/**, which is not a line of ${PUBLIC_PATHS}`,
  ]);
});

test("removes the tracked files of the target first", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: ".gitignore\nREADME.md\n",
    ".gitignore": "build/\n",
    "README.md": "new readme\n",
  });
  const target = await repository(space, "target", {
    ".gitignore": "build/\n",
    "README.md": "old readme\n",
    "old/stale.md": "stale\n",
  });

  const copy = space.copy(source, target);

  await assert.doesNotReject(copy);
  const report = await copy;

  const copied = [".gitignore", "README.md"];
  assert.deepEqual(await files(space, target), copied);
  assert.deepEqual(await files(space, target, "--others"), copied);
  const readme = await fs.readFile(path.join(target, "README.md"), "utf8");
  assert.equal(readme, "new readme\n");
  assert.equal(report.removedFiles, 3);
});

/**
 * Git settings for the mode test: the settings that the target and the source
 * set to false, and whether the copy then writes a symlink on disk.
 */
const modeSettings: readonly (readonly [
  string,
  readonly string[],
  readonly string[],
  boolean,
])[] = [
  ["the default settings", [], [], true],
  [
    "core.filemode=false and core.symlinks=false",
    ["core.filemode", "core.symlinks"],
    ["core.symlinks"],
    false,
  ],
];

for (const [settings, targetOff, sourceOff, link] of modeSettings)
  test(`keeps symlinks, the executable bit, and ignored tracked files with ${settings}`, async (t) => {
    const space = await workspace(t);
    const source = await repository(space, "source", {
      [PUBLIC_PATHS]:
        ".gitignore\nREADME.md\nCLAUDE.md\nbin/run.sh\nfixtures/**\n",
      ".gitignore": ".env.*\n",
      "README.md": "readme\n",
      "CLAUDE.md": { symlinkTo: "README.md" },
      "bin/run.sh": { executable: "#!/bin/sh\necho run\n" },
      "fixtures/.env.development": "MODE=development\n",
    });
    const target = await repository(space, "target");
    for (const key of targetOff)
      await space.git(target, "config", key, "false");
    for (const key of sourceOff)
      await space.git(source, "config", key, "false");

    const copy = space.copy(source, target);

    await assert.doesNotReject(copy);
    const staged = (await space.git(target, "ls-files", "-s", "-z"))
      .split("\0")
      .slice(0, -1)
      .map((record) => record.replace(/ \S+ \d\t/, " "));
    assert.deepEqual(staged, [
      "100644 .gitignore",
      "120000 CLAUDE.md",
      "100644 README.md",
      "100755 bin/run.sh",
      "100644 fixtures/.env.development",
    ]);
    const claude = path.join(target, "CLAUDE.md");
    assert.equal((await fs.lstat(claude)).isSymbolicLink(), link);
    const text = link
      ? await fs.readlink(claude)
      : await fs.readFile(claude, "utf8");
    assert.equal(text, "README.md");
  });

test("copies the files of HEAD when the index or the work tree of the source holds another version", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\ndocs/**\n",
    "README.md": "committed\n",
    "docs/guide.md": "guide\n",
  });
  await fs.writeFile(path.join(source, PUBLIC_PATHS), "README.md\n");
  await fs.writeFile(path.join(source, "README.md"), "staged\n");
  await space.git(source, "add", PUBLIC_PATHS, "README.md");
  await fs.writeFile(path.join(source, "README.md"), "work tree\n");
  await fs.writeFile(path.join(source, "docs/new.md"), "new\n");
  const target = await repository(space, "target");

  const report = await space.copy(source, target);

  assert.deepEqual(await files(space, target), ["README.md", "docs/guide.md"]);
  const readme = await fs.readFile(path.join(target, "README.md"), "utf8");
  assert.equal(readme, "committed\n");
  const short = (
    await space.git(source, "rev-parse", "--short", "HEAD")
  ).trim();
  assert.deepEqual(report.warnings, [
    `the source has uncommitted changes in public paths: README.md, docs/new.md. The copy holds commit ${short}.`,
  ]);
});

test("leaves the target unchanged when a root file step fails", async (t) => {
  const space = await workspace(t);
  const source = await repository(space, "source", {
    [PUBLIC_PATHS]: "README.md\npackage.json\n",
    "README.md": "readme\n",
    "package.json": '{ "name": "fixture", "packageManager": "npm@11.21.0" }\n',
  });
  const target = await repository(space, "target", { "old.txt": "old\n" });
  const state = async () => [
    await files(space, target, "--stage"),
    await files(space, target, "--others"),
    await fs.readFile(path.join(target, "old.txt"), "utf8"),
  ];
  const before = await state();

  const failure = await copyFailure(space.copy(source, target));

  assert.deepEqual(failure.problems, ["the copy ran npm"]);
  assert.equal(failure.written, false);
  assert.deepEqual(await state(), before);
});
