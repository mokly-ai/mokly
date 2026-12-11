import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { seen } from "../press-doubles";
import { failures } from "../resource-doubles";

import { screens, reset } from "./records-fixture";
import { drawAt, refusal, texts } from "./render";

test("an unknown, deleted or malformed record says it is unavailable and leads back to its list", async () => {
  reset();
  const { OperatorUserScreen, OperatorWorkspaceScreen } = await screens();
  for (const reason of ["not-found", "validation-failed"] as const) {
    failures.set("operator-user\n", refusal(reason));
    failures.set("operator-workspace\n", refusal(reason));
    const user = drawAt(
      "/admin/users/x",
      createElement(OperatorUserScreen, { userId: "x" }),
    );
    assert.ok(texts(user.html).includes("This user is unavailable"), reason);
    assert.match(user.html, new RegExp("req_operator_" + reason));
    const back = user.buttons.find(
      (button) => button.label === "Back to users",
    );
    seen.pushed.length = 0;
    back?.onPress?.();
    assert.deepEqual(seen.pushed, ["/admin/users"], reason);

    const workspace = drawAt(
      "/admin/workspaces/x",
      createElement(OperatorWorkspaceScreen, { workspaceId: "x" }),
    );
    assert.ok(
      texts(workspace.html).includes("This workspace is unavailable"),
      reason,
    );
    const toList = workspace.buttons.find(
      (button) => button.label === "Back to workspaces",
    );
    seen.pushed.length = 0;
    toList?.onPress?.();
    assert.deepEqual(seen.pushed, ["/admin/workspaces"], reason);
  }

  failures.set("operator-user\n", refusal("unavailable"));
  const failed = drawAt(
    "/admin/users/x",
    createElement(OperatorUserScreen, { userId: "x" }),
  );
  assert.ok(texts(failed.html).includes("This user couldn’t load"));
  assert.deepEqual(
    failed.buttons.map((button) => button.label),
    ["Try again"],
  );
  reset();
});

test("a record waits in its own layout with every section's heading", async () => {
  reset();
  const { OperatorUserScreen, OperatorWorkspaceScreen } = await screens();
  const user = texts(
    drawAt("/admin/users/x", createElement(OperatorUserScreen, { userId: "x" }))
      .html,
  );
  assert.ok(user.includes("Loading this user"));
  assert.ok(user.includes("Workspaces"));
  assert.ok(user.includes("Project grants"));
  const workspace = drawAt(
    "/admin/workspaces/x",
    createElement(OperatorWorkspaceScreen, { workspaceId: "x" }),
  ).html;
  assert.match(workspace, /aria-busy="true"/);
  assert.ok(texts(workspace).includes("Loading this workspace"));
  assert.ok(texts(workspace).includes("Recent publications"));
  reset();
});
