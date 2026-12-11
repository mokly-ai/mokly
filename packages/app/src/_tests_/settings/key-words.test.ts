import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApiKey } from "../../api/types";
import {
  activeKeys,
  endsLine,
  projectsLine,
  usedLine,
} from "../../settings/panes/key-words";

/**
 * The lines of a credential's row beside its name, read from one fixed day.
 * Each instant is noon UTC, so the calendar day is the same in every time
 * zone a test machine sits in.
 */
const now = new Date("2026-12-11T12:00:00Z");

/** One key as the API lists it, with each field the test sets. */
function key(over: Partial<ApiKey>): ApiKey {
  return {
    id: "01994f10-0000-7000-8000-0000000000a1",
    owner: { kind: "personal", userId: "01994f10-0000-7000-8000-000000000011" },
    name: "Release script",
    prefix: "mkc_9a41c07f",
    scopes: ["publish"],
    projectIds: null,
    expiresAt: null,
    createdAt: "2026-09-01T12:00:00Z",
    lastUsedAt: null,
    revokedAt: null,
    ...over,
  };
}

test("a key says how long it lasts, with the year of another year", () => {
  assert.equal(endsLine(null, now), "Never expires");
  assert.equal(endsLine("2026-12-11T12:00:00Z", now), "Expires today");
  assert.equal(endsLine("2026-12-13T12:00:00Z", now), "Expires 13 Dec");
  assert.equal(endsLine("2027-12-11T12:00:00Z", now), "Expires 11 Dec 2027");
});

test("a credential says when it was last used, or that it has not been", () => {
  assert.equal(usedLine(null, now), "Not used yet");
  assert.equal(usedLine("2026-12-11T12:00:00Z", now), "Last used today");
  assert.equal(usedLine("2026-09-15T12:00:00Z", now), "Last used 15 Sep");
  assert.equal(usedLine("2025-09-15T12:00:00Z", now), "Last used 15 Sep 2025");
});

test("only keys that still work are active, in the order listed", () => {
  const listed = [
    key({ name: "Working" }),
    key({ name: "Revoked", revokedAt: "2026-12-01T12:00:00Z" }),
    key({ name: "Ended", expiresAt: "2026-12-10T12:00:00Z" }),
    key({ name: "Ending", expiresAt: "2026-12-12T12:00:00Z" }),
  ];
  assert.deepEqual(
    activeKeys(listed, now).map((one) => one.name),
    ["Working", "Ending"],
  );
});

test("a personal key names the projects it is limited to", () => {
  const names = new Map([
    ["p1", "Website"],
    ["p2", "Docs"],
  ]);
  assert.equal(projectsLine(null, names), undefined);
  assert.equal(projectsLine(["p1"], names), "Website only");
  assert.equal(projectsLine(["p1", "p2"], names), "Website, Docs only");
  assert.equal(
    projectsLine(["p1", "gone"], names),
    "Website and 1 other project only",
  );
  assert.equal(projectsLine(["gone", "away"], names), "2 projects only");
  assert.equal(projectsLine([], names), "No projects");
});
