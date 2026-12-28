/** Load the detail set for one shell route and track its failures. */

import type { CatalogueReadModel } from "@mokly/model";

import {
  detailFileId,
  detailKey,
  type DetailRequest,
} from "../catalogue/detail_fences.js";

import type { ShellDataSnapshot } from "./data_commit.js";
import {
  loadFencedDetail,
  startDeploymentCheck,
  type DetailOutcome,
} from "./data_loading.js";
import { sameDetailKeys } from "./data_requests.js";
import type { ShellDataSource } from "./data_source.js";
import type { ShellRoute } from "./routes.js";

interface DetailLoaderHost {
  snapshot(): ShellDataSnapshot;
  route(): ShellRoute;
  inactive(): boolean;
  adopt(outcome: Exclude<DetailOutcome, { kind: "failed" }>): void;
  catalogueError(error: unknown): void;
  replace(): void;
  changed(): void;
}

/** One failed load: its request, and the file that the index named for it. */
interface FailedDetail {
  file: string | undefined;
  request: DetailRequest;
}

/** Own detail requests, deployment checks, and route-level failures. */
export class DetailLoader {
  readonly #source: ShellDataSource | undefined;
  readonly #host: DetailLoaderHost;
  readonly #loading = new Map<string, AbortController>();
  readonly #visitedScreens = new Set<string>();
  #deploymentLoading: AbortController | undefined;
  #checkingScreen: string | undefined;
  #wanted: readonly DetailRequest[] = [];
  #failed: ReadonlyMap<string, FailedDetail> = new Map();
  #previousKeys: readonly string[] | undefined;

  constructor(source: ShellDataSource | undefined, host: DetailLoaderHost) {
    this.#source = source;
    this.#host = host;
  }

  /** The failed loads that still count, by request key. */
  get failed(): ReadonlyMap<string, FailedDetail> {
    return this.#failed;
  }

  /**
   * Follow the snapshot that replaced the one of `previous`. Another index ends
   * every load. A failure counts only for the file that failed, so it ends when
   * the index names another file or none, and when a refresh loaded the file.
   */
  installed(previous: CatalogueReadModel): void {
    const { details, index } = this.#host.snapshot();
    if (index !== previous) this.abort();
    const kept = [...this.#failed].filter(
      ([key, { file, request }]) =>
        !details.has(key) && detailFileId(index, request) === file,
    );
    if (kept.length < this.#failed.size) this.#failed = new Map(kept);
  }

  /** A first in-shell screen visit that would use another route's held file. */
  heldScreenToCheck(
    route: ShellRoute,
    [request]: readonly DetailRequest[],
  ): string | undefined {
    const screen = currentScreenPath(route);
    if (
      screen === undefined ||
      this.#visitedScreens.has(screen) ||
      this.#previousKeys === undefined ||
      !this.#source?.loadDeployment ||
      !request
    )
      return undefined;
    const held = this.#host.snapshot().details.get(detailKey(request));
    return held?.entries.has(screen) ? screen : undefined;
  }

  request(requests: readonly DetailRequest[]): void {
    this.#wanted = requests;
    const source = this.#source;
    if (!source || this.#host.inactive()) return;
    const route = this.#host.route();
    const screen = currentScreenPath(route);
    const heldScreen = this.heldScreenToCheck(route, requests);
    if (screen !== undefined && heldScreen === undefined)
      this.#visitedScreens.add(screen);
    const keys = requests.map(detailKey);
    const pageChanged =
      this.#previousKeys !== undefined &&
      !sameDetailKeys(this.#previousKeys, keys);
    this.#previousKeys = keys;
    const wanted = new Set(keys);
    for (const [key, controller] of this.#loading)
      if (!wanted.has(key)) {
        controller.abort();
        this.#loading.delete(key);
      }
    const loads = requests.filter((request) => {
      const key = detailKey(request);
      return (
        !this.#host.snapshot().details.has(key) &&
        !this.#failed.has(key) &&
        !this.#loading.has(key)
      );
    });
    const checkingScreen =
      heldScreen !== this.#checkingScreen ? heldScreen : undefined;
    const deploymentRequest =
      checkingScreen !== undefined
        ? startDeploymentCheck(source, requests)
        : pageChanged
          ? startDeploymentCheck(source, loads)
          : undefined;
    if (deploymentRequest) {
      this.#deploymentLoading?.abort();
      this.#deploymentLoading = deploymentRequest.controller;
      this.#checkingScreen = checkingScreen;
      void deploymentRequest.promise.then((deployment) => {
        if (deploymentRequest.controller.signal.aborted) return;
        this.#deploymentLoading = undefined;
        this.#checkingScreen = undefined;
        if (
          deployment !== undefined &&
          deployment.deploymentId !== this.#host.snapshot().index.deploymentId
        ) {
          this.#host.replace();
        } else if (checkingScreen !== undefined) {
          this.#visitedScreens.add(checkingScreen);
          this.#host.changed();
        }
      });
    }
    const { index } = this.#host.snapshot();
    for (const request of loads) {
      const key = detailKey(request);
      const controller = new AbortController();
      this.#loading.set(key, controller);
      void loadFencedDetail(
        source,
        index,
        request,
        controller.signal,
        deploymentRequest?.promise,
      ).then(
        (outcome) => {
          if (controller.signal.aborted) return;
          this.#loading.delete(key);
          if (outcome.kind === "failed") {
            source.detailFailed?.(request);
            const file = detailFileId(index, request);
            this.#failed = new Map(this.#failed).set(key, { file, request });
            this.#host.changed();
          } else this.#host.adopt(outcome);
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          this.#loading.delete(key);
          this.#host.catalogueError(error);
        },
      );
    }
  }

  retry(keys: readonly string[]): void {
    const failed = new Map(this.#failed);
    for (const key of keys) failed.delete(key);
    this.#failed = failed;
    this.#host.changed();
    this.request(this.#wanted);
  }

  abort(): void {
    this.#deploymentLoading?.abort();
    this.#deploymentLoading = undefined;
    this.#checkingScreen = undefined;
    for (const controller of this.#loading.values()) controller.abort();
    this.#loading.clear();
  }
}

function currentScreenPath(route: ShellRoute): string | undefined {
  if (route.snapshot !== undefined || route.view.kind !== "target") return;
  const { entry } = route.view.target;
  return entry.kind === "screen" ? entry.path : undefined;
}
