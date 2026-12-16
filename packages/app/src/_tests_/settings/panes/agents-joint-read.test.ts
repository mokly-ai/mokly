import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { cleanup, fireEvent, screen } from "@testing-library/react";

import {
  drawPane,
  failed,
  held,
  paneRoutes,
  settle,
} from "./favourites-fixture";

/*
 * The member's own Agents pane where the deployment runs branch sandboxes:
 * it reads its logins, the favourites and the model list together, with
 * one wait and one failed read, and a deployment without the key that seals
 * logins still shows the Favourites section under its notice.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

test("the pane waits for the model list after its logins and favourites answer, then shows the logins and the section at once", async (t) => {
  t.after(cleanup);
  const models = held();
  paneRoutes(t, { models: models.answer });
  await drawPane();
  assert.ok(screen.getByText("Loading agents…"));
  assert.equal(
    screen.queryAllByRole("button", { name: "Connect Claude" }).length,
    0,
  );
  assert.equal(
    screen.queryAllByRole("button", { name: "Add a favourite" }).length,
    0,
  );
  await settle(() =>
    models.end(
      Response.json({
        models: [],
        defaultChoice: {
          agent: "claude",
          model: "claude-opus-5-5",
          effort: "high",
        },
      }),
    ),
  );
  assert.equal(screen.queryAllByText("Loading agents…").length, 0);
  assert.ok(screen.getByRole("button", { name: "Connect Claude" }));
  assert.ok(screen.getByRole("button", { name: "Add a favourite" }));
});

test("a failed read of the favourites fails the whole pane, and Try again reads all three again", async (t) => {
  t.after(cleanup);
  let favourites = 0;
  const { reads } = paneRoutes(t, {
    favourites: () =>
      ++favourites === 1
        ? failed("unavailable")
        : Response.json({ favourites: [] }),
  });
  await drawPane();
  assert.ok(screen.getByText("Agents couldn’t load"));
  assert.equal(
    screen.queryAllByRole("button", { name: "Connect Claude" }).length,
    0,
  );
  reads.length = 0;
  await settle(() =>
    fireEvent.click(screen.getByRole("button", { name: "Try again" })),
  );
  assert.deepEqual([...reads].sort(), [
    "/v1/account/agent-favourites",
    "/v1/account/agent-logins",
    "/v1/agent-models",
  ]);
  assert.ok(screen.getByRole("button", { name: "Add a favourite" }));
});

test("without the login key the pane says that logins open soon, and the Favourites section stands under the notice", async (t) => {
  t.after(cleanup);
  paneRoutes(t, { logins: () => failed("operation-unavailable") });
  await drawPane();
  assert.ok(screen.getByText("Logins open soon."));
  assert.equal(screen.queryAllByText("Agents couldn’t load").length, 0);
  assert.ok(screen.getByRole("button", { name: "Add a favourite" }));
});
