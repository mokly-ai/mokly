import { useCallback, useEffect, useMemo, useState } from "react";

import type { ViewerError } from "@mokly/viewer";

import { confirmScreenAccess } from "./live-screen-access";
import type { LiveScreenAccess, LiveScreenRequest } from "./live-screen-access";
import type { SourceVersionFailure } from "./source-store";

interface AccessAttempt {
  request: LiveScreenRequest;
  tries: number;
}

const granting: LiveScreenAccess = { status: "granting" };

/**
 * Scope access to this visit to the live stage and this attempt: the live
 * screens of an agent branch, or of a view sandbox. Try again starts a new
 * attempt, which exchanges a new grant.
 */
export function useLiveScreenAccess(
  projectId: string,
  sandbox: { branchId: string } | { viewSandboxId: string } | undefined,
  holdReady: boolean,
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
    if (attempt === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    void confirmScreenAccess(attempt.request, undefined, signal).then(
      (state) => {
        if (!signal.aborted) setSettled({ attempt, state });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const watch =
    state.status === "granted" && !failure && !holdReady
      ? state.watchScreenRenewal
      : undefined;
  useEffect(() => watch?.(), [watch]);

  const retry = useCallback(() => setTries((key) => key + 1), []);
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
