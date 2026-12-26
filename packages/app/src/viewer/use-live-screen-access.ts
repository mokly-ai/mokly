import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ViewerError } from "@mokly/viewer";

import type { ViewSandbox } from "../data/view-sandboxes";

import { confirmScreenAccess } from "./live-screen-access";
import type { LiveScreenAccess, LiveScreenRequest } from "./live-screen-access";
import type { SourceVersionFailure } from "./source-store";

interface AccessAttempt {
  request: LiveScreenRequest;
  tries: number;
}

/** The sandbox on the live stage, with its link as the newest read gives it. */
export type LiveScreenSandbox = (
  { branchId: string } | { viewSandboxId: string }
) & { link: ViewSandbox["sandbox"]["link"] };

const granting: LiveScreenAccess = { status: "granting" };

/**
 * Scope access to this visit to the live stage and this attempt: the live
 * screens of an agent branch, or of a view sandbox. Try again starts a new
 * attempt, which exchanges a new grant. An attempt that an offline link
 * refused starts again once when a later read finds the link online.
 */
export function useLiveScreenAccess(
  projectId: string,
  sandbox: LiveScreenSandbox | undefined,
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

  const link = sandbox?.link;
  const newest = useRef(link);
  newest.current = link;
  const attempted = useRef(link);
  const reported = useRef(link);
  const awaitsReturn = useRef(true);

  useEffect(() => {
    if (attempt === undefined) return;
    attempted.current = newest.current;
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

  // The link can come back before a read finds it offline, so one online read
  // that is newer than the attempt counts as its return. After that, only a
  // read that finds the link offline, or Try again, allows another one. A read
  // from before the refusal can be older than the outage, so it starts an
  // attempt but does not use up the return.
  const offline = state.status === "refused" && state.offline === true;
  useEffect(() => {
    const newer = link !== reported.current;
    reported.current = link;
    if (!link?.online) {
      awaitsReturn.current = true;
    } else if (offline && awaitsReturn.current && link !== attempted.current) {
      awaitsReturn.current = !newer;
      setTries((key) => key + 1);
    }
  }, [link, offline]);

  const retry = useCallback(() => {
    awaitsReturn.current = true;
    setTries((key) => key + 1);
  }, []);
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
