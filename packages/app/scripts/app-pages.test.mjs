import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const pagesScript = join(import.meta.dirname, "app-pages.mjs");
const configurationJson = `${JSON.stringify({
  apiOrigin: "https://api.example.com",
  appOrigin: "https://example.com",
  catalogueBaseDomain: "catalogues.example",
  revision: "a".repeat(40),
})}\n`;
const contentSecurityPolicy =
  "default-src 'self'; " +
  "frame-src 'self' https://example.com https://api.example.com https://*.catalogues.example; " +
  "connect-src 'self' https://example.com https://api.example.com wss://api.example.com https://*.catalogues.example; " +
  "img-src 'self' data: https://*.catalogues.example; " +
  "font-src 'self' https://*.catalogues.example; " +
  "style-src 'self' 'unsafe-inline' https://*.catalogues.example; " +
  "frame-ancestors 'none'";
const immutableRule = [
  "  ! Cache-Control",
  "  Cache-Control: public, max-age=31536000, immutable",
];

/** An export with a document, an unhashed file and the given files. */
function exportFixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "app-pages-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, "dist");
  for (const path of ["index.html", "favicon.ico", ...files]) {
    mkdirSync(join(directory, path, ".."), { recursive: true });
    writeFileSync(join(directory, path), path);
  }
  const configurationPath = join(root, "build-config.json");
  writeFileSync(configurationPath, configurationJson);
  return { directory, configurationPath };
}

function buildPages({ directory, configurationPath }) {
  return spawnSync(
    process.execPath,
    [pagesScript, directory, configurationPath],
    { encoding: "utf8" },
  );
}

function assertBuilt(site) {
  const result = buildPages(site);
  assert.equal(result.status, 0, result.stderr);
}

const headerLines = (directory) =>
  readFileSync(join(directory, "_headers"), "utf8").split("\n");

test("writes the fixed rules, then one detached immutable rule per hashed file", (t) => {
  const site = exportFixture(t, [
    "_expo/static/js/web/entry-0123456789abcdef0123.js",
    "assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png",
    "assets/logo.0123456789abcdef.png",
    "assets/plain@2x.png",
    "assets/short.0123456789.png",
  ]);

  assertBuilt(site);

  assert.deepEqual(headerLines(site.directory), [
    "/*",
    `  Content-Security-Policy: ${contentSecurityPolicy}`,
    "  X-Content-Type-Options: nosniff",
    "  Cache-Control: no-cache",
    "/_health",
    "  ! Cache-Control",
    "  Cache-Control: no-store",
    "  Content-Type: application/json",
    "/_config",
    "  ! Cache-Control",
    "  Cache-Control: no-store",
    "  Content-Type: application/json",
    "/_expo/static/js/web/entry-0123456789abcdef0123.js",
    ...immutableRule,
    "/assets/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png",
    ...immutableRule,
    "/assets/logo.0123456789abcdef.png",
    ...immutableRule,
    "",
  ]);
  const written = (path) => readFileSync(join(site.directory, path), "utf8");
  assert.equal(written("_health"), '{"status":"ok"}\n');
  assert.equal(written("_config"), configurationJson);
  assert.equal(written("build-config.json"), configurationJson);
  assert.equal(written("404.html"), "");
  assert.equal(written("index.html"), "index.html");
});

test("accepts 100 header rules and rejects 101 without writing", (t) => {
  const hashed = Array.from(
    { length: 97 },
    (_, index) => `asset-${index.toString(16).padStart(16, "0")}.js`,
  );
  const site = exportFixture(t, hashed);
  assertBuilt(site);
  const accepted = headerLines(site.directory);
  assert.equal(accepted.filter((line) => line.startsWith("/")).length, 100);

  writeFileSync(join(site.directory, "extra-ffffffffffffffff.js"), "");
  const rejected = buildPages(site);

  assert.notEqual(rejected.status, 0);
  assert.match(
    rejected.stderr,
    /The _headers file allows 100 rules, but this build needs 101: 98 hashed files and 3 fixed rules/,
  );
  assert.deepEqual(headerLines(site.directory), accepted);
});
