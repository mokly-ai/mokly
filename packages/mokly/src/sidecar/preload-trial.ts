/**
 * The program that the core runs in the base sources with the `NODE_OPTIONS` of the project. Its
 * output tells that Node loaded each module of them there.
 */
import { writeSync } from "node:fs";

writeSync(1, "\nmokly: started");
process.exit(0);
