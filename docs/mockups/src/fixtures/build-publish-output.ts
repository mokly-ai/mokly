import type { OutputLine } from "./build-output";
import { root, run, stdout } from "./build-output";
import { sample } from "./product";
import { publicationAddress } from "./publication-screens";

/**
 * The publish step: the probe that finds the repository's own CLI, and what
 * `mokly publish` prints in CI mode under the runner's redraw setting, as the
 * build card shows it once redrawn lines fold. The CLI redraws a phase's
 * start, step and count lines in place, so each phase is one line: its newest
 * redraw while it runs, and its end line once it ends. A later stdout line,
 * such as the cache line or the result line, replaces a redraw still open.
 *
 * Each publish compares with the default branch, whose catalogue renders 10870
 * documents at the merge base. The sandbox renders about 11 documents a
 * second. Each head render and the stopped base render keep that rate, so the
 * stopped publish reaches the 30-minute limit while it renders the base.
 */

const cli = root + "/node_modules/.bin/mokly";

/** The publish command of a build that compares with the default branch. */
const publishCommand =
  cli +
  " publish --config " +
  sample.config +
  " --repository github.com/" +
  sample.repository +
  " --base origin/main";

/**
 * The line every publish prints first: its build directory, inside the
 * private directory that each publish creates under the sandbox's `/tmp`.
 */
function buildDirectory(name: string): OutputLine {
  return stdout("Mokly publish build: /tmp/mokly-publish-" + name + "/site");
}

/**
 * The cache directory that the head render opens: the workload user's cache,
 * named by the SHA-256 digest of `/workspace/repo`. Its line waits while the
 * head renders, then replaces the render's last count, above its end line.
 */
const cacheLine = stdout(
  "Mokly cache: /home/user/.cache/mokly/b996db19eb104a1e0ba213eaabd58708e7accb972b949a08c6a27f0e279aa00f",
);

/** Finding the repository's own CLI and reading its version. */
export function cliOutput(version: string): OutputLine[] {
  return [
    ...run("test -x " + cli),
    ...run(cli + " --version", [stdout(version)]),
  ];
}

/**
 * A publish that renders the head catalogue now: its configuration loaded,
 * and the render's newest count is its last line. The cache line still waits.
 */
export function publishingOutput(): OutputLine[] {
  return run(
    publishCommand,
    [
      buildDirectory("7fNb2e"),
      stdout("Loading configuration (347ms)"),
      stdout("Rendering catalogue · 3120 of 11030 documents"),
    ],
    null,
  );
}

/**
 * A publish the attempt deadline stopped while it rendered the base: the base
 * render's last count keeps its line above the runner's stop.
 */
export function publishStoppedOutput(): OutputLine[] {
  return run(
    publishCommand,
    [
      buildDirectory("Wq2cT8"),
      stdout("Loading configuration (351ms)"),
      cacheLine,
      stdout("Rendering catalogue (16m 43s)"),
      stdout(
        "Comparing with origin/main · rendering base catalogue · 7684 of 10870 documents",
      ),
    ],
    "stopped at the time limit",
  );
}

/**
 * A publish Mokly accepted: each phase's end line, with the Changes line that
 * ends the comparison, then the result line and the viewer address. Changes
 * counts the two screens the publication shows as changed, and the result
 * counts every file of the output, the comparison's snapshots included.
 */
export function publishedOutput(): OutputLine[] {
  return run(publishCommand, [
    buildDirectory("k3J9xq"),
    stdout("Loading configuration (338ms)"),
    cacheLine,
    stdout("Rendering catalogue (16m 28s)"),
    stdout("Changes ready · 2 changes (3m 40s)"),
    stdout("Writing static output (38.4s)"),
    stdout("Preparing upload (4.6s)"),
    stdout("Published Mokly catalogue. 26 files uploaded, 41284 unchanged."),
    stdout(publicationAddress),
  ]);
}
