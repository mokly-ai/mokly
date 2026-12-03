import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import { dirname, join } from "node:path";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";

const [, , mode, directory, budget] = process.argv;

/** @param {string} root */
function clockSocket(root) {
  return join(root, "clock.sock");
}

/** @param {string} attempt @param {number} budgetMs */
async function controlClock(attempt, budgetMs) {
  let now = 0;
  mock.method(performance, "now", () => now);
  mock.timers.enable({ apis: ["setTimeout"] });
  const server = createServer((socket) => {
    socket.unref();
    socket.once("data", () => {
      now = budgetMs;
      mock.timers.tick(budgetMs);
    });
  });
  server.listen(clockSocket(dirname(attempt)));
  await once(server, "listening");
  server.unref();
}

/** @param {string} root */
async function publish(root) {
  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.url), "descendant", root],
    { stdio: "inherit" },
  );
  await once(child, "close");
}

/** @param {string} root */
async function holdOutput(root) {
  const socket = createConnection(clockSocket(root));
  await once(socket, "connect");
  const closed = once(socket, "close");
  await Promise.all([
    new Promise((resolve) => process.stdout.write("descendant out", resolve)),
    new Promise((resolve) => process.stderr.write("descendant err", resolve)),
  ]);
  writeFileSync(join(root, "publish-pids"), `${process.ppid} ${process.pid}\n`);
  socket.write("ready");
  // If the test stops the supervisor, closing this connection releases the fixture.
  await closed;
}

switch (mode) {
  case "supervise":
    await controlClock(directory, Number(budget));
    break;
  case "publish":
    await publish(directory);
    break;
  case "descendant":
    await holdOutput(directory);
    break;
}
