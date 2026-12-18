import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import type {
  DesktopLocalBridge,
  LocalFailure,
  LocalRepository,
} from "../../../desktop/src/local-bridge";
import { writeAddress } from "../navigation/address";
import { isLocalAddress, localPath } from "../navigation/local-path";

import { afterAdd, afterRead } from "./add-flow";
import type { AddAttempt } from "./add-flow";
import { pushAddStep, showAddStep } from "./add-history";
import { localStore } from "./store";

/** The bridge calls of an add, each with the control that waits on it. */
type AddCall = "choose" | "read" | "add";

/** A bridge call that the shell could not answer reads as unavailable. */
const unavailable: LocalFailure = { status: "unavailable" };

/**
 * The add of a repository, from the first run, Repositories and Projects:
 * Choose folder opens the folder dialog, a step's Try again reads the step's
 * folder again, or opens the folder dialog when the step has no folder, and
 * Open adds the repository. Each mounted flow keeps its own busy flag, so
 * within one screen each call waits until the one before it answered, and
 * two screens can each run a call at once. A step that a dialog leads to
 * takes a history entry of its own; a read again and an add change the step
 * that started them. An added repository opens its checkout in place of the
 * step.
 */
export function useAddFlow(bridge: DesktopLocalBridge) {
  const store = localStore(bridge);
  const router = useRouter();
  const [running, setRunning] = useState<AddCall>();
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback((call: AddCall, work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setRunning(call);
    void work().finally(() => {
      busy.current = false;
      if (mounted.current) setRunning(undefined);
    });
  }, []);

  const repositories = useCallback(async (): Promise<
    readonly LocalRepository[]
  > => {
    if (store.getSnapshot() === undefined) await store.refresh();
    return store.getSnapshot()?.repositories ?? [];
  }, [store]);

  const enter = useCallback((path: string) => router.push(path), [router]);

  const open = useCallback(
    async (checkoutId: string) => {
      // The route finds the new checkout in the store's next read.
      await store.refresh();
      const path = localPath(checkoutId);
      // Local mode's own pages are one route, whose address is written.
      if (isLocalAddress(window.location.pathname)) writeAddress(path, true);
      else router.replace(path);
    },
    [store, router],
  );

  const sendAdd = useCallback(
    async (attempt: AddAttempt) => {
      const result = await bridge
        .addRepository(attempt.folder, attempt.configPath)
        .catch(() => unavailable);
      const next = afterAdd(result, attempt);
      if (next.kind === "open") await open(next.checkoutId);
      else if (next.kind === "step") showAddStep(store, next.step, enter);
    },
    [bridge, store, open, enter],
  );

  const chooseFolder = useCallback(
    () =>
      run("choose", async () => {
        const read = await bridge.chooseFolder().catch(() => unavailable);
        const next = afterRead(read, await repositories(), null);
        if (next.kind === "step") pushAddStep(store, next.step, enter);
        else if (next.kind === "add") await sendAdd(next.attempt);
      }),
    [run, bridge, repositories, store, sendAdd, enter],
  );

  const readAgain = useCallback(
    (folder: string | null) => {
      if (folder === null) {
        chooseFolder();
        return;
      }
      run("read", async () => {
        showAddStep(store, { kind: "reading", folder }, enter);
        const read = await bridge.readFolder(folder).catch(() => unavailable);
        const next = afterRead(read, await repositories(), folder);
        if (next.kind === "step") showAddStep(store, next.step, enter);
        else if (next.kind === "add") await sendAdd(next.attempt);
      });
    },
    [run, chooseFolder, store, bridge, repositories, sendAdd, enter],
  );

  const add = useCallback(
    (attempt: AddAttempt) => run("add", () => sendAdd(attempt)),
    [run, sendAdd],
  );

  // Whether each call runs, which the control that sent it shows as its wait.
  const working = {
    choose: running === "choose",
    read: running === "read",
    add: running === "add",
  };
  return { working, chooseFolder, readAgain, add };
}
