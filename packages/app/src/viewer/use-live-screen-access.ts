import { useCallback, useEffect, useMemo, useState } from "react";

import type { ViewerError } from "@mokly/viewer";

import { confirmScreenAccess, liveScreensKey } from "./live-screen-access";
import type {
  LiveScreenAccess,
  LiveScreenRequest,
  LiveScreenSandbox,
} from "./live-screen-access";
import type { LiveScreens } from "./live-screens";
import type { SourceVersionFailure } from "./source-store";

interface AccessAttempt {
  request: LiveScreenRequest;
  tries: number;
}

const granting: LiveScreenAccess = { status: "granting" };

/**
 * Scope access to this visit to the live stage and this attempt: the live
 * screens of an agent branch, or of a view sandbox. Try again starts a new
 * attempt, which exchanges a new grant. An attempt that an offline link
 * refused starts again when `liveScreens.retry` says so.
 */
export function useLiveScreenAccess(
  projectId: string,
  sandbox: LiveScreenSandbox | undefined,
  holdReady: boolean,
  { retry: access }: LiveScreens,
) {
  const [tries, setTries] = useState(0);
  const branchId = sandbox && "branchId" in sandbox ? sandbox.branchId : "";
  const viewSandboxId =
    sandbox && "viewSandboxId" in sandbox ? sandbox.viewSandboxId : "";
  const attempt = useMemo<AccessAttempt | undefined>(
    () =>
      branchId !== ""
        ? { request: { projectId, branchId }, tries }
        : viewSandboxId !== ""
          ? { request: { projectId, viewSandboxId }, tries }
          : undefined,
    [projectId, branchId, viewSandboxId, tries],
  );
  const [settled, setSettled] = useState<{
    attempt: AccessAttempt;
    state: LiveScreenAccess;
  }>();
  const [version, setVersion] = useState<{
    attempt: AccessAttempt;
    failure: SourceVersionFailure;
  }>();
  const state =
    settled && settled.attempt === attempt ? settled.state : granting;
  const failure = version?.attempt === attempt ? version?.failure : undefined;

  useEffect(() => {
    if (attempt === undefined) {
      access.stopped();
      return;
    }
    access.started(liveScreensKey(attempt.request), () =>
      setTries((key) => key + 1),
    );
    const controller = new AbortController();
    const { signal } = controller;
    void confirmScreenAccess(attempt.request, undefined, signal).then(
      (state) => {
        if (signal.aborted) return;
        setSettled({ attempt, state });
        if (state.status === "refused" && state.offline) access.refused();
      },
    );
    return () => controller.abort();
  }, [attempt, access]);

  const watch =
    state.status === "granted" && !failure && !holdReady
      ? state.watchScreenRenewal
      : undefined;
  useEffect(() => watch?.(), [watch]);

  const retry = useCallback(() => access.pressed(), [access]);
  const failSource = useCallback(
    (error: ViewerError) => {
      if (!attempt) return;
      const failure =
        error.details === undefined ? {} : { details: error.details };
      setVersion((current) =>
        current?.attempt === attempt ? current : { attempt, failure },
      );
    },
    [attempt],
  );
  const report = useCallback(
    (error: ViewerError) => {
      if (error.code === "version") failSource(error);
    },
    [failSource],
  );
  return { state, retry, report, failure, failSource };
}
