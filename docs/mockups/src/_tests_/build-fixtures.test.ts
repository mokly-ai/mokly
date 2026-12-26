import assert from "node:assert/strict";
import { test } from "node:test";

import { elisionText } from "../fixtures/build-copy";
import { builds, shortSha } from "../fixtures/builds";
import { commits, newestCommit } from "../fixtures/commit-history";
import { branches, publication, pullRequests } from "../fixtures/publications";

/**
 * The build fixtures the drawings read: each build's output, as the runner and
 * its tools print it, and each build's head, which every row, history entry
 * and publication that shows it repeats.
 */

test("the build output is the runner's argv and real tool output, with no credential", () => {
  for (const [name, build] of Object.entries(builds)) {
    assert.match(build.checkout.head, /^[0-9a-f]{40}$/, name);
    for (const entry of build.output) {
      if ("elided" in entry) continue;
      assert.doesNotMatch(
        entry.text,
        /mkb_|mkc_|ghs_|ghp_|x-access-token|MOKLY_TOKEN|\[redacted\]/,
        name,
      );
      if (entry.stream !== "system") continue;
      assert.match(
        entry.text,
        /^(\$ (git|npm ci|bun install|test -x|\/workspace\/repo\/node_modules\/\.bin\/mokly) |exit \d+$|stopped at the time limit$)/,
        name + ": " + entry.text,
      );
      assert.doesNotMatch(entry.text, /\bnpx\b/, name);
      if (entry.text.includes(" publish --config "))
        assert.ok(
          entry.text.endsWith(
            build.checkout.compared ? " --base origin/main" : " --no-changes",
          ),
          name,
        );
      if (entry.text.startsWith("$ git fetch "))
        assert.equal(
          entry.text.includes(" +refs/heads/main:refs/remotes/origin/main"),
          build.checkout.compared,
          name,
        );
    }
  }
  const elided = builds.published.output.filter((entry) => "elided" in entry);
  assert.equal(elided.length, 1);
  assert.equal(elisionText(1_412_866), "1.4 MB of output not kept");
  assert.equal(elisionText(48_200), "48.2 KB of output not kept");
});

test("each publish prints its private build directory before anything else", () => {
  const firsts = Object.entries(builds).flatMap(([name, build]) => {
    const lines = build.output.map((entry) =>
      "elided" in entry ? "elided" : entry.stream + ": " + entry.text,
    );
    return lines.flatMap((line, index) =>
      line.startsWith("system: $ ") && line.includes(" publish --config ")
        ? [[name, lines[index + 1] ?? "nothing"] as const]
        : [],
    );
  });
  assert.deepEqual(
    firsts.map(([name]) => name),
    ["published", "timedOut", "pullRequest"],
  );
  // The directory is a private one under the sandbox's temporary root,
  // outside the checkout, as `publish` creates one for each run.
  for (const [name, first] of firsts)
    assert.match(
      first,
      /^stdout: Mokly publish build: \/tmp\/mokly-publish-[0-9A-Za-z]{6}\/site$/,
      name,
    );
});

test("a Bun lockfile installs with Bun after the lockfile search", () => {
  const build = builds.bun;
  const output = build.output.map((entry) =>
    "elided" in entry ? ["elided", ""] : [entry.stream, entry.text],
  );
  const search = output.findIndex(([, text]) =>
    text.startsWith("$ git ls-files -z -- "),
  );
  assert.ok(search > 0, "the checkout runs before the lockfile search");
  assert.ok(
    output
      .slice(0, search)
      .some(([, text]) =>
        text.startsWith(
          "$ git checkout --quiet --force -B " + build.reference.name + " ",
        ),
      ),
  );
  const candidates = output[search][1].split(" ");
  for (const lockfile of ["bun.lock", "bun.lockb", "package-lock.json"])
    assert.ok(candidates.includes(lockfile), lockfile);
  // The search prints the one lockfile it found, and Bun installs from it
  // without changing it. The install still runs, so it has no result line.
  assert.deepEqual(output.slice(search + 1), [
    ["stdout", "bun.lock"],
    ["system", "exit 0"],
    ["system", "$ bun install --frozen-lockfile"],
    ["stdout", "bun install v1.4.4 (38afee6c8)"],
  ]);
  assert.deepEqual([build.state, build.step], ["running", "install"]);
});

test("a build's head is the same build wherever a row or a publication shows it", () => {
  const heads = Object.values(builds).map((build) => build.checkout.head);
  assert.equal(new Set(heads).size, heads.length);
  assert.equal(shortSha(builds.published), publication.sha);
  assert.equal(
    branches.find((branch) => branch.name === publication.branch)?.sha,
    shortSha(builds.running),
  );
  assert.equal(pullRequests[1].sha, shortSha(builds.pullRequest));
  // A row that takes its state from a build names that build's reference and
  // shows its head: the running builds.
  const rows = [...branches, ...pullRequests];
  assert.deepEqual(
    rows.flatMap((row) => ("build" in row ? [row.build] : [])),
    ["running", "bun", "pullRequest"],
  );
  for (const row of rows) {
    if (!("build" in row)) continue;
    const build = builds[row.build];
    const reference = build.reference;
    assert.equal(row.sha, shortSha(build), row.name);
    assert.equal(
      row.name,
      reference.kind === "branch"
        ? reference.name
        : reference.number + " " + reference.title,
      row.name,
    );
  }
  // History's newest commit is the running build's head, the commit on the
  // stage the published build's, and the commit whose build failed the
  // failed build's.
  assert.deepEqual(
    [
      newestCommit.sha,
      commits.filter((commit) => commit.current).map((commit) => commit.sha),
      commits
        .filter((commit) => commit.buildFailed)
        .map((commit) => commit.sha),
    ],
    [
      shortSha(builds.running),
      [shortSha(builds.published)],
      [shortSha(builds.failed)],
    ],
  );
});
