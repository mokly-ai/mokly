import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import type { LiveSubscription } from "../../../data/live-client";
import type { Thread } from "../../../data/threads";
import { SessionProvider } from "../../../session/context";
import { usePaletteWork } from "../../../viewer/panels/threads-read";
import {
  ProjectThreadsScope,
  useProjectThreads,
} from "../../../viewer/threads/scope";
import type { ThreadsParts } from "../../../viewer/threads/scope";
import { apiFailure } from "../../api-responses";
import { agentSchedule } from "../../data/agent-fixtures";
import { thread } from "../../data/thread-fixtures";

/*
 * The threads of an open palette while other people change them: the viewer's
 * live list of the active ones, and the palette's own read of the archived
 * ones.
 */

const cards = thread({ id: "cards" });
const footer = thread({ id: "footer", branch: "alex/footer" });
const archivedAt = "2026-12-10T12:00:00Z";

/** An open palette over the threads that `server` holds. */
async function openPalette(t: TestContext) {
  const server = {
    threads: [cards, footer] as Thread[],
    /** How many reads of the archived threads started. */
    archivedReads: 0,
    /** Holds the answer of an archived read that has started. */
    hold: undefined as Promise<void> | undefined,
    /** Why the next archived reads fail. */
    refusal: undefined as ApiReason | undefined,
    /** The read of the active list at which the reader loses the threads. */
    pauseAt: undefined as number | undefined,
  };
  const answering: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (!schemaPath.endsWith("/threads"))
        return Response.json({ items: [], nextCursor: null });
      assert.equal(new URL(request.url).searchParams.get("state"), "archived");
      server.archivedReads += 1;
      const { hold, refusal } = server;
      const items = server.threads.filter((item) => item.archivedAt !== null);
      await hold;
      if (refusal) {
        const { status, body } = apiFailure(refusal);
        return new Response(body, { status });
      }
      return Response.json({ items, nextCursor: null });
    },
  };
  api.use(answering);
  let subscription: LiveSubscription | undefined;
  const parts: ThreadsParts = {
    reads: {
      everyThread: async () => ({
        items: server.threads.filter((item) => item.archivedAt === null),
        truncated: false,
      }),
      updateThread: async () => cards,
    },
    schedule: agentSchedule().schedule,
    live: {
      send: () => false,
      subscribe: (_projectId, next) => {
        subscription = next;
        return () => undefined;
      },
    },
  };
  const view = renderHook(
    () => {
      const threads = useProjectThreads("project");
      const place = {
        threads,
        defaultBranch: "main",
        shown: undefined,
        canOpen: true,
      };
      const [paused, setPaused] = useState(false);
      const work = usePaletteWork("project", paused ? undefined : place, true);
      const { listReads } = threads;
      useEffect(() => {
        if (listReads === server.pauseAt) setPaused(true);
      }, [listReads]);
      return { ...work, listReads, resume: () => setPaused(false) };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(ConfigurationProvider, {
          children: createElement(SessionProvider, {
            children: createElement(ProjectThreadsScope, {
              reader: "reader",
              parts,
              children,
            }),
          }),
        }),
    },
  );
  t.after(() => {
    view.unmount();
    api.eject(answering);
  });
  const ids = (threads: readonly Thread[]) => threads.map(({ id }) => id);
  const listed = () => {
    const { state } = view.result.current;
    return state.status === "ready"
      ? { active: ids(state.value.active), archived: ids(state.value.archived) }
      : state.status;
  };
  return {
    server,
    listed,
    lists: (active: string[], archived: string[]) =>
      waitFor(() => assert.deepEqual(listed(), { active, archived })),
    listReads: () => view.result.current.listReads,
    resume: () => act(async () => view.result.current.resume()),
    retry: () => act(async () => view.result.current.reload()),
    /** Another person archives or restores a thread, which sends a notice. */
    async changed(id: string, archived: boolean) {
      server.threads = server.threads.map((item) =>
        item.id === id
          ? { ...item, archivedAt: archived ? archivedAt : null }
          : item,
      );
      await act(async () =>
        subscription?.onNotice?.({
          type: "notice",
          kind: "thread",
          id,
          sequence: 0,
        }),
      );
    },
  };
}

test("a thread that another person archives or restores moves between the lists of an open palette", async (t) => {
  const palette = await openPalette(t);
  await palette.lists(["cards", "footer"], []);
  await palette.changed("cards", true);
  await palette.lists(["footer"], ["cards"]);
  const { archivedReads } = palette.server;
  await palette.changed("cards", false);
  await palette.lists(["cards", "footer"], []);
  assert.equal(palette.server.archivedReads, archivedReads + 1);
});

test("a new read of the archived threads waits for the one that runs", async (t) => {
  const palette = await openPalette(t);
  await palette.lists(["cards", "footer"], []);
  const before = palette.server.archivedReads;
  const first = Promise.withResolvers<void>();
  palette.server.hold = first.promise;
  await palette.changed("cards", true);
  await palette.changed("footer", true);
  assert.equal(palette.server.archivedReads, before + 1);
  palette.server.hold = undefined;
  await act(async () => first.resolve());
  await palette.lists([], ["cards", "footer"]);
  assert.equal(palette.server.archivedReads, before + 2);
});

test("a later read of the archived threads that fails keeps the list", async (t) => {
  const palette = await openPalette(t);
  await palette.changed("cards", true);
  await palette.lists(["footer"], ["cards"]);
  const { archivedReads } = palette.server;
  palette.server.refusal = "unavailable";
  await palette.changed("footer", true);
  assert.equal(palette.server.archivedReads, archivedReads + 1);
  await palette.lists([], ["cards"]);
});

for (const refusal of ["permission-denied", "session-expired"] as const)
  test(`a later read that ends with ${refusal} drops the list, also after a failed retry`, async (t) => {
    const palette = await openPalette(t);
    await palette.changed("cards", true);
    await palette.lists(["footer"], ["cards"]);
    palette.server.refusal = refusal;
    await palette.changed("footer", true);
    await waitFor(() => assert.equal(palette.listed(), "error"));
    palette.server.refusal = "unavailable";
    await palette.retry();
    await waitFor(() => assert.equal(palette.listed(), "error"));
  });

test("a later read that a loss of the threads stops leaves no list to the next first read", async (t) => {
  const palette = await openPalette(t);
  await palette.changed("cards", true);
  await palette.lists(["footer"], ["cards"]);
  const { archivedReads } = palette.server;
  palette.server.pauseAt = palette.listReads() + 1;
  await palette.changed("footer", true);
  assert.equal(palette.server.archivedReads, archivedReads);
  palette.server.refusal = "unavailable";
  await palette.resume();
  await waitFor(() => assert.equal(palette.listed(), "error"));
});
