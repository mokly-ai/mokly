import { constants } from "node:fs";
import { access, readFile, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

import type { CheckoutTarget } from "./git-reader.js";

export const CLI_VERSION_FLOOR = "0.31.0";

interface CliFiles {
  executable(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
}

export type CliLookup =
  | { state: "found"; executable: string }
  | { state: "cli-missing" }
  | { state: "cli-old"; version: string; floor: string };

const semver =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const floor = CLI_VERSION_FLOOR.split(".").map(BigInt);

function belowFloor(version: string): boolean {
  const parts = semver.exec(version);
  if (!parts) return false;
  const prerelease = parts[4]?.slice(1).split(".");
  if (prerelease?.some((id) => /^0\d+$/.test(id))) return false;
  for (const [index, minimum] of floor.entries()) {
    const part = BigInt(parts[index + 1]);
    if (part !== minimum) return part < minimum;
  }
  return prerelease !== undefined;
}

async function installedVersion(folder: string, files: CliFiles) {
  try {
    const value: unknown = JSON.parse(
      await files.read(join(folder, "node_modules/@mokly/mokly/package.json")),
    );
    if (
      typeof value === "object" &&
      value !== null &&
      "version" in value &&
      typeof value.version === "string"
    )
      return value.version;
  } catch {
    // An unreadable version leaves the check to the host's hello.
  }
}

export async function findHostCli(
  checkout: CheckoutTarget,
  files: CliFiles = {
    executable: async (path) => {
      try {
        await access(path, constants.X_OK);
        return (await stat(path)).isFile();
      } catch {
        return false;
      }
    },
    read: (path) => readFile(path, "utf8"),
  },
): Promise<CliLookup> {
  const root = resolve(checkout.folder);
  let folder = dirname(join(root, checkout.configPath));
  const fromRoot = relative(root, folder);
  if (isAbsolute(fromRoot) || fromRoot.split("/")[0] === "..")
    return { state: "cli-missing" };
  for (;;) {
    const executable = join(folder, "node_modules/.bin/mokly");
    if (await files.executable(executable)) {
      const version = await installedVersion(folder, files);
      if (version !== undefined && belowFloor(version))
        return { state: "cli-old", floor: CLI_VERSION_FLOOR, version };
      return { state: "found", executable };
    }
    if (folder === root) return { state: "cli-missing" };
    folder = dirname(folder);
  }
}
