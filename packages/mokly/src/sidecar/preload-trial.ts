/**
 * The program that the core runs with the `NODE_OPTIONS` of the project in the sources of one side. Its
 * output tells that Node loaded each module of them there.
 */
import { writeSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

import { recordUnknown, silentThreads } from "./preload-records.js";

/** How long a module that keeps the process alive has to load more files. */
const limit = 200;
/** How long a thread has to start. */
const threadLimit = 5000;

const silent = silentThreads();
const waiting = () => !!silent && Atomics.load(silent, 0) !== 0;
const end = () => {
  // A module can start a thread without the options of the process, so this thread tells nothing.
  if (waiting()) recordUnknown();
  writeSync(1, "\nmokly: end\n");
  process.exit(0);
};
if (!silent) end();
process.once("beforeExit", end);
await delay(limit, undefined, { ref: false });
for (let time = limit; waiting() && time < threadLimit; time += limit)
  await delay(limit, undefined, { ref: false });
end();
