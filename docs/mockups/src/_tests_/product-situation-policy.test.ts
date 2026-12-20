import assert from "node:assert/strict";
import test from "node:test";

import { situationIdentityViolations } from "./product-situation-policy";
import { productSituations } from "./product-situations";

const owner = {
  path: "settings/workspace/slug",
  family: "settings",
  screen: "workspace",
  name: "slug",
} as const;
const child = {
  ...owner,
  path: "settings/workspace/slug/conflict",
  name: "conflict",
  parent: owner.path,
};

test("situation identities match canonical screens and declared parents", () => {
  assert.deepEqual(situationIdentityViolations(productSituations), []);
  assert.deepEqual(situationIdentityViolations([owner, child]), []);
});

for (const [name, fixtures, prefix] of [
  [
    "another family",
    [{ ...owner, path: "account/workspace/slug" }],
    "situation stays under its owning screen",
  ],
  [
    "another screen",
    [{ ...owner, path: "settings/project/slug" }],
    "situation stays under its owning screen",
  ],
  [
    "unknown screen",
    [{ ...owner, screen: "unknown", path: "settings/unknown/slug" }],
    "situation names a known screen",
  ],
  [
    "leaf differs from its name",
    [{ ...owner, path: "settings/workspace/other" }],
    "situation path matches its screen or parent",
  ],
  [
    "missing parent",
    [{ ...child, parent: "settings/workspace/missing" }],
    "situation needs a parent with the same owner",
  ],
  [
    "parent from another screen",
    [
      owner,
      {
        ...child,
        screen: "project",
        path: "settings/project/slug/conflict",
      },
    ],
    "situation needs a parent with the same owner",
  ],
  [
    "child outside its parent",
    [owner, { ...child, path: "settings/workspace/conflict" }],
    "situation path matches its screen or parent",
  ],
  ["duplicate path", [owner, owner], "duplicate situation path"],
] as const)
  test("situation identities reject " + name, () => {
    assert.ok(
      situationIdentityViolations(fixtures).some((problem) =>
        problem.startsWith(prefix),
      ),
      name,
    );
  });

test("the documented recovery sibling preserves logical slug ownership", () => {
  const recovery = productSituations.find(
    (situation) => situation.path === "settings/workspace/slug-recovery",
  );
  assert.ok(recovery);
  assert.deepEqual(situationIdentityViolations([owner, recovery]), []);
  assert.ok(
    situationIdentityViolations([owner, { ...recovery, name: "other" }]).some(
      (problem) => problem.startsWith("situation path matches"),
    ),
  );
});
