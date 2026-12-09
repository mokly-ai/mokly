import { useCallback, useEffect, useMemo, useState } from "react";

import type { ViewerError } from "@mokly/viewer";

import { confirmScreenAccess, watchScreenRenewal } from "./live-screen-access";
import type { LiveScreenAccess, LiveScreenRequest } from "./live-screen-access";
import type { SourceVersionFailure } from "./source-store";

interface AccessAttempt {
  request: LiveScreenRequest;
  mountKey: number;
}

const granting: LiveScreenAccess = { status: "granting" };

/** Scope access to this visit to the live stage and this viewer mount. */
export function useLiveScreenAccess(
  projectId: string,
  branchId: string | undefined,
  holdReady: boolean,
) {
  const [mountKey, setMountKey] = useState(0);
  const attempt = useMemo<AccessAttempt | undefined>(
    () =>
      branchId === undefined
        ? undefined
        : { request: { projectId, branchId }, mountKey },
    [projectId, branchId, mountKey],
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

  const showing = state.status === "granted" && !failure && !holdReady;
  useEffect(() => {
    if (attempt === undefined || !showing) return;
    return watchScreenRenewal(attempt.request, (state) => {
      setSettled({ attempt, state });
    });
  }, [attempt, showing]);

  const retry = useCallback(() => setMountKey((key) => key + 1), []);
  const report = useCallback(
    (error: ViewerError) => {
      if (!attempt) return;
      if (error.code === "catalogue") {
        setMountKey((key) => (key === attempt.mountKey ? key + 1 : key));
      }
      if (error.code === "version") {
        const failure =
          error.details === undefined ? {} : { details: error.details };
        setVersion((current) =>
          current?.attempt === attempt ? current : { attempt, failure },
        );
      }
    },
    [attempt],
  );
  return { state, retry, report, failure, mountKey };
}
