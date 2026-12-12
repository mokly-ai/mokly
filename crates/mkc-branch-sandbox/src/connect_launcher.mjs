// Starts `mokly connect` of one branch sandbox, detached from this process.
//
// Arguments: the state folder, the home folder, the `PATH` of the program,
// then the program and its arguments. The launcher stops the process group
// that the PID file of the state folder names, starts the program in a new
// session from the home folder with its output appended to `connect.log`,
// and writes the new process ID to the PID file. The program gets the
// environment of this process without each variable whose name starts with
// `LD_` or `DYLD_`, with `HOME` set to the home folder and `PATH` to the
// given value. No argument holds a credential.
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const STOP_WAIT_MS = 5000;
const STOP_POLL_MS = 100;

const [state, home, path, program, ...args] = process.argv.slice(1);
const pidFile = join(state, "connect.pid");

/** @param {unknown} error @returns {unknown} */
function errorCode(error) {
  return error && typeof error === "object" && "code" in error
    ? error.code
    : undefined;
}

/**
 * Signal a process group of this user.
 * @param {number} group
 * @param {NodeJS.Signals | 0} signal
 * @returns {boolean} whether the group exists and belongs to this user
 */
function signalGroup(group, signal) {
  try {
    process.kill(-group, signal);
    return true;
  } catch (error) {
    const code = errorCode(error);
    if (code === "ESRCH" || code === "EPERM") return false;
    throw error;
  }
}

/** Stop the connect of an earlier attempt: SIGTERM, then SIGKILL after the wait. */
async function stopEarlier() {
  let text;
  try {
    text = readFileSync(pidFile, "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") return;
    throw error;
  }
  const group = Number(text.trim());
  if (!Number.isSafeInteger(group) || group <= 1 || group === process.pid) {
    return;
  }
  if (!signalGroup(group, "SIGTERM")) return;
  for (let waited = 0; waited < STOP_WAIT_MS; waited += STOP_POLL_MS) {
    await sleep(STOP_POLL_MS);
    if (!signalGroup(group, 0)) return;
  }
  signalGroup(group, "SIGKILL");
}

/** @returns {NodeJS.ProcessEnv} */
function environment() {
  const kept = Object.entries(process.env).filter(
    ([name]) => !name.startsWith("LD_") && !name.startsWith("DYLD_"),
  );
  return { ...Object.fromEntries(kept), HOME: home, PATH: path };
}

mkdirSync(state, { recursive: true, mode: 0o700 });
await stopEarlier();
const log = openSync(join(state, "connect.log"), "a", 0o600);
const child = spawn(program, args, {
  cwd: home,
  env: environment(),
  detached: true,
  stdio: ["ignore", log, log],
});
await once(child, "spawn");
closeSync(log);
const pending = `${pidFile}.tmp`;
writeFileSync(pending, `${child.pid}\n`, { mode: 0o600 });
renameSync(pending, pidFile);
child.unref();
