import type { ViewerTransport } from "@mokly/viewer";

import { asApiError, unexpectedError } from "../api/errors";
import type { ScreenGrant } from "../api/types";
import { issueScreenGrant } from "../data/agent-branches";

import type { AccessState } from "./access";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
  viewerTransport,
} from "./catalogue-source.web";
import type { CatalogueTransport } from "./catalogue-source.web";
import { shareRenewal } from "./source-store";

type RefusedAccess = Extract<AccessState, { status: "refused" }>;

export type LiveScreenAccess =
  | { status: "granting" }
  | RefusedAccess
  | { status: "blocked"; origin: string }
  | {
      status: "granted";
      origin: string;
      renew: () => Promise<void>;
      transport: ViewerTransport;
    };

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

const browser: LiveScreenReads = {
  issue: issueScreenGrant,
  fetch: (url, init) => fetch(url, init),
};

function refused(caught: unknown): RefusedAccess {
  return { status: "refused", error: asApiError(caught) ?? unexpectedError() };
}

async function exchange(
  request: LiveScreenRequest,
  reads: LiveScreenReads,
  signal?: AbortSignal,
): Promise<URL> {
  signal?.throwIfAborted();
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
    // The visit's signal lets an exchange outlive any one viewer read.
    const renew = shareRenewal(async () => {
      await exchange(request, reads, signal);
    });
    return {
      status: "granted",
      origin: root.origin,
      renew,
      transport: viewerTransport(renew, reads.fetch),
    };
  } catch (caught) {
    return refused(caught);
  }
}

/** Keep the cookie fresh while the live stage is mounted. */
export function watchScreenRenewal(
  renew: () => Promise<void>,
  onRefused: (state: RefusedAccess) => void,
): () => void {
  let active = true;
  const refresh = async () => {
    try {
      await renew();
    } catch (caught) {
      if (active) onRefused(refused(caught));
    }
  };
  const timer = setInterval(refresh, 4 * 60_000);
  const wake = () => {
    if (document.visibilityState === "visible") void refresh();
  };
  document.addEventListener("visibilitychange", wake);
  return () => {
    active = false;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", wake);
  };
}
