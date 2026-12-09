import { asApiError, unexpectedError } from "../api/errors";
import type { ScreenGrant } from "../api/types";
import { issueScreenGrant } from "../data/agent-branches";

import type { AccessState } from "./access";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
} from "./catalogue-source.web";
import type { CatalogueTransport } from "./catalogue-source.web";

type RefusedAccess = Extract<AccessState, { status: "refused" }>;

export type LiveScreenAccess =
  | { status: "granting" }
  | RefusedAccess
  | { status: "blocked"; origin: string }
  | { status: "granted"; origin: string };

export interface LiveScreenRequest {
  projectId: string;
  branchId: string;
}

export interface LiveScreenReads {
  issue: (
    projectId: string,
    branchId: string,
    signal?: AbortSignal,
  ) => Promise<ScreenGrant>;
  fetch: CatalogueTransport;
}

export type ScreenRenewalTimer = (
  run: () => Promise<void>,
  interval: number,
) => () => void;

const browser: LiveScreenReads = {
  issue: issueScreenGrant,
  fetch: (url, init) => fetch(url, init),
};

const browserTimer: ScreenRenewalTimer = (run, interval) => {
  const timer = setInterval(run, interval);
  return () => clearInterval(timer);
};

function refused(caught: unknown): RefusedAccess {
  return { status: "refused", error: asApiError(caught) ?? unexpectedError() };
}

async function exchange(
  request: LiveScreenRequest,
  reads: LiveScreenReads,
  signal?: AbortSignal,
): Promise<URL> {
  const grant = await reads.issue(request.projectId, request.branchId, signal);
  signal?.throwIfAborted();
  const root = catalogueArtifactOrigin(grant.screensUrl);
  const url = new URL(grant.exchangeUrl);
  if (url.origin !== root.origin || url.username || url.password) {
    throw unexpectedError();
  }
  const response = await reads.fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ grant: grant.grant }),
    redirect: "error",
    signal,
  });
  if (!response.ok) throw unexpectedError();
  return root;
}

/** Exchange the grant and check that the session host received the cookie. */
export async function confirmScreenAccess(
  request: LiveScreenRequest,
  reads: LiveScreenReads = browser,
  signal?: AbortSignal,
): Promise<LiveScreenAccess> {
  try {
    const root = await exchange(request, reads, signal);
    const response = await reads.fetch(catalogueIndexUrl(root), {
      credentials: "include",
      redirect: "error",
      signal,
    });
    if (response.status === 401)
      return { status: "blocked", origin: root.origin };
    if (!response.ok) throw unexpectedError();
    return { status: "granted", origin: root.origin };
  } catch (caught) {
    return refused(caught);
  }
}

/** Keep the cookie fresh while the live stage is mounted. */
export function watchScreenRenewal(
  request: LiveScreenRequest,
  onRefused: (state: RefusedAccess) => void,
  reads: LiveScreenReads = browser,
  every: ScreenRenewalTimer = browserTimer,
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  let pending = false;
  const stop = every(async () => {
    if (pending || signal.aborted) return;
    pending = true;
    try {
      await exchange(request, reads, signal);
    } catch (caught) {
      if (!signal.aborted) onRefused(refused(caught));
    } finally {
      pending = false;
    }
  }, 4 * 60_000);
  return () => {
    controller.abort();
    stop();
  };
}
