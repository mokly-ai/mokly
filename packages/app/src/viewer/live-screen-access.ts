import type { ViewerLiveTransport } from "@mokly/viewer";

import { asApiError, unexpectedError } from "../api/errors";
import type { ScreenGrant } from "../api/types";
import { issueScreenGrant } from "../data/agent-branches";
import { issueViewSandboxScreenGrant } from "../data/view-sandboxes";

import type { AccessState } from "./access";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
  viewerTransport,
} from "./catalogue-source.web";
import type { CatalogueTransport } from "./catalogue-source.web";
import type { ViewerEntry } from "./entry";
import { createScreenRenewal } from "./live-screen-renewal";

type RefusedAccess = Extract<AccessState, { status: "refused" }> & {
  /** The session host has no online link to the running sandbox. */
  offline?: true;
};

export type LiveScreenAccess =
  | { status: "granting" }
  | RefusedAccess
  | { status: "blocked"; origin: string }
  | {
      status: "granted";
      origin: string;
      watchScreenRenewal: () => () => void;
      transport: ViewerLiveTransport;
    };

/** The sandbox of live screens: an agent branch's or a view sandbox's. */
export type LiveScreenSandbox =
  { branchId: string } | { viewSandboxId: string };

/** The sandbox whose live screens the grant opens. */
export type LiveScreenRequest = { projectId: string } & LiveScreenSandbox;

/** The one name of a sandbox among those of both kinds. */
export function liveScreensKey(sandbox: LiveScreenSandbox): string {
  return "branchId" in sandbox
    ? "branch:" + sandbox.branchId
    : "view:" + sandbox.viewSandboxId;
}

/** The sandbox whose live screens an entry asks for, if it asks for any. */
export function liveScreenSandbox(
  entry: ViewerEntry,
): LiveScreenSandbox | undefined {
  if (entry.kind === "agent-branch" && entry.stage.kind === "live")
    return { branchId: entry.branch.id };
  if (entry.kind === "view-sandbox" && entry.sandbox.kind === "live")
    return { viewSandboxId: entry.sandbox.sandbox.id };
  return undefined;
}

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
    if (response.status === 503)
      return { status: "refused", error: unexpectedError(), offline: true };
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
    };
  } catch (caught) {
    return refused(caught);
  }
}
