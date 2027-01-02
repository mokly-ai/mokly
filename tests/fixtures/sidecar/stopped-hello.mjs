import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

const pending = existsSync("pending");
const crash = existsSync("crash");
if (pending) process.stderr.write(`pending ${process.pid}\n`);

createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method } = JSON.parse(line);
  if (crash) {
    process.stderr.write("broken module\n", () => process.exit(7));
    return;
  }
  if (pending) return;
  const result =
    method === "hello"
      ? { version: "test" }
      : { text: `${process.pid}`, dependencies: [] };
  process.stdout.write(`\x1e${JSON.stringify({ id, result })}\n`);
});
setInterval(() => {}, 60_000);
