import "../../dom";

import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import { agentMessage } from "../../data/agent-fixtures";

import { failedTurn, reader } from "./failed-turn-fixture";
import { refused } from "./own-session";
import { branchesTab, ownSession } from "./two-branches-fixture";

/** The messages of the failed turn, which a Try again sends. */
export const [first, second] = [
  "Change the hero button",
  "Also update the footer",
] as const;

/**
 * The failed turn of the session Hero, in which a later turn runs, and a press
 * of Stop, which Mokly refuses for `stopFails` or never answers. `others` are
 * older sessions of the same branch.
 */
export async function drawnStop(
  t: TestContext,
  stopFails?: ApiReason | "no answer",
  ...others: ReturnType<typeof ownSession>[]
) {
  const hero = ownSession("Hero", failedTurn("agent_failed"));
  hero.session = { ...hero.session, activity: "running" };
  let [stops, cut] = [0, Infinity];
  const routes: Middleware = {
    onRequest({ schemaPath, params }) {
      if (schemaPath.endsWith("/events") && cut < Infinity)
        return Number(params.query?.["after"] ?? 0) >= cut
          ? refused("unavailable")
          : Response.json({
              items: hero.events.slice(0, cut),
              nextCursor: String(cut),
            });
      if (!schemaPath.endsWith("/stop")) return undefined;
      stops += 1;
      if (stopFails === "no answer") return new Promise<Response>(() => {});
      return stopFails ? refused(stopFails) : Response.json({});
    },
  };
  api.use(routes);
  t.after(() => api.eject(routes));
  const page = await branchesTab(t, {
    one: [hero, ...others],
    two: [ownSession("Away")],
  });
  return {
    page,
    /** A Stop in another window, which the next read of the log finds. */
    stopElsewhere: ({ events } = hero) => {
      events.push({
        kind: "stop",
        sequence: events.length + 1,
        createdAt: "2026-12-09T12:01:00Z",
        actor: reader,
      });
    },
    /** A message from another window, which the next read of the log finds. */
    sendElsewhere: (body: string) => {
      const event = { ...agentMessage(hero.events.length + 1), body };
      hero.events.push(event);
    },
    /** A call of the answer ends each later read of the log at this length, and its next page fails. */
    cutLog:
      (length = hero.events.length) =>
      () => {
        cut = length;
      },
    stop: () =>
      act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Stop" }));
        await setImmediate();
      }),
    state: () => ({ send: page.shown().send, sent: page.sent, stops }),
  };
}
