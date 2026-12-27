import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import type { Billing } from "../../api/types";
import {
  readUntilTeam,
  useFocusReads,
} from "../../settings/panes/billing-watch";
import { emptyAgentPool } from "../agent-pool-fixture";
import { shellPage, withWindowAsync } from "../page-window";

// React runs effects inside `act` only in an act environment.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function read(plan: Billing["plan"]): Billing {
  return {
    plan,
    seats: [],
    subscription: null,
    agentPool: emptyAgentPool(plan, 0),
    manageable: true,
    checkoutAvailable: plan === "free",
  };
}

/** Let every settled read and its follow-up steps run. */
async function settle() {
  for (let step = 0; step < 10; step += 1) {
    await new Promise((done) => setImmediate(done));
  }
}

/**
 * The Billing pane's focus reads, rendered by React DOM in this Node process
 * in the desktop app's window, with a fake clock. Each read answers the next
 * plan of `plans`, rejects when that plan is `"fail"`, or answers only at
 * `answerStalled` when it is `"stall"`. The log records each read, each accepted
 * plan and each reload, in order.
 */
function pane(
  t: TestContext,
  plans: readonly (Billing["plan"] | "fail" | "stall")[],
) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const log: string[] = [];
  const focus = new Set<() => void>();
  const page = Object.assign(new EventTarget(), {
    location: shellPage(),
    addEventListener: (type: string, listener: () => void) =>
      type === "focus" && focus.add(listener),
    removeEventListener: (type: string, listener: () => void) =>
      focus.delete(listener),
    // React DOM reads these two of the page while it commits.
    event: undefined,
    HTMLIFrameElement: class {},
  });
  const fragment = Object.assign(new EventTarget(), {
    nodeType: 11,
    nodeName: "#document-fragment",
    ownerDocument: new EventTarget(),
    textContent: "",
    firstChild: null,
  });
  let reads = 0;
  const stalled = Promise.withResolvers<Billing>();
  const readPlan = () => {
    const plan = plans[Math.min(reads, plans.length - 1)];
    reads += 1;
    log.push("read");
    if (plan === "stall") return stalled.promise;
    return plan === "fail"
      ? Promise.reject(new Error("unavailable"))
      : Promise.resolve(read(plan));
  };
  let watchCheckout = () => undefined as void;
  function Pane() {
    watchCheckout = useFocusReads(
      "workspace",
      readPlan,
      (value) => void log.push("accept " + value.plan),
      () => void log.push("reload"),
    );
    return null;
  }
  const root = createRoot(fragment as unknown as DocumentFragment);
  return {
    log,
    page,
    mount: () => act(() => root.render(createElement(Pane))),
    unmount: () => act(() => root.unmount()),
    opened: () => watchCheckout(),
    focus: () => [...focus].forEach((listener) => listener()),
    reads: () => reads,
    answerStalled: (plan: Billing["plan"]) => stalled.resolve(read(plan)),
  };
}

test("a plain focus reads once", async (t) => {
  const subject = pane(t, ["free"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.focus();
    await settle();
    assert.deepEqual(subject.log, ["reload"]);
    subject.unmount();
  });
});

test("the first focus after Checkout reads until Team, then focus reads once", async (t) => {
  const subject = pane(t, ["free", "free", "team"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free"]);

    // Focus while the wait runs starts nothing else.
    subject.focus();
    await settle();
    assert.equal(subject.log.length, 2);

    t.mock.timers.tick(2_000);
    await settle();
    t.mock.timers.tick(2_000);
    await settle();
    assert.deepEqual(subject.log.slice(2), [
      "read",
      "accept free",
      "read",
      "accept team",
    ]);

    t.mock.timers.tick(2_000);
    await settle();
    assert.equal(subject.reads(), 3, "no read follows Team");
    subject.focus();
    await settle();
    assert.equal(subject.log.at(-1), "reload");
    subject.unmount();
  });
});

