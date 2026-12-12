/** Build one E2B template release from its candidate directory with the team API key. */

import { open, readFile, rm } from "node:fs/promises";
import { join, posix } from "node:path";

import { E2B_API_URL, failure, loadSdk, teamKey } from "../team-key.mjs";

const READY = "test -e /run/mokly-template-ready";

const usage =
  "usage: node build-template.mjs SDK_DIRECTORY TEMPLATE_DIRECTORY NAME CPU_COUNT MEMORY_MB [ROOT_FOLDERS]";
/** The characters of a root folder: an absolute path with no shell syntax. */
const FOLDER_CHARACTERS = /^\/[A-Za-z0-9._/-]+$/;
const [sdkDirectory, templateDirectory, name, cpuCount, memoryMb, rootList] =
  process.argv.slice(2);
let apiKey = "";
let stage = "check the arguments";
let sdk = {};
let receipt;

/** Swap takes half of the memory: 8192 MiB gets 4 GiB, and 4096 MiB gets 2 GiB. */
function swapSize(memory) {
  const swap = Math.floor(memory / 2);
  return swap % 1024 === 0 ? `${swap / 1024}GiB` : `${swap}MiB`;
}

/**
 * Turn on swap, then remove the three sudo grants of E2B's build from user. E2B's build makes
 * some folders writable by every user, so each root folder goes back to root first.
 */
function startCommand(memory, rootFolders) {
  return `sudo -n sh -c "${[
    "set -eu",
    `fallocate -l ${swapSize(memory)} /swapfile`,
    "chmod 600 /swapfile",
    "mkswap /swapfile",
    "swapon /swapfile",
    "sed -i '/^user ALL=(ALL:ALL) NOPASSWD: ALL$/d' /etc/sudoers",
    "gpasswd -d user sudo",
    "passwd -l user",
    ...rootFolders.flatMap((folder) => [
      `chown -R root:root ${folder}`,
      `chmod -R go-w ${folder}`,
    ]),
    "mount -o remount,nosuid /",
    "touch /run/mokly-template-ready",
  ].join("; ")}"`;
}

/**
 * Whether the start command may give `folder` back to root: an absolute path in normal form
 * below `/`. A `.` or `..` segment or a repeated `/` changes the normal form, and `//`, `/.`
 * and `/..` name `/` itself, whose `chown -R` and `chmod -R` would reach the whole file system.
 */
function isRootFolder(folder) {
  const normal = posix.normalize(folder);
  return FOLDER_CHARACTERS.test(folder) && normal === folder && normal !== "/";
}

/** Report a failure without the team key, whatever the error holds. */
function fail(error) {
  process.stderr.write(
    failure(error, { sdk, apiKey, stage, label: "Template release" }),
  );
  process.exitCode = 1;
}

async function release() {
  const memory = Number(memoryMb);
  if (!sdkDirectory || !templateDirectory || !name || !cpuCount || !memoryMb) {
    process.stderr.write(`${usage}\n`);
    process.exitCode = 2;
    return;
  }
  if (!Number.isInteger(memory) || memory <= 0) {
    process.stderr.write(`MEMORY_MB must be a positive integer\n${usage}\n`);
    process.exitCode = 2;
    return;
  }
  const rootFolders = rootList === undefined ? [] : rootList.split(",");
  if (!rootFolders.every(isRootFolder)) {
    process.stderr.write(
      `ROOT_FOLDERS must list absolute folders below /, separated by commas\n${usage}\n`,
    );
    process.exitCode = 2;
    return;
  }
  stage = "check the team key";
  apiKey = teamKey();
  if (apiKey === undefined) {
    process.exitCode = 2;
    return;
  }
  stage = "claim the receipt";
  const path = join(templateDirectory, "e2b.toml");
  // Claim the receipt before any provider build, so a second run in the same
  // directory starts no build and an existing receipt is never replaced.
  receipt = { path, handle: await open(path, "wx", 0o600), written: false };
  stage = "load the SDK";
  sdk = await loadSdk(sdkDirectory);
  stage = "read the Dockerfile";
  const dockerfile = await readFile(
    join(templateDirectory, "e2b.Dockerfile"),
    "utf8",
  );
  stage = "build the template";
  const { Template, defaultBuildLogger } = sdk;
  const info = await Template.build(
    Template()
      .fromDockerfile(dockerfile)
      .setStartCmd(startCommand(memory, rootFolders), READY),
    name,
    {
      apiKey,
      apiUrl: E2B_API_URL,
      debug: false,
      cpuCount: Number(cpuCount),
      memoryMB: memory,
      skipCache: true,
      onBuildLogs: defaultBuildLogger(),
    },
  );
  stage = "write the receipt";
  // A bare template ID follows the newest ready build of the name, so a release
  // is deployed and rolled back by the reference that names this exact build.
  const reference = `${info.templateId}:${info.buildId}`;
  await receipt.handle.writeFile(
    `template_name = "${info.name}"\ntemplate_id = "${info.templateId}"\nbuild_id = "${info.buildId}"\nbuild_reference = "${reference}"\n`,
  );
  receipt.written = true;
  process.stdout.write(`Template ${info.name} is ready: ${reference}\n`);
}

/** Close the claim; drop it when no build reference reached it. */
async function settle() {
  if (!receipt) return;
  const { handle, path, written } = receipt;
  receipt = undefined;
  await handle.close();
  if (!written) await rm(path, { force: true });
}

/** A stray SDK error leaves the release in an unknown state: report and stop. */
async function abort(error) {
  fail(error);
  await settle().catch(() => {});
  process.exit(1);
}

process.on("uncaughtException", abort);
process.on("unhandledRejection", abort);
await release()
  .catch(fail)
  .finally(() => settle().catch(fail));
