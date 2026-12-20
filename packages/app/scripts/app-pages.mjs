// Turns a verified web export into the static build of the section "Builds
// And Serving" of docs/protocol/cloud/web-app.md: it adds the build
// configuration, `_health`, `_config`, an empty `404.html` and `_headers`.
// Usage: node app-pages.mjs {export-directory} {build-config.json}
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import process from "node:process";

import {
  appContentSecurityPolicy,
  hasAppAssetHash,
  IMMUTABLE_CACHE_CONTROL,
} from "./app-headers.mjs";

// The host reads at most this many rules from `_headers`.
const RULE_LIMIT = 100;

const [directory, configurationPath] = process.argv.slice(2);
if (!directory || !configurationPath) {
  throw new Error(
    "Usage: node app-pages.mjs {export-directory} {build-config.json}",
  );
}
const configurationJson = readFileSync(configurationPath, "utf8");
const config = JSON.parse(configurationJson);
for (const key of ["appOrigin", "apiOrigin", "catalogueBaseDomain"]) {
  if (typeof config?.[key] !== "string" || config[key].length === 0) {
    throw new Error(`build-config.json has no ${key}`);
  }
}
const contentSecurityPolicy = appContentSecurityPolicy(
  config.appOrigin,
  config.apiOrigin,
  config.catalogueBaseDomain,
);

const hashedPaths = readdirSync(directory, {
  recursive: true,
  withFileTypes: true,
})
  .filter((entry) => entry.isFile() && hasAppAssetHash(entry.name))
  .map((entry) => {
    const path = relative(directory, join(entry.parentPath, entry.name));
    return `/${path.split(sep).join("/")}`;
  })
  .sort();

// The host joins the values of every rule that matches a path with commas,
// so a later rule detaches the inherited Cache-Control before it sets its own.
const rule = (path, headers) =>
  [path, ...headers.map((header) => `  ${header}`)].join("\n");
const jsonHeaders = [
  "! Cache-Control",
  "Cache-Control: no-store",
  "Content-Type: application/json",
];
const rules = [
  rule("/*", [
    `Content-Security-Policy: ${contentSecurityPolicy}`,
    "X-Content-Type-Options: nosniff",
    "Cache-Control: no-cache",
  ]),
  rule("/_health", jsonHeaders),
  rule("/_config", jsonHeaders),
  ...hashedPaths.map((path) =>
    rule(path, [
      "! Cache-Control",
      `Cache-Control: ${IMMUTABLE_CACHE_CONTROL}`,
    ]),
  ),
];
if (rules.length > RULE_LIMIT) {
  throw new Error(
    `The _headers file allows ${RULE_LIMIT} rules, but this build needs ${rules.length}: ${hashedPaths.length} hashed files and 3 fixed rules`,
  );
}

writeFileSync(join(directory, "build-config.json"), configurationJson);
writeFileSync(join(directory, "_config"), configurationJson);
writeFileSync(join(directory, "_health"), '{"status":"ok"}\n');
// A top-level 404.html makes the host answer 404 for every missing path,
// in place of the app document with status 200.
writeFileSync(join(directory, "404.html"), "");
writeFileSync(join(directory, "_headers"), `${rules.join("\n")}\n`);
