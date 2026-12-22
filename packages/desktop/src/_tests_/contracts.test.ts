import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { appContentSecurityPolicy } from "../../../app/scripts/app-headers.mjs";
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

test("the shell adds loopback to exactly five directives of the web app's policy", () => {
  const config = {
    apiOrigin: "https://api.mokly.example",
    appOrigin: "https://mokly.example",
    catalogueBaseDomain: "catalogue.example",
    revision: "a".repeat(40),
  };
  const appPolicy = appContentSecurityPolicy(
    config.appOrigin,
    config.apiOrigin,
    config.catalogueBaseDomain,
  );
  const loopbackDirectives = [
    "frame-src",
    "connect-src",
    "img-src",
    "font-src",
    "style-src",
  ];
  const expected = appPolicy
    .split("; ")
    .map((directive) =>
      loopbackDirectives.includes(directive.split(" ")[0])
        ? directive + " http://127.0.0.1:*"
        : directive,
    )
    .join("; ");
  assert.equal(
    contentSecurityPolicy(config, "https://*.catalogue.example"),
    expected,
  );
});
