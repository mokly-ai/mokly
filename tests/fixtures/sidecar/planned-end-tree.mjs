import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const descendant = spawn(
  process.execPath,
  ["--eval", "process.stdout.write('ready\\n'); setInterval(() => {}, 60000)"],
  { detached: true, stdio: ["ignore", "pipe", "inherit"] },
);
const ready = new Promise((resolve) => {
  createInterface({ input: descendant.stdout }).once("line", resolve);
});

createInterface({ input: process.stdin }).on("line", async (line) => {
  const { id, method } = JSON.parse(line);
  if (method === "shutdown") return;
  await ready;
  const result =
    method === "hello"
      ? { version: "test" }
      : { text: `${process.pid} ${descendant.pid}`, dependencies: [] };
  process.stdout.write(`\x1e${JSON.stringify({ id, result })}\n`);
});
setInterval(() => {}, 60_000);
