/**
 * The program that the core runs to find the modules of `NODE_OPTIONS` for one side. It gets the
 * lookup options of the value, without the preloads, and writes one answer for each module.
 */
import type { PreloadAnswers } from "../generated/sidecar/PreloadAnswers.js";
import type { PreloadRequest } from "../generated/sidecar/PreloadRequest.js";

import { preloadAnswers } from "./preload-addresses.js";

const request = JSON.parse(process.argv[2]!) as PreloadRequest;
const answers: PreloadAnswers = {
  modules: preloadAnswers(request),
  loader: new URL("./base-preload-loader.js", import.meta.url).href,
};
process.stdout.write(`${JSON.stringify(answers)}mokly: end\n`);
