import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import process from "node:process";

import {
  appContentSecurityPolicy,
  hasAppAssetHash,
  IMMUTABLE_CACHE_CONTROL,
} from "./app-headers.mjs";

const [directory, configurationPath] = process.argv.slice(2);
if (!directory || !configurationPath) {
  throw new Error(
    "Usage: node app-pages.mjs {export-directory} {build-config.json}",
  );
}
const configurationJson = readFileSync(configurationPath, "utf8");
/** @type {unknown} */
const config = JSON.parse(configurationJson);
if (
  typeof config !== "object" ||
  config === null ||
  !("appOrigin" in config) ||
  typeof config.appOrigin !== "string" ||
  !("apiOrigin" in config) ||
  typeof config.apiOrigin !== "string" ||
  !("catalogueBaseDomain" in config) ||
  typeof config.catalogueBaseDomain !== "string"
) {
  throw new Error(
    "Pages requires the app origins and catalogue domain in build-config.json",
  );
}
const csp = appContentSecurityPolicy(
  config.appOrigin,
  config.apiOrigin,
  config.catalogueBaseDomain,
);

const assets = readdirSync(directory, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && hasAppAssetHash(entry.name))
  .map(
    (entry) =>
      `/${relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/")}`,
  )
  .sort();
const jsonHeaders = [
  "  ! Cache-Control",
  "  Cache-Control: no-store",
  "  Content-Type: application/json",
].join("\n");
const rules = [
  [
    "/*",
    `  Content-Security-Policy: ${csp}`,
    "  X-Content-Type-Options: nosniff",
    "  Cache-Control: no-cache",
  ].join("\n"),
  `/_health\n${jsonHeaders}`,
  `/_config\n${jsonHeaders}`,
  ...assets.map(
    (path) =>
      `${path}\n  ! Cache-Control\n  Cache-Control: ${IMMUTABLE_CACHE_CONTROL}`,
  ),
];
const ruleLimit = 100;
if (rules.length > ruleLimit) {
  throw new Error(
    `Cloudflare Pages allows ${ruleLimit} _headers rules, but this build needs ${rules.length}`,
  );
}
writeFileSync(join(directory, "build-config.json"), configurationJson);
writeFileSync(join(directory, "_config"), configurationJson);
writeFileSync(join(directory, "_health"), '{"status":"ok"}\n');
writeFileSync(join(directory, "404.html"), "");
writeFileSync(join(directory, "_headers"), `${rules.join("\n")}\n`);
