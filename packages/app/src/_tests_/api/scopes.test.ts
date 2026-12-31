import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import {
  accessLines,
  areas,
  everyScope,
  levelChoices,
  levelWords,
} from "../../api/scopes";
import type { Area } from "../../api/scopes";
import { accessChoice, accessLevelsOf } from "../../settings/panes/key-access";
import { personalKey, projectKey } from "../../settings/panes/key-kinds";
import { repositoryRoot } from "../root";

/**
 * What a credential holds, in the words of `scopes.md`: one line for each
 * area it reaches, never a scope's name, and the choices a create form
 * offers for each area.
 */

/** The scope list of the API, in its own order. */
function apiScopes(): unknown {
  const document: unknown = JSON.parse(
    readFileSync(resolve(repositoryRoot, "docs/api/openapi.json"), "utf8"),
  );
  const path = ["components", "schemas", "ApiKey", "properties", "scopes"];
  let node: unknown = document;
  for (const key of [...path, "items", "enum"]) {
    assert.ok(typeof node === "object" && node !== null, key);
    node = Object.fromEntries(Object.entries(node))[key];
  }
  return node;
}

/** The area one scope belongs to. */
function areaOf(scope: string): Area {
  const area = areas.find((one) => one.read === scope || one.write === scope);
  assert.ok(area, scope);
  return area;
}

test("the areas name every scope of the API, in the order of the scope list", () => {
  assert.deepEqual([...everyScope], apiScopes());
});

test("a credential reads one line for each area it reaches", () => {
  assert.deepEqual(accessLines(["publish"]), ["Publications: publish"]);
  assert.deepEqual(
    accessLines(["publications:read", "publish", "builds:read"]),
    ["Publications: read and publish", "Builds: read"],
  );
  assert.deepEqual(accessLines(["account:write", "projects:read"]), [
    "Account: write",
    "Projects: read",
  ]);
  assert.deepEqual(accessLines([...everyScope]), [
    "Everything you can do in Mokly",
  ]);
  const cli = everyScope.filter((scope) => scope !== "keys:write");
  assert.equal(accessLines(cli).length, 12);
  assert.equal(accessLines(cli).at(-3), "API keys: read");
  assert.equal(accessLines(cli).at(-2), "Agents: read and write");
  assert.equal(accessLines(cli).at(-1), "Threads: read and write");
});

test("a project key names its one project in the area of projects", () => {
  assert.deepEqual(
    projectKey.areas.map((area) => area.label),
    ["Project", "Publications", "Builds"],
  );
  assert.deepEqual(
    accessLines(["projects:read", "publish"], projectKey.areas),
    ["Project: read", "Publications: publish"],
  );
});

test("a form offers the levels its kind may hold, and publishing alone", () => {
  const project = (scope: string) =>
    levelChoices(areaOf(scope), projectKey.allowed).map((level) =>
      levelWords(areaOf(scope), level),
    );
  assert.deepEqual(project("publish"), [
    "No access",
    "Read",
    "Publish",
    "Read and publish",
  ]);
  assert.deepEqual(project("builds:write"), [
    "No access",
    "Read",
    "Read and write",
  ]);
  assert.deepEqual(project("projects:read"), ["No access", "Read"]);
  assert.deepEqual(project("agents:write"), ["No access"]);
  assert.deepEqual(levelChoices(areaOf("agents:write"), personalKey.allowed), [
    "none",
    "read",
    "both",
  ]);
  // A key never makes keys, so a personal key reads API keys at most.
  assert.deepEqual(levelChoices(areaOf("keys:write"), personalKey.allowed), [
    "none",
    "read",
  ]);
});

test("the threads choice shows and keeps what the agents choice includes", () => {
  const threads = areaOf("threads:write");
  for (const [held, level, choices] of [
    [["projects:read"], "none", ["none", "read", "both"]],
    [["agents:read"], "read", ["read", "both"]],
    [["agents:read", "threads:write"], "both", ["read", "both"]],
    [["agents:read", "agents:write"], "both", ["both"]],
  ] as const)
    assert.deepEqual(
      accessChoice(personalKey, accessLevelsOf(personalKey, held), threads),
      { level, choices },
      held.join(" "),
    );
});

test("an older app that names only the agent scopes reads its threads too", () => {
  assert.deepEqual(accessLines(["agents:read", "agents:write"]), [
    "Agents: read and write",
    "Threads: read and write",
  ]);
  const older = everyScope.filter((scope) => !scope.startsWith("threads:"));
  assert.deepEqual(accessLines(older), ["Everything you can do in Mokly"]);
});
