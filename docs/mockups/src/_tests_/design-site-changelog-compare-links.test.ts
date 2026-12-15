import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "parse5";
import { createElement } from "react";

import { ChangelogEarlier } from "../screens/design/site/parts/changelog-earlier";
import { ChangelogRelease } from "../screens/design/site/parts/changelog-release";
import type { Release } from "../screens/design/site/parts/release";

import { only } from "./design-site-changelog-helpers";
import {
  attribute,
  byClass,
  label,
  type Element,
} from "./design-site-test-helpers";
import { wrapperMarkup } from "./wrapper-markup";

const plain: Release = {
  date: "2026-07-20",
  groups: [{ kind: "features", notes: ["Add a flag."] }],
  version: "0.1.0",
};
const linked: Release = {
  compare: "https://github.com/mokly-ai/mokly/compare/v0.1.0...v0.2.0",
  date: "2026-08-01",
  groups: [{ kind: "fixes", notes: ["Fix the flag."] }],
  version: "0.2.0",
};
const context = { viewport: "desktop", colorScheme: "light" } as const;

function fullFrame(release: Release): Element {
  const markup = wrapperMarkup(
    createElement(ChangelogRelease, {
      latest: false,
      release,
      selected: false,
    }),
    context,
  );
  return only(byClass(parse(markup), "site-release"), "full release frame");
}

test("plain release headings omit details in both frame layouts", () => {
  const markup = wrapperMarkup(
    createElement(ChangelogEarlier, { releases: [plain] }),
    context,
  );
  const compact = only(
    byClass(parse(markup), "site-release--compact"),
    "compact release frame",
  );
  assert.deepEqual(byClass(fullFrame(plain), "site-release-links"), []);
  assert.deepEqual(byClass(compact, "site-release-links"), []);
});

test("both frames link release details and only the full frame shows the range", () => {
  const markup = wrapperMarkup(
    createElement(ChangelogEarlier, { releases: [linked] }),
    context,
  );
  const compact = only(
    byClass(parse(markup), "site-release--compact"),
    "compact release frame",
  );
  const full = fullFrame(linked);
  for (const frame of [full, compact]) {
    const link = only(
      byClass(frame, "site-release-link"),
      "release details link",
    );
    assert.equal(label(link), "Read release details ↗");
    assert.equal(
      attribute(link, "href"),
      "https://github.com/mokly-ai/mokly/compare/v0.1.0...v0.2.0",
    );
  }
  assert.deepEqual(byClass(full, "site-release-compare").map(label), [
    "v0.1.0...v0.2.0",
  ]);
  assert.deepEqual(byClass(compact, "site-release-compare"), []);
});
