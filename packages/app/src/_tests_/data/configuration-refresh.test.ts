import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { createElement } from "react";

import type { Configuration } from "../../api/types";
import {
  ConfigurationProvider,
  useConfiguration,
} from "../../data/configuration-provider";
import { configurationRefreshMs } from "../../data/configuration-refresh";

import { agentRequests, agentSchedule, configuration } from "./agent-fixtures";

/*
 * An open tab reads the configuration answer again, so it learns of a new
 * notice or a changed switch without a reload: at a slow interval while it
 * is visible, and when it becomes visible after its answer got old. A read
 * again never turns a settled answer back into a pending one, and a failed
 * one changes nothing.
 */

const unavailable = () =>
  Response.json(
    {
      error: {
        code: "unavailable",
        reason: "unavailable",
        message: "Try again shortly.",
        request_id: "configuration",
      },
    },
    { status: 503 },
  );

type Answer = ReturnType<typeof useConfiguration>;

/** One page load on a tab double and a clock double, and each answer it saw. */
function openTab(t: TestContext, ...answers: Response[]) {
  const requests = agentRequests(t, ...answers);
  const tab = agentSchedule();
  let clock = 0;
  const seen: Answer[] = [];
  function Surface() {
    seen.push(useConfiguration());
    return null;
  }
  render(
    createElement(ConfigurationProvider, {
      schedule: { ...tab.schedule, now: () => clock },
      children: createElement(Surface),
    }),
  );
  return {
    requests,
    seen,
    tab,
    advance(ms: number) {
      clock += ms;
    },
    last: () => seen[seen.length - 1],
  };
}

const first = configuration();
const noticed: Configuration = configuration({
  google: true,
  notice: {
    id: "slow-builds",
    text: "Builds are slow today.",
    color: "amber",
    dismissible: true,
  },
  agentMessages: false,
});

test("a visible tab reads the answer again at the slow interval, and a new notice and switch replace the old answer without a wait", async (t) => {
  const page = openTab(t, Response.json(first), Response.json(noticed));
  await act(async () => undefined);
  assert.deepEqual(page.last(), { status: "ready", value: first });
  assert.deepEqual(page.tab.intervals(), [configurationRefreshMs]);

  page.advance(configurationRefreshMs);
  await act(async () => page.tab.tick(configurationRefreshMs));
  await act(async () => undefined);
  assert.deepEqual(page.last(), { status: "ready", value: noticed });
  assert.equal(page.requests.length, 2);
  assert.ok(
    page.seen.every(
      (answer, index) => index === 0 || answer.status !== "loading",
    ),
    "a settled answer never turns back into a pending one",
  );
});

test("a hidden tab reads nothing at the interval, and reads at once when it becomes visible after its answer got old", async (t) => {
  const page = openTab(t, Response.json(first), Response.json(noticed));
  await act(async () => undefined);
  await act(async () => page.tab.show(false));
  page.advance(configurationRefreshMs);
  await act(async () => page.tab.tick(configurationRefreshMs));
  assert.equal(page.requests.length, 1, "a hidden tab reads nothing");

  await act(async () => page.tab.show(true));
  await act(async () => undefined);
  assert.equal(page.requests.length, 2);
  assert.deepEqual(page.last(), { status: "ready", value: noticed });
});

test("a tab that becomes visible with a recent answer reads nothing", async (t) => {
  const page = openTab(t, Response.json(first));
  await act(async () => undefined);
  await act(async () => page.tab.show(false));
  page.advance(configurationRefreshMs - 1);
  await act(async () => page.tab.show(true));
  assert.equal(page.requests.length, 1);
});

test("a failed read again keeps the answer that the page has, notice and switches included", async (t) => {
  const page = openTab(t, Response.json(noticed), unavailable());
  await act(async () => undefined);
  const before = page.seen.length;
  page.advance(configurationRefreshMs);
  await act(async () => page.tab.tick(configurationRefreshMs));
  await act(async () => undefined);
  assert.equal(page.requests.length, 2);
  assert.deepEqual(page.last(), { status: "ready", value: noticed });
  assert.equal(page.seen.length, before, "the failed read draws nothing new");
});

test("a read again that says the same keeps the page's answer as it is", async (t) => {
  const page = openTab(t, Response.json(first), Response.json(first));
  await act(async () => undefined);
  const before = page.seen.length;
  page.advance(configurationRefreshMs);
  await act(async () => page.tab.tick(configurationRefreshMs));
  await act(async () => undefined);
  assert.equal(page.requests.length, 2);
  assert.equal(page.seen.length, before);
});
