import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createWriteStream,
  mkdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

const [, script, mode, directory, budget, command, ...args] = process.argv;
const budgetMs = Number(budget);

async function launch() {
  const supervisor = spawn(
    process.execPath,
    [script, "supervise", directory, budget, command, ...args],
    { detached: true, stdio: "ignore" },
  );
  await once(supervisor, "spawn");
  supervisor.unref();
}

/** @param {string} path @param {string} text */
function writeRecord(path, text) {
  const pending = `${path}.tmp`;
  writeFileSync(pending, text, { mode: 0o600 });
  renameSync(pending, path);
}

/** @param {number | undefined} pid */
function killGroup(pid) {
  if (pid === undefined) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ESRCH"
    )) {
      throw error;
    }
  }
}

async function supervise() {
  const deadline = performance.now() + budgetMs;
  mkdirSync(directory, { mode: 0o700 });
  const heartbeatPath = join(directory, "heartbeat");
  let heartbeat = 0;
  const beat = () => writeRecord(heartbeatPath, `${++heartbeat}\n`);
  beat();
  const child = spawn(command, args, {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const heartbeatTimer = setInterval(beat, 1000);
  let timedOut = false;
  let closed = false;
  const expire = () => {
    timedOut = true;
    killGroup(child.pid);
  };
  const deadlineTimer = setTimeout(
    expire,
    Math.max(0, Math.ceil(deadline - performance.now())),
  );
  try {
    const [code] = await Promise.all([
      once(child, "close").then(([code]) => {
        closed = true;
        clearTimeout(deadlineTimer);
        if (!timedOut && performance.now() >= deadline) expire();
        return code;
      }),
      pipeline(
        child.stdout,
        createWriteStream(join(directory, "stdout"), { mode: 0o600 }),
      ),
      pipeline(
        child.stderr,
        createWriteStream(join(directory, "stderr"), { mode: 0o600 }),
      ),
    ]);
    writeRecord(
      join(directory, "exit"),
      `${timedOut ? "timeout" : (code ?? "unknown")}\n`,
    );
  } catch (error) {
    if (!closed) killGroup(child.pid);
    throw error;
  } finally {
    clearTimeout(deadlineTimer);
    clearInterval(heartbeatTimer);
  }
}

try {
  if (!Number.isSafeInteger(budgetMs) || budgetMs <= 0) {
    throw new Error("invalid publish budget");
  }
  if (mode === "launch") {
    await launch();
  } else if (mode === "supervise") {
    await supervise();
  } else {
    process.exitCode = 1;
  }
} catch {
  process.exitCode = 1;
}
