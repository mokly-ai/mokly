/** Keep the E2B team key on one fixed HTTPS API and out of every failure line. */

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** The only E2B API that receives the team key; the runtime uses the same base. */
export const E2B_API_URL = "https://api.e2b.dev";
/** SDK settings that could send the team key to another host or over HTTP. */
const ROUTING_VARIABLES = [
  "E2B_API_URL",
  "E2B_SANDBOX_URL",
  "E2B_DOMAIN",
  "E2B_DEBUG",
];
/** SDK error classes whose message comes from E2B, not from a request header. */
const PROVIDER_ERRORS = [
  "SandboxError",
  "AuthenticationError",
  "BuildError",
  "ServiceBusyError",
];
/** One HTTP header token: Node prints an invalid header value in its error. */
const KEY_SYNTAX = /^[\x21-\x7e]+$/;

/** The team key from `E2B_API_KEY`, or undefined when it is not one header token. */
export function teamKey() {
  const apiKey = process.env.E2B_API_KEY ?? "";
  if (!KEY_SYNTAX.test(apiKey)) {
    process.stderr.write(
      "E2B_API_KEY must hold the team API key as one token of visible ASCII characters\n",
    );
    return undefined;
  }
  for (const variable of ROUTING_VARIABLES) delete process.env[variable];
  return apiKey;
}

/** Load the E2B SDK that the operator installed below `sdkDirectory`. */
export function loadSdk(sdkDirectory) {
  return import(
    pathToFileURL(resolve(sdkDirectory, "node_modules/e2b/dist/index.mjs")).href
  );
}

/** Describe a failure without the team key, whatever the error holds. */
export function failure(error, { sdk, apiKey, stage, label }) {
  const provider = PROVIDER_ERRORS.some(
    (className) =>
      typeof sdk[className] === "function" && error instanceof sdk[className],
  );
  const kind = typeof error?.name === "string" ? error.name : "Error";
  const status = Number.isInteger(error?.statusCode)
    ? ` (HTTP ${error.statusCode})`
    : "";
  const message = String(error?.message);
  const detail = provider
    ? `: ${apiKey ? message.split(apiKey).join("[team key]") : message}`
    : "; details are withheld so that they cannot hold the team key";
  return `${label} failed to ${stage}: ${kind}${status}${detail}\n`;
}
