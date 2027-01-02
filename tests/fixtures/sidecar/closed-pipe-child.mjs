import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

/** Start a child process that holds no pipe of this sidecar. */
const start = (program, args) =>
  once(spawn(program, args, { stdio: "ignore" }), "spawn");

const reply = (id, body) =>
  process.stdout.write(`\x1e${JSON.stringify({ id, ...body })}\n`);

const started = start(process.execPath, [
  "--eval",
  "setInterval(() => {}, 60000)",
]);
let stays = false;
let refused;

createInterface({ input: process.stdin }).on("line", async (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "shutdown") {
    if (refused !== undefined) {
      reply(refused, { error: { code: "bundle-failed", message: "author" } });
    }
    if (!stays) process.exit(0);
    return;
  }
  if (params.text === "refuse-at-shutdown") {
    refused = id;
    return;
  }
  await started;
  switch (params.text) {
    case "crash":
      process.exit(1);
      break;
    case "setuid-child":
      if (process.platform === "darwin") {
        await start("/usr/bin/top", ["-l", "0", "-s", "60"]);
      }
      break;
    case "stay":
      stays = true;
  }
  const result =
    method === "hello" ? { version: "test" } : { text: "", dependencies: [] };
  reply(id, { result });
});
setInterval(() => {}, 60_000);
