import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import {
  cleanup,
  copyFixture,
  faultCommand,
  files,
  outputDirectory,
  recoveryFixture,
  reservation,
} from "./helpers/static_faults.js";
import {
  builtBytes,
  causes,
  exportCategory,
  firstStageFile,
  installedBytes,
  normalized,
  recoveryPath,
  unsafe,
} from "./helpers/static_recovery_assertions.js";

/**
 * Every case starts from the same committed new site and earlier output. The
 * cleanup faults compare the installed site with one plain build of it.
 */
let template = "";
let built = new Map<string, Buffer>();
before(
  async (context) => {
    template = await recoveryFixture(context.signal);
    const root = await copyFixture(template);
    try {
      built = await builtBytes(root);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
  { timeout: 120_000 },
);
after(() => fs.rm(template, { recursive: true, force: true }));

for (const verb of ["build", "publish"] as const) {
  test(
    `${verb} plain reports install, rollback, and cleanup failures with retained bytes`,
    { timeout: 120_000 },
    async (context) => {
      for (const fault of [
        "install",
        "install,restore",
        "backup-cleanup",
        "reservation-cleanup",
        "stage,stage-cleanup",
        "setup,stage-cleanup",
      ]) {
        const root = await copyFixture(template);
        let output: string | undefined;
        try {
          const previous = await files(path.join(root, ".context/previous"));
          const result = await (
            await faultCommand(root, verb, fault, "plain")
          ).result;
          output = outputDirectory(root, verb, result.stdout);
          const recovery = reservation(output);
          assert.equal(result.code, 1, result.stderr);
          assert.ok(!result.stdout.includes("Built Mokly to"));
          assert.ok(!result.stdout.includes("Published Mokly catalogue"));
          exportCategory(result.stderr);
          assert.ok(!result.stderr.includes("[mokly-static"));
          assert.ok(!result.stderr.includes("[mokly-platform"));
          if (fault === "install") {
            assert.match(result.stderr, /injected install failure/u);
            assert.deepEqual(await files(output), previous);
            await assert.rejects(fs.stat(recovery), { code: "ENOENT" });
          } else if (fault === "install,restore") {
            causes(
              result.stderr,
              "injected install failure",
              "injected restore failure",
            );
            assert.ok(
              result.stderr.includes(
                recoveryPath(root, path.join(recovery, "backup"), verb),
              ),
            );
            assert.deepEqual(
              await files(path.join(recovery, "backup")),
              previous,
            );
            await assert.rejects(fs.stat(output), { code: "ENOENT" });
          } else if (
            fault === "backup-cleanup" ||
            fault === "reservation-cleanup"
          ) {
            assert.match(result.stderr, /new site is installed/iu);
            assert.ok(
              result.stderr.includes(recoveryPath(root, recovery, verb)),
            );
            await installedBytes(built, output, verb);
            if (fault === "backup-cleanup")
              assert.deepEqual(
                await files(path.join(recovery, "backup")),
                previous,
              );
          } else {
            assert.match(result.stderr, /Recovery failed/u);
            assert.ok(
              result.stderr.includes(recoveryPath(root, recovery, verb)),
            );
            causes(
              result.stderr,
              unsafe(
                path.join(
                  recovery,
                  fault.startsWith("stage")
                    ? firstStageFile
                    : ".mokly-export-transaction",
                ),
              ),
              `Recovery failed: ${unsafe(path.join(recovery, "stage"))}`,
            );
            assert.deepEqual(await files(output), previous);
          }
          const events = (
            await fs.readFile(path.join(root, ".context/events"), "utf8")
          )
            .trim()
            .split("\n");
          if (fault === "install")
            assert.deepEqual(events, [
              "capture",
              "install",
              "restore",
              "remove-stage",
              "reservation-unlink",
            ]);
          assert.equal(
            events.filter((event) => event === "remove-stage").length,
            ["install,restore", "backup-cleanup"].includes(fault) ? 0 : 1,
          );
          context.assert.snapshot(
            normalized(result.stderr, root, output, verb),
            { serializers: [String] },
          );
        } finally {
          await cleanup(root, verb, output);
        }
      }
    },
  );
}
