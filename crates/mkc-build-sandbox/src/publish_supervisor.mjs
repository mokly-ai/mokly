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

const [, script, mode, directory, command, ...args] = process.argv;

async function launch() {
  const supervisor = spawn(
    process.execPath,
    [script, "supervise", directory, command, ...args],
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

async function supervise() {
  mkdirSync(directory, { mode: 0o700 });
  const heartbeatPath = join(directory, "heartbeat");
  let heartbeat = 0;
  const beat = () => writeRecord(heartbeatPath, `${++heartbeat}\n`);
  beat();
  const timer = setInterval(beat, 1000);
  try {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    const [[code]] = await Promise.all([
      once(child, "close"),
      pipeline(
        child.stdout,
        createWriteStream(join(directory, "stdout"), { mode: 0o600 }),
      ),
      pipeline(
        child.stderr,
        createWriteStream(join(directory, "stderr"), { mode: 0o600 }),
      ),
    ]);
    writeRecord(join(directory, "exit"), `${code ?? "unknown"}\n`);
  } finally {
    clearInterval(timer);
  }
}

try {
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
