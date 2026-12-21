import type { ViewerLiveTransport } from "@mokly/viewer";

import { asApiError, unexpectedError } from "../api/errors";
import type { ScreenGrant } from "../api/types";
import { issueScreenGrant } from "../data/agent-branches";
import { issueViewSandboxScreenGrant } from "../data/view-sandboxes";

import type { AccessState } from "./access";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
  hostRead,
  viewerTransport,
} from "./catalogue-source.web";
import type { CatalogueTransport, HostRead } from "./catalogue-source.web";
import { createScreenRenewal } from "./live-screen-renewal";

type RefusedAccess = Extract<AccessState, { status: "refused" }>;

export type LiveScreenAccess =
  | { status: "granting" }
  | RefusedAccess
  | { status: "blocked"; origin: string }
  | {
      status: "granted";
      origin: string;
      watchScreenRenewal: () => () => void;
      transport: ViewerLiveTransport;
      /** The app's own reads of the session host, such as serve's build state. */
      read: HostRead;
    };

/** The sandbox whose live screens the grant opens: an agent branch's or a view sandbox's. */
export type LiveScreenRequest =
  | { projectId: string; branchId: string }
  | { projectId: string; viewSandboxId: string };

export interface LiveScreenReads {
  issue: (
    request: LiveScreenRequest,
    signal?: AbortSignal,
  ) => Promise<ScreenGrant>;
  fetch: CatalogueTransport;
}

const browser: LiveScreenReads = {
  issue: (request, signal) =>
    "branchId" in request
      ? issueScreenGrant(request.projectId, request.branchId, signal)
      : issueViewSandboxScreenGrant(
          request.projectId,
          request.viewSandboxId,
          signal,
        ),
  fetch: (url, init) => fetch(url, init),
};

function refused(caught: unknown): RefusedAccess {
  return { status: "refused", error: asApiError(caught) ?? unexpectedError() };
}

async function exchange(
  request: LiveScreenRequest,
  reads: LiveScreenReads,
  signal: AbortSignal,
): Promise<URL> {
  signal.throwIfAborted();
  const grant = await reads.issue(request, signal);
  signal.throwIfAborted();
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
  if (!response.ok) {
    void response.body?.cancel().catch(() => undefined);
    throw unexpectedError();
  }
  return root;
}

/** Exchange the grant and check that the session host received the cookie. */
export async function confirmScreenAccess(
  request: LiveScreenRequest,
  reads: LiveScreenReads = browser,
  signal = new AbortController().signal,
): Promise<LiveScreenAccess> {
  try {
    const root = await exchange(request, reads, signal);
    const exchangedAt = Date.now();
    const response = await reads.fetch(catalogueIndexUrl(root), {
      method: "HEAD",
      credentials: "include",
      redirect: "error",
      signal,
    });
    if (response.status === 401)
      return { status: "blocked", origin: root.origin };
    if (!response.ok) throw unexpectedError();
    const { renew, watchScreenRenewal } = createScreenRenewal(
      exchangedAt,
      async () => {
        await exchange(request, reads, signal);
      },
      signal,
    );
    return {
      status: "granted",
      origin: root.origin,
      watchScreenRenewal,
      transport: viewerTransport(renew, reads.fetch),
      read: hostRead(renew, reads.fetch),
    };
  } catch (caught) {
    return refused(caught);
  }
}
