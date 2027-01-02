/**
 * The program that the core runs with the `NODE_OPTIONS` of the project in the sources of one side. Its
 * output tells that Node loaded each module of them there.
 */
import { writeSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

import { ownTrial, recordUnknown } from "./preload-records.js";

/** How long a module that keeps the process alive has to load more files. */
const limit = 200;
/** How long a thread has to start. */
const threadLimit = 5000;

const trial = ownTrial();
const waiting = () => !!trial && Atomics.load(trial.threads, 0) !== 0;
const running = () => !!trial && Atomics.load(trial.threads, 1) !== 0;
const end = () => {
  // A module can start a thread without the options of the process, so this thread tells nothing.
  if (waiting()) recordUnknown();
  writeSync(1, "\nmokly: end\n");
  process.exit(0);
};
if (!trial) end();
process.on("beforeExit", () => {
  // A thread does not always keep the process alive, and it can still load files.
  if (running()) setTimeout(() => undefined, limit);
  else end();
});
await delay(limit, undefined, { ref: false });
for (let time = limit; waiting() && time < threadLimit; time += limit)
  await delay(limit, undefined, { ref: false });
end();
