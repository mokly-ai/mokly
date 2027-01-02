/**
 * The program that the core runs to find the modules of `NODE_OPTIONS` for one side. It gets the
 * lookup options of the value, without the preloads, and writes one answer for each module.
 */
import type { PreloadRequest } from "../generated/sidecar/PreloadRequest.js";

import { preloadAnswers } from "./preload-addresses.js";

const request = JSON.parse(process.argv[2]!) as PreloadRequest;
process.stdout.write(`${JSON.stringify(preloadAnswers(request))}mokly: end\n`);
