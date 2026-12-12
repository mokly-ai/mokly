// A stand-in for `mokly connect` in the launcher tests. It records what it
// received, prints one line to each output stream, and then sends its process
// ID on a Unix socket. In `wait` mode it keeps running until SIGTERM, or for
// 60 seconds when a test stops early.
import { writeFileSync } from "node:fs";
import { createConnection } from "node:net";

const [mode, socket, record] = process.argv.slice(2);
const loader = Object.keys(process.env).filter(
  (name) => name.startsWith("LD_") || name.startsWith("DYLD_"),
);
writeFileSync(
  record,
  [
    `cwd ${process.cwd()}`,
    `args ${JSON.stringify(process.argv.slice(2))}`,
    `HOME ${process.env.HOME}`,
    `PATH ${process.env.PATH}`,
    `MOKLY_CONNECT_CODE ${process.env.MOKLY_CONNECT_CODE}`,
    `MOKLY_ENDPOINT ${process.env.MOKLY_ENDPOINT}`,
    `KEEP_ME ${process.env.KEEP_ME}`,
    `loader ${loader.join(",")}`,
    "",
  ].join("\n"),
);
process.stdout.write(`${mode} out\n`);
process.stderr.write(`${mode} err\n`);
if (mode === "wait") {
  process.on("SIGTERM", () => process.exit(0));
  setTimeout(() => process.exit(0), 60_000);
}
const ready = createConnection(socket, () => ready.end(`${process.pid}`));
