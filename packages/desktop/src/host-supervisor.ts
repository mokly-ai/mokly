import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import type { CheckoutTarget } from "./git-reader.js";
import type { CliLookup } from "./host-cli.js";
import { followHost, type HostChild } from "./host-process.js";
import type { Schedule, SignalGroup } from "./host-stop.js";
import type { HostState } from "./local-bridge.js";
import { DESKTOP_ORIGIN } from "./origin.js";

const IDLE_DELAY = 10 * 60 * 1000;
const STOPPED: HostState = { state: "stopped" };

interface SpawnOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdio: ["pipe", "pipe", "pipe"];
  detached: true;
  shell: false;
}

export interface SupervisorDependencies {
  userData: string;
  checkout(id: string): Promise<CheckoutTarget | null>;
  findCli(checkout: CheckoutTarget): Promise<CliLookup>;
  environment(): Promise<NodeJS.ProcessEnv>;
  spawn(executable: string, args: string[], options: SpawnOptions): HostChild;
  schedule: Schedule;
  signalGroup: SignalGroup;
  warn(error: unknown): void;
}

interface HostRecord {
  state: HostState;
  process?: ReturnType<typeof followHost>;
  cancelIdle?: () => void;
}

type StateListener = (checkoutId: string, state: HostState) => void;

export function createHostSupervisor(dependencies: SupervisorDependencies) {
  const records = new Map<string, HostRecord>();
  const starts = new Map<string, Promise<HostState | null>>();
  const listeners = new Set<StateListener>();
  let shown: string | null = null;
  let quitting = false;

  const state = (id: string) => records.get(id)?.state ?? STOPPED;

  function checkIdle(id: string, record: HostRecord) {
    const host = record.process;
    if (quitting || id === shown || !host?.active) {
      record.cancelIdle?.();
      record.cancelIdle = undefined;
    } else if (!record.cancelIdle) {
      record.cancelIdle = dependencies.schedule(
        () => host.stop("idle"),
        IDLE_DELAY,
      );
    }
  }

  function publish(id: string, record: HostRecord, next: HostState) {
    if (isDeepStrictEqual(record.state, next)) return;
    record.state = next;
    for (const listener of listeners) listener(id, next);
  }

  async function launch(id: string): Promise<HostState | null> {
    await records.get(id)?.process?.closed;
    if (quitting) return records.get(id)?.state ?? null;
    const checkout = await dependencies.checkout(id);
    if (!checkout) return null;
    if (quitting) return state(id);

    const record = records.get(id) ?? { state: STOPPED };
    records.set(id, record);
    const update = (next: HostState) => publish(id, record, next);
    update({ state: "starting" });
    try {
      const cli = await dependencies.findCli(checkout);
      if (quitting) update(STOPPED);
      else if (cli.state !== "found") update(cli);
      else {
        const environment = { ...(await dependencies.environment()) };
        delete environment.MOKLY_LIFELINE;
        if (quitting) update(STOPPED);
        else {
          const child = dependencies.spawn(
            cli.executable,
            [
              "host",
              "--config",
              join(checkout.folder, checkout.configPath),
              "--host-origin",
              DESKTOP_ORIGIN,
              "--state",
              join(dependencies.userData, "hosts", id),
            ],
            {
              cwd: checkout.folder,
              env: environment,
              stdio: ["pipe", "pipe", "pipe"],
              detached: true,
              shell: false,
            },
          );
          const host = followHost(child, {
            schedule: dependencies.schedule,
            signalGroup: dependencies.signalGroup,
            warn: dependencies.warn,
            publish: update,
            onInactive: () => checkIdle(id, record),
          });
          record.process = host;
          checkIdle(id, record);
          void host.closed.then(() => {
            if (record.process === host) record.process = undefined;
          });
        }
      }
    } catch (error) {
      update({
        state: "failed",
        message: error instanceof Error ? error.message : null,
      });
    }
    return record.state;
  }

  function start(id: string) {
    const active = starts.get(id);
    if (active) return active;
    const pending = launch(id).finally(() => starts.delete(id));
    starts.set(id, pending);
    return pending;
  }

  return {
    state,
    async open(id: string): Promise<HostState | null> {
      const record = records.get(id);
      if (quitting) return record?.state ?? null;
      const pending = starts.get(id);
      if (pending) return pending;
      if (record?.process?.active) return record.state;
      return start(id);
    },
    async retry(id: string): Promise<HostState | null> {
      const record = records.get(id);
      if (!record) return (await dependencies.checkout(id)) ? STOPPED : null;
      switch (record.state.state) {
        case "cli-missing":
        case "cli-old":
        case "cli-new":
        case "failed":
          return start(id);
        case "running":
          if (
            !quitting &&
            (record.state.serve.state === "failed" ||
              record.state.serve.state === "stopped")
          )
            record.process?.startServe();
      }
      return record.state;
    },
    show(id: string | null) {
      if (shown === id) return;
      shown = id;
      for (const [other, record] of records) checkIdle(other, record);
    },
    onState(listener: StateListener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async stopAll(): Promise<void> {
      quitting = true;
      const exits: Promise<void>[] = [];
      for (const [id, record] of records) {
        checkIdle(id, record);
        if (record.process) {
          record.process.stop("quit");
          exits.push(record.process.closed);
        }
      }
      await Promise.all(exits);
    },
  };
}
