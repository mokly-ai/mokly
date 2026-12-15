import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { contentSecurityPolicy } from "../config.js";
import { DESKTOP_ORIGIN } from "../origin.js";
import { SITE_FIRST_SEGMENTS } from "../site-segments.js";

// Cross-source integration contracts deliberately read their real owners.
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");
test("the shell uses the domain's generated site segments and domain-owned origin", () => {
  assert.deepEqual(
    SITE_FIRST_SEGMENTS,
    JSON.parse(
      source("../../../../crates/mkc-domain/data/site-first-segments.json"),
    ),
  );
  assert.equal(
    DESKTOP_ORIGIN,
    JSON.parse(source("../../../../fixtures/desktop-origin.json")).origin,
  );
});

test("the production policy stays byte-identical to the app server's policy", () => {
  const appServer = source("../../../app/scripts/app-server.mjs");
  const policy = appServer.slice(
    appServer.indexOf("const catalogueSource"),
    appServer.indexOf("const types"),
  );
  const config = {
    apiOrigin: "https://api.mokly.example",
    appOrigin: "https://mokly.example",
    catalogueBaseDomain: "catalogue.example",
    revision: "a".repeat(40),
  };
  const actual = runInNewContext(policy + "contentSecurityPolicy", { config });
  assert.equal(
    contentSecurityPolicy(config, "https://*.catalogue.example"),
    actual,
  );
});
