import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, render } from "@testing-library/react";
import { createElement } from "react";

import type { Configuration } from "../../api/types";
import {
  ConfigurationProvider,
  useAgentMessagesPaused,
  useConfiguration,
  useReportPause,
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

/**
 * One page load whose reads the test answers one at a time, and whether agent
 * messages are paused, as every surface of the page reads it.
 */
function pausedPage() {
  const tab = agentSchedule();
  const schedule = { ...tab.schedule, now: () => 0 };
  const reads: PromiseWithResolvers<Configuration>[] = [];
  const readAnswer = () => {
    const read = Promise.withResolvers<Configuration>();
    reads.push(read);
    return read.promise;
  };
  const page = {
    paused: false,
    report: () => undefined as void,
    answer: undefined as Answer | undefined,
  };
  function Fact() {
    page.paused = useAgentMessagesPaused();
    page.report = useReportPause();
    return null;
  }
  function Surface() {
    page.answer = useConfiguration();
    return null;
  }
  const drawn = (surface: boolean) =>
    createElement(ConfigurationProvider, {
      readAnswer,
      schedule,
      children: [
        createElement(Fact, { key: "fact" }),
        surface && createElement(Surface, { key: "surface" }),
      ],
    });
  const view = render(drawn(false));
  const step = async (change: () => void) => {
    await act(async () => {
      change();
      await setImmediate();
    });
    return page.paused;
  };
  return {
    /** The API refuses a send as paused. */
    refuse: () => step(() => page.report()),
    /** The one read that runs gets its answer, or fails without one. */
    land: (answer?: Configuration) =>
      step(() => {
        assert.equal(reads.length, 1, "one read runs");
        const read = reads.shift();
        if (answer) read?.resolve(answer);
        else read?.reject(new Error("unavailable"));
      }),
    readAgain: () => step(() => tab.tick(configurationRefreshMs)),
    /** A surface that reads the answer again after a failed read mounts. */
    mount: () => step(() => view.rerender(drawn(true))),
    /** The answer that this surface reads. */
    answer: () => page.answer,
  };
}

test("a refused send pauses agent messages through a failed read and an older answer, until a read that started after the refusal says that they are on", async () => {
  const page = pausedPage();
  assert.equal(await page.land(first), false);
  await page.mount();
  const answer = page.answer();
  assert.deepEqual(answer, { status: "ready", value: first });
  assert.equal(await page.refuse(), true, "refused");
  assert.equal(await page.land(), true, "a failed read");
  // The next read starts, and then another send is refused.
  await page.readAgain();
  await page.refuse();
  assert.equal(await page.land(first), true, "an older answer");
  assert.equal(await page.land({ ...first }), false, "a newer answer");
  assert.equal(page.answer(), answer, "the same facts keep the held answer");
});

test("a refused send pauses agent messages also where no read succeeded yet, and a second failed first read leaves them paused", async () => {
  const page = pausedPage();
  assert.equal(await page.land(), false);
  assert.equal(await page.refuse(), true, "refused");
  assert.equal(await page.land(), true, "a failed refresh");
  await page.mount();
  assert.equal(await page.land(), true, "a failed read on mount");
  await page.readAgain();
  assert.equal(await page.land(noticed), true, "an answer that says paused");
  await page.readAgain();
  assert.equal(await page.land(first), false, "a newer answer");
});
