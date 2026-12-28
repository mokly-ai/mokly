import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("a file identity keeps its resolved name when Node gives a wrong volume for a path", async (context) => {
  const root = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), "mokly-identity-")),
  );
  context.after(() => fs.rmSync(root, { recursive: true }));
  const file = path.join(root, "package.json");
  const other = path.join(root, "other.json");
  fs.writeFileSync(file, "{}");
  fs.writeFileSync(other, "{}");

  const stat = fs.statSync;
  let volume = 0n;
  context.mock.method(fs, "statSync", (name: fs.PathLike) =>
    Object.assign(stat(name, { bigint: true }), { dev: volume }),
  );
  let resolved = file;
  context.mock.method(fs.realpathSync, "native", () => resolved);
  const { fileIdentity } =
    await import("../packages/mokly/src/sidecar/postcss-file-identity.js");

  const fd = fs.openSync(file, "r");
  context.after(() => fs.closeSync(fd));
  const { dev, ino } = fs.fstatSync(fd, { bigint: true });
  const object = `${dev}:${ino}`;
  for (volume of [0n, dev + 1n])
    assert.deepEqual(fileIdentity(fd, file), { object, canonical: file });
  resolved = other;
  assert.deepEqual(fileIdentity(fd, file), { object });
});
