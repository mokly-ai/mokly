import assert from "node:assert/strict";

import { nativeTarget, THIRD_PARTY_NOTICES } from "./targets.mjs";

const METADATA = ["package.json", "LICENSE", "README.md"];
const PRELOADS = [
  "dist/sidecar/base-preload.cjs",
  "dist/sidecar/postcss-preload.cjs",
  "dist/sidecar/preload-record.cjs",
];
export function validateNativeReport(report, name) {
  const { executable, hasThirdPartyNotices } = nativeTarget(name);
  const required = [...METADATA, `bin/${executable}`];
  if (hasThirdPartyNotices) required.push(THIRD_PARTY_NOTICES);
  assert.deepEqual(
    report.files.map(({ path }) => path).sort(),
    required.sort(),
    `${name} must contain exactly ${required.join(", ")}`,
  );
  assert.ok(
    report.files.every(({ size }) => Number.isSafeInteger(size) && size > 0),
  );
}

/** The UI package: its package stylesheet, its metadata, and `dist` only. */
export function validateUiReport(report) {
  const files = report.files.map(({ path }) => path);
  for (const file of [...METADATA, "CHANGELOG.md", "dist/styles.css"])
    assert.ok(files.includes(file), `UI package is missing ${file}`);
  for (const file of files)
    assert.ok(
      METADATA.includes(file) ||
        file === "CHANGELOG.md" ||
        file.startsWith("dist/"),
      `UI package contains non-allowlisted path ${file}`,
    );
}

/** The model package: its root entry, declarations, metadata, and `dist` only. */
export function validateModelReport(report) {
  validateCodePackageReport(report, "model", ["index"]);
}

/** The frame package: both entries, declarations, metadata, and `dist` only. */
export function validateFrameReport(report) {
  validateCodePackageReport(report, "frame", ["index", "internal"]);
}

function validateCodePackageReport(report, label, entries) {
  const files = report.files.map(({ path }) => path);
  for (const file of [
    ...METADATA,
    "CHANGELOG.md",
    ...entries.flatMap((entry) => [`dist/${entry}.js`, `dist/${entry}.d.ts`]),
  ])
    assert.ok(files.includes(file), `${label} package is missing ${file}`);
  for (const file of files)
    assert.ok(
      METADATA.includes(file) ||
        file === "CHANGELOG.md" ||
        file.startsWith("dist/"),
      `${label} package contains non-allowlisted path ${file}`,
    );
}

export function validateCliReport(report) {
  const files = report.files.map(({ path }) => path);
  for (const file of [
    ...METADATA,
    "CHANGELOG.md",
    "config.schema.json",
    "bin/mokly.mjs",
    "dist/index.js",
    "dist/index.d.ts",
    "dist/sidecar.js",
    "dist/sidecar/postcss-worker.js",
    "dist/sidecar/base-preload-loader.js",
    "dist/sidecar/preload-record-loader.js",
    ...PRELOADS,
    "dist/runtime.mjs",
    "dist/shim.mjs",
    "dist/execution.mjs",
    "dist/version.mjs",
    "dist/platform.mjs",
    "docs/protocol/mokly-package.md",
    "docs/protocol/mokly-upload-exchange.md",
    "docs/protocol/fixtures/upload-plan-v1.json",
    "docs/protocol/fixtures/export-ownership-v3.json",
    "docs/guides/start/install.md",
  ])
    assert.ok(files.includes(file), `CLI package is missing ${file}`);
  for (const file of files) {
    assert.ok(
      !file.startsWith("docs/protocol/cloud/"),
      `CLI contains cloud documentation: ${file}`,
    );
    assert.ok(
      METADATA.includes(file) ||
        file === "CHANGELOG.md" ||
        file === "config.schema.json" ||
        file === "bin/mokly.mjs" ||
        PRELOADS.includes(file) ||
        /^dist\/.+\.(?:js|mjs|ts)$/.test(file) ||
        /^docs\/(?:guides|protocol)\/.+/.test(file),
      `CLI contains non-allowlisted path ${file}`,
    );
  }
}
