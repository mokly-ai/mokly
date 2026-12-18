import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { repositoryRoot } from "../root";

function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(`${repositoryRoot}/docs/protocol/fixtures/${name}`, "utf8"),
  );
}

function member(value: unknown, key: string): unknown {
  assert.ok(typeof value === "object" && value !== null);
  return Reflect.get(value, key);
}

export function fixtureIndex(): object {
  const index = fixture("catalogue.json");
  assert.ok(typeof index === "object" && index !== null);
  return index;
}

export function fixtureDetail(path: string): unknown {
  return member(member(fixture("entry-details.json"), "current"), path);
}

/** The historical file of one removed record, by its snapshot identity. */
export function fixtureRemovedDetail(snapshotId: string): unknown {
  return member(member(fixture("entry-details.json"), "removed"), snapshotId);
}
