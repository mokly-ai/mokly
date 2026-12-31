/**
 * One shell root's data outside React: the installed index, the details its
 * fences accepted, the publications of the event stream and of stale renders,
 * and the live descriptor. The shell store renders from it; tests drive it
 * with fakes.
 */

import type { LiveDescriptorV3 } from "@mokly/model";

import { detailKey, type DetailRequest } from "../catalogue/detail_fences.js";

import {
  withDetails,
  withIndex,
  withoutDetails,
  type ShellDataSnapshot,
} from "./data_commit.js";
import type { ShellDataHost } from "./data_controller_host.js";
import { LiveDescriptor, type LiveEditingStatus } from "./data_descriptor.js";
import { DetailLoader } from "./data_detail_loader.js";
import { staleAwareLiveSource } from "./data_live_transport.js";
import type { DetailOutcome } from "./data_loading.js";
import { PublicationRefresh } from "./data_refresh.js";
import { routeDetailRequests } from "./data_requests.js";
import type { ShellDataSource, ShellLiveSource } from "./data_source.js";
import type { ShellRoute } from "./routes.js";

/** Fetch details under their fences and follow the publications of Serve. */
export class ShellDataController {
  readonly #host: ShellDataHost;
  readonly #source: ShellDataSource | undefined;
  readonly #listeners = new Set<() => void>();
  #snapshot: ShellDataSnapshot;
  #failure: { error: unknown } | undefined;
  #version = 0;
  readonly #details: DetailLoader;
  #replaced = false;
  #connected = false;
  #closeStream: (() => void) | undefined;
  #streamWarned = false;
  readonly descriptorLoad: LiveDescriptor;
  readonly #live: ShellLiveSource | undefined;
  readonly #refresh: PublicationRefresh;

