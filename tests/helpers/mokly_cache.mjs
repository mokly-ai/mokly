import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const cacheVariables = new Map([
  ["darwin", "HOME"],
  ["win32", "LOCALAPPDATA"],
]);
const cacheVariable = cacheVariables.get(process.platform) ?? "XDG_CACHE_HOME";

/** @param {string} directory */
export function moklyCacheEnvironment(directory) {
  return { [cacheVariable]: directory };
}

/** Preserve a cache location supplied by a fixture that tests reuse or faults. */
export function createMoklyCache(
  /** @type {NodeJS.ProcessEnv} */ explicit = {},
) {
  if (explicit[cacheVariable] !== undefined)
    return { env: {}, cleanup: () => {} };
  const directory = mkdtempSync(path.resolve(os.tmpdir(), "mokly-test-cache-"));
  return {
    env: moklyCacheEnvironment(directory),
    cleanup: () => rmSync(directory, { recursive: true, force: true }),
  };
}

/** @template T @param {(env: NodeJS.ProcessEnv) => T} run */
export async function withMoklyCache(run) {
  const { env, cleanup } = createMoklyCache();
  try {
    return await run(env);
  } finally {
    cleanup();
  }
}
