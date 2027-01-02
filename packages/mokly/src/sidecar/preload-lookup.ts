/**
 * The program that the core runs before it starts a process of a base. It gets the lookup options
 * of `NODE_OPTIONS`, without the preloads, and writes one address or `null` for each module.
 */
import type { PreloadRequest } from "../generated/sidecar/PreloadRequest.js";

import { preloadAddresses } from "./preload-addresses.js";

const request = JSON.parse(process.argv[2]!) as PreloadRequest;
process.stdout.write(
  `${JSON.stringify(preloadAddresses(request))}mokly: end\n`,
);
