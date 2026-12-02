import fs from "node:fs/promises";
import path from "node:path";

const cachePrefix = ".mokly-large-cache-";
const cacheReference = (root: string) =>
  path.join(root, ".context/benchmark-cache-home");

function hasCode(error: unknown, code: string) {
  return error instanceof Error && "code" in error && error.code === code;
}

async function recordedHome(root: string) {
  const home = await fs
    .readlink(cacheReference(root))
    .catch((error: unknown) => {
      if (!hasCode(error, "ENOENT")) throw error;
      return undefined;
    });
  if (
    home &&
    (path.dirname(home) !== path.dirname(root) ||
      !path.basename(home).startsWith(cachePrefix))
  )
    throw new Error(`Invalid benchmark cache home for ${root}: ${home}`);
  return home;
}

/** Allocate a sibling directory once and share it across benchmark calls. */
export async function fixtureCacheHome(root: string) {
  const repository = await fs.realpath(root);
  let home = await recordedHome(repository);
  if (!home) {
    const created = await fs.mkdtemp(
      path.join(path.dirname(repository), cachePrefix),
    );
    try {
      await fs.symlink(created, cacheReference(repository), "dir");
      home = created;
    } catch (error) {
      await fs.rm(created, { recursive: true, force: true });
      if (!hasCode(error, "EEXIST")) throw error;
      home = await recordedHome(repository);
      if (!home) throw error;
    }
  }
  await fs.mkdir(home, { recursive: true, mode: 0o700 });
  if ((await fs.realpath(home)) !== home)
    throw new Error(`Benchmark cache home must be a directory: ${home}`);
  return home;
}

export async function removeFixture(root: string) {
  const repository = await fs.realpath(root).catch((error: unknown) => {
    if (!hasCode(error, "ENOENT")) throw error;
    return undefined;
  });
  if (!repository) return;
  const home = await recordedHome(repository);
  if (home) await fs.rm(home, { recursive: true, force: true });
  await fs.rm(root, { recursive: true, force: true });
}