test("the wait after Checkout ends after thirty seconds of Free", async (t) => {
  const subject = pane(t, ["free"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    for (let second = 0; second < 40; second += 2) {
      t.mock.timers.tick(2_000);
      await settle();
    }
    // One read at the start and one every two seconds up to the thirtieth.
    assert.equal(subject.reads(), 16);
    assert.ok(!subject.log.includes("reload"));
    subject.focus();
    await settle();
    assert.equal(subject.log.at(-1), "reload");
    subject.unmount();
  });
});

test("the wait after Checkout ends after thirty seconds while a read is pending", async (t) => {
  const subject = pane(t, ["free", "stall"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    t.mock.timers.tick(2_000);
    await settle();
    t.mock.timers.tick(27_999);
    await settle();
    subject.focus();
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free", "read"]);

    t.mock.timers.tick(1);
    await settle();
    subject.focus();
    await settle();
    subject.answerStalled("team");
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free", "read", "reload"]);
    subject.unmount();
  });
});

for (const { name, readMs, writtenAt, lastReads, answer } of [
  {
    name: "a pending read ends the wait at its limit",
    readMs: 40_000,
    writtenAt: Infinity,
    lastReads: [0],
    answer: false,
  },
  {
    name: "a final read after a pause finds Team",
    readMs: 700,
    writtenAt: 28_000,
    lastReads: [27_000, 29_000],
    answer: true,
  },
  {
    name: "a final read right after an earlier read finds Team",
    readMs: 600,
    writtenAt: 29_000,
    lastReads: [28_600, 29_200],
    answer: true,
  },
  {
    name: "a final read that answers Free ends the wait",
    readMs: 700,
    writtenAt: Infinity,
    lastReads: [27_000, 29_000],
    answer: false,
  },
]) {
  test(name, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
    const starts: number[] = [];
    const answers: (boolean | undefined)[] = [];
    // Each read answers the plan of the time it started.
    void readUntilTeam(
      () => {
        const start = Date.now();
        starts.push(start);
        return new Promise((done) =>
          setTimeout(
            () => done(read(start < writtenAt ? "free" : "team")),
            readMs,
          ),
        );
      },
      () => undefined,
      () => true,
    ).then((value) => void answers.push(value));
    for (let passed = 0; passed < 30_000; passed += 100) {
      t.mock.timers.tick(100);
      await settle();
    }
    assert.deepEqual(starts.slice(-2), lastReads);
    assert.deepEqual(answers, [answer]);
  });
}

test("a reply that runs before the overdue limit does not count", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  for (const late of [
    (reply: PromiseWithResolvers<Billing>) => reply.resolve(read("team")),
    (reply: PromiseWithResolvers<Billing>) =>
      reply.reject(new Error("unavailable")),
  ]) {
    t.mock.timers.setTime(0);
    const reply = Promise.withResolvers<Billing>();
    const accepted: Billing[] = [];
    const wait = readUntilTeam(
      () => reply.promise,
      (value) => void accepted.push(value),
      () => true,
    );
    // The computer slept: the clock moved on, and no timer ran yet.
    t.mock.timers.setTime(30_001);
    late(reply);
    assert.equal(await wait, false);
    assert.deepEqual(accepted, []);
  }
});

test("a pause that runs past the thirty seconds starts no read", async (t) => {
  const subject = pane(t, ["free"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    t.mock.timers.tick(30_001);
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free"]);
    subject.focus();
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free", "reload"]);
    subject.unmount();
  });
});

test("a failed read in the wait hands over to the pane's own read", async (t) => {
  const subject = pane(t, ["free", "fail"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    t.mock.timers.tick(2_000);
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free", "read", "reload"]);
    subject.unmount();
  });
});

test("leaving the pane ends the wait", async (t) => {
  const subject = pane(t, ["free"]);
  await withWindowAsync(subject.page, async () => {
    subject.mount();
    subject.opened();
    subject.focus();
    await settle();
    subject.unmount();
    t.mock.timers.tick(10_000);
    await settle();
    assert.deepEqual(subject.log, ["read", "accept free"]);
  });
});
