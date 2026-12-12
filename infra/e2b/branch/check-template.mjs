/** Check one released branch template build in a fresh sandbox with the team API key. */

import { readFile } from "node:fs/promises";

import { E2B_API_URL, failure, loadSdk, teamKey } from "../team-key.mjs";

const DOCKERFILE = new URL("./e2b.Dockerfile", import.meta.url);
const ASSERTION = new URL(
  "../tests/assert_branch_template.py",
  import.meta.url,
);
const REMOTE_SCRIPT = "/workspace/assert_branch_template.py";
/** The Dockerfile pin that the assertion compares with each tool of the sandbox. */
const PINS = {
  node: "NODE_VERSION",
  gh: "GH_VERSION",
  claude: "CLAUDE_CODE_VERSION",
  mokly: "MOKLY_VERSION",
  chrome: "CHROME_HEADLESS_SHELL_VERSION",
};
const VERSION = /^[0-9A-Za-z.+-]+$/;
/**
 * A reference names one build by its UUID. A bare template ID starts the newest build of its
 * name, and a tag can move to another build.
 */
const REFERENCE =
  /^[A-Za-z0-9]+:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The lifetime ends the sandbox when the destroy call fails or the operator stops. */
const SANDBOX_TIMEOUT_MS = 360_000;
const COMMAND_TIMEOUT_MS = 120_000;

const usage = "usage: node check-template.mjs SDK_DIRECTORY BUILD_REFERENCE";
const [sdkDirectory, reference] = process.argv.slice(2);
let apiKey = "";
let stage = "check the arguments";
let sdk = {};
let sandbox;

/** Report a failure without the team key, whatever the error holds. */
function fail(error) {
  process.stderr.write(
    failure(error, { sdk, apiKey, stage, label: "Template check" }),
  );
  process.exitCode = 1;
}

/** Refuse the run with a fixed message before any provider call. */
function refuse(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 2;
}

/** The assertion's version options, read from the checked-in Dockerfile. */
async function versionOptions() {
  const dockerfile = await readFile(DOCKERFILE, "utf8");
  const options = [];
  for (const [name, argument] of Object.entries(PINS)) {
    const values = [
      ...dockerfile.matchAll(new RegExp(`^ARG ${argument}=(\\S+)$`, "gm")),
    ];
    if (values.length !== 1 || !VERSION.test(values[0][1])) return undefined;
    options.push(`--${name}-version`, values[0][1]);
  }
  return options;
}

/** Run the assertion as user; a failed assertion is a result, not an error. */
async function assertion(options) {
  try {
    return await sandbox.commands.run(
      ["python3", REMOTE_SCRIPT, ...options].join(" "),
      {
        user: "user",
        cwd: "/workspace",
        shell: ["/bin/sh", "-c"],
        timeoutMs: COMMAND_TIMEOUT_MS,
      },
    );
  } catch (error) {
    if (error instanceof sdk.CommandExitError) return error;
    throw error;
  }
}

async function check() {
  if (!sdkDirectory || !reference) return refuse(usage);
  if (!REFERENCE.test(reference)) {
    return refuse(
      "BUILD_REFERENCE must name one build as TEMPLATE_ID:BUILD_ID, where BUILD_ID is a lowercase UUID",
    );
  }
  stage = "read the template pins";
  const options = await versionOptions();
  if (!options) return refuse("e2b.Dockerfile must pin each tool version once");
  const script = await readFile(ASSERTION, "utf8");
  stage = "check the team key";
  apiKey = teamKey();
  if (apiKey === undefined) {
    process.exitCode = 2;
    return;
  }
  stage = "load the SDK";
  sdk = await loadSdk(sdkDirectory);
  stage = "start the sandbox";
  sandbox = await sdk.Sandbox.create(reference, {
    apiKey,
    apiUrl: E2B_API_URL,
    debug: false,
    timeoutMs: SANDBOX_TIMEOUT_MS,
  });
  stage = "write the assertion";
  await sandbox.files.write(REMOTE_SCRIPT, script, { user: "user" });
  stage = "run the assertion";
  const result = await assertion(options);
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  await destroy();
  if (result.exitCode !== 0) {
    process.stderr.write(
      `FAIL live branch template: assertion exited ${result.exitCode}; candidate destroyed\n`,
    );
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    "PASS live branch template: assertion completed and candidate destroyed\n",
  );
}

/** Destroy the sandbox once; its lifetime ends it when this call fails. */
async function destroy() {
  if (!sandbox) return;
  const current = sandbox;
  sandbox = undefined;
  stage = "destroy the sandbox";
  await current.kill();
}

/** A stray SDK error leaves the check in an unknown state: report and stop. */
async function abort(error) {
  fail(error);
  await destroy().catch(() => {});
  process.exit(1);
}

process.on("uncaughtException", abort);
process.on("unhandledRejection", abort);
await check()
  .catch(fail)
  .finally(() => destroy().catch(fail));
