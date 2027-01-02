/**
 * The program that the core runs with the `NODE_OPTIONS` of the project in the sources of one side. Its
 * output tells that Node loaded each module of them there.
 */
import { writeSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

import { records } from "./preload-records.js";

/** How long a module that keeps the process alive has to load more files. */
const limit = 200;

const end = () => {
  writeSync(1, "\nmokly: end\n");
  process.exit(0);
};
if (!records()) end();
process.once("beforeExit", end);
void delay(limit, undefined, { ref: false }).then(end);
