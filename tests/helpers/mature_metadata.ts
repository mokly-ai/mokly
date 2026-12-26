import type { TestContext } from "node:test";

import { captureRuntime } from "../../packages/mokly/src/sidecar/capture-runtime.js";
import { metadataRuntime } from "../../packages/mokly/src/sidecar/metadata-proof.js";

const SECOND = 1_000_000_000n;

/**
 * Model an established fixture while retaining real kinds, paths, links, and
 * identities. Each clock read gives a time one second after the read before it,
 * so the start of a compile never equals the time of a later check. The returned
 * call marks files as changed at the latest read, with an old modification time.
 */
export function matureMetadata(
  context: TestContext,
): (...files: string[]) => void {
  const first = captureRuntime.now();
  const old = first - 3n * SECOND - 1n;
  const changes = new Map<string, bigint>();
  let latest: bigint | undefined;
  context.mock.method(metadataRuntime, "now", () => {
    latest = latest === undefined ? first : latest + SECOND;
    return latest;
  });
  for (const method of ["stat", "lstat", "handleStat"] as const)
    context.mock.method(metadataRuntime, method, (file: string) => {
      const stat = captureRuntime[method](file);
      return {
        ...stat,
        ctimeNs: changes.get(file) ?? old,
        mtimeNs: old,
        isDirectory: () => stat.isDirectory(),
        isFile: () => stat.isFile(),
        isSymbolicLink: () => stat.isSymbolicLink(),
      };
    });
  return (...files) => {
    for (const file of files) changes.set(file, latest ?? first);
  };
}