  constructor(
    initial: ShellDataSnapshot,
    source: ShellDataSource | undefined,
    host: ShellDataHost,
  ) {
    this.#snapshot = initial;
    this.#source = source;
    this.#host = host;
    this.#details = new DetailLoader(source, {
      snapshot: () => this.#snapshot,
      route: () => host.route(),
      inactive: () => this.#replaced || this.#failure !== undefined,
      adopt: (outcome) => this.#adopt(outcome),
      catalogueError: (error) => this.#fail(error),
      replace: () => this.#replace(),
      changed: () => this.#changed(),
    });
    this.#live =
      source?.live &&
      staleAwareLiveSource(source.live, (revision) =>
        this.#refreshStale(revision),
      );
    this.descriptorLoad = new LiveDescriptor(source?.live, {
      generation: () => this.#snapshot.index.live?.generation,
      changed: () => this.#changed(),
      versionError: (error) => host.versionError(error),
      warn: (message, cause) => host.warn(message, cause),
    });
    this.#refresh = new PublicationRefresh(source, {
      snapshot: () => this.#snapshot,
      route: () => host.route(),
      adopt: (index, details) =>
        this.#prepare(() => withIndex(this.#snapshot, index, details)),
      catalogueError: (error) => this.#fail(error),
      deploymentChanged: () => this.#replace(),
      versionError: (error) => host.versionError(error),
      changed: () => this.#changed(),
    });
  }

  get snapshot(): ShellDataSnapshot {
    return this.#snapshot;
  }

  /** The loaded-document failure that the shell rethrows during rendering. */
  get failure(): { error: unknown } | undefined {
    return this.#failure;
  }

  /** The failed loads whose files the installed index still names, by key. */
  get failed(): DetailLoader["failed"] {
    return this.#details.failed;
  }

  /** Another deployment replaced the catalogue; no detail loads after it. */
  get replaced(): boolean {
    return this.#replaced;
  }

  /** The descriptor of the installed render generation, while connected. */
  get descriptor(): LiveDescriptorV3 | undefined {
    return this.descriptorLoad.installed;
  }

  /** Live prop editing while the index is live; absent elsewhere. */
  get editing(): LiveEditingStatus | undefined {
    return this.#source?.live && this.#snapshot.index.live
      ? this.descriptorLoad.status
      : undefined;
  }

  /** The route whose last publication refresh failed. */
  get refreshFailed(): string | undefined {
    return this.#refresh.failed;
  }

  /** The live transport, present while a descriptor is installed. */
  get live(): ShellLiveSource | undefined {
    return this.descriptorLoad.installed ? this.#live : undefined;
  }

  /** A counter that changes with every observable change. */
  readonly version = (): number => this.#version;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Load each missing detail of a route; abort the loads it no longer wants. */
  request(requests: readonly DetailRequest[]): void {
    this.#details.request(requests);
  }

  /** Whether the route's held screen must wait for a deployment check. */
  waitsForScreenDeployment(
    route: ShellRoute,
    requests: readonly DetailRequest[],
  ): boolean {
    return this.#details.heldScreenToCheck(route, requests) !== undefined;
  }

  /** Forget the failures of these keys and load the wanted details again. */
  retry(keys: readonly string[]): void {
    this.#details.retry(keys);
  }

  /** Discard held route details and load them again under the same fences. */
  reload(requests: readonly DetailRequest[]): void {
    if (this.#replaced || this.#failure || !this.#source) return;
    const wanted = new Set(
      routeDetailRequests(this.#snapshot.index, this.#host.route()).map(
        detailKey,
      ),
    );
    const keys = requests.map(detailKey).filter((key) => wanted.has(key));
    if (!keys.length) return;
    if (!this.#prepare(() => withoutDetails(this.#snapshot, keys))) return;
    this.#details.retry(keys);
  }

  /** Follow the event stream and load the descriptor while the index is live. */
  connect(): () => void {
    const live = this.#source?.live;
    if (
      this.#connected ||
      this.#replaced ||
      this.#failure ||
      !live ||
      !this.#snapshot.index.live
    )
      return () => {};
    this.#connected = true;
    this.descriptorLoad.load();
    this.#closeStream = live.subscribe({
      message: (revision, deploymentId) => {
        const installed = this.#snapshot.index;
        if (deploymentId !== installed.deploymentId) {
          this.#replace();
          return;
        }
        if (this.descriptorLoad.failed) this.descriptorLoad.load();
        if (revision > installed.revision) this.#refresh.load(revision);
      },
      unavailable: () => {
        if (this.#streamWarned) return;
        this.#streamWarned = true;
        this.#host.warn("Live catalogue updates are unavailable.");
      },
    });
    return () => this.#disconnect();
  }

  /** Load the live descriptor again after its load failed. */
  readonly retryDescriptor = (): void => {
    if (this.#connected) this.descriptorLoad.retry();
  };

  /** Refresh the installed revision again after a failed refresh. */
  readonly retryRefresh = (): void => {
    if (this.#replaced || this.#failure) return;
    this.#refresh.load(this.#snapshot.index.revision);
  };

  /** Abort every load; a later request starts them again. */
  abortLoads(): void {
    this.#details.abort();
  }

  #adopt(outcome: Exclude<DetailOutcome, { kind: "failed" }>): void {
    if (outcome.kind === "version")
      return this.#host.versionError(outcome.error);
    if (outcome.kind === "deployment") return this.#replace();
    const current = this.#snapshot;
    this.#prepare(() =>
      outcome.index === current.index
        ? withDetails(current, [outcome.detail])
        : withIndex(current, outcome.index, [outcome.detail]),
    );
  }

  #prepare(build: () => ShellDataSnapshot): boolean {
    let next: ShellDataSnapshot;
    let commit: () => void;
    try {
      next = build();
      commit = this.#host.prepare(next);
    } catch (error) {
      this.#fail(error);
      return false;
    }
    this.#commit(next, commit);
    return true;
  }

  #fail(error: unknown): void {
    if (this.#failure) return;
    this.#failure = { error };
    this.abortLoads();
    this.#disconnect();
    this.#changed();
  }

  /**
   * Another deployment answered. Stop every load, end the live connection as
   * a disconnect does, and notify the source or the live remount callback.
   * A route that still waits for a detail keeps loading until new data comes.
   */
  #replace(): void {
    if (this.#replaced) return;
    this.#replaced = true;
    this.abortLoads();
    this.#disconnect();
    if (this.#host.liveDeploymentChanged) this.#host.liveDeploymentChanged();
    else this.#source?.deploymentChanged();
    this.#changed();
  }

  #commit(next: ShellDataSnapshot, commit: () => void): void {
    const previous = this.#snapshot.index;
    this.#snapshot = next;
    this.#details.installed(previous);
    if (
      this.#connected &&
      next.index.live?.generation !== previous.live?.generation
    )
      this.descriptorLoad.load();
    commit();
    this.#changed();
  }

  /**
   * Serve answered a render of the installed revision with 409, so a newer
   * publication exists. Refresh once, unless a refresh is loading, so the
   * shell adopts it also while the event stream is down.
   */
  #refreshStale(revision: number): void {
    const installed = this.#snapshot.index.revision;
    if (!this.#connected || this.#refresh.loading || revision !== installed)
      return;
    this.#refresh.load(installed + 1);
  }

  #disconnect(): void {
    this.#connected = false;
    this.#closeStream?.();
    this.#closeStream = undefined;
    this.#refresh.stop();
    this.descriptorLoad.stop();
  }

  #changed(): void {
    this.#version += 1;
    for (const listener of [...this.#listeners]) listener();
  }
}
