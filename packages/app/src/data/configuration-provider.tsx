import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { api, correlationHeader, expectBody } from "../api/client";
import { asApiError, unexpectedError } from "../api/errors";
import type { Configuration } from "../api/types";

import { configurationRefreshMs } from "./configuration-refresh";
import { agentMessagesPaused } from "./operator-switches";
import { browserTabSchedule, useTabRefresh } from "./tab-refresh";
import type { TabSchedule } from "./tab-refresh";
import type { Resource } from "./use-resource";

/**
 * Read which optional configuration the API has, such as the shared account
 * that the preview password signs in. It needs no session. Only the provider
 * calls it, so no screen can read a second answer of its own.
 */
function readConfiguration(): Promise<Configuration> {
  return expectBody((id) =>
    api.GET("/v1/configuration", { headers: correlationHeader(id) }),
  );
}

/** The page's configuration answer, as a reader of the provider gets it. */
export interface ConfigurationRead {
  state: Resource<Configuration>;
  /**
   * Whether the answer is read again after a failed read. `state` keeps the
   * failure while that read runs, so no settled answer turns back into a
   * pending one for a reader that acts on it, and a reader that can wait for
   * the answer, such as sign in, waits.
   */
  retrying: boolean;
}

/** What the provider holds: the answer, and a pause that is newer than it. */
interface HeldConfiguration extends ConfigurationRead {
  /**
   * Whether the API refused a send as paused, and no read that started after
   * that refusal succeeded yet.
   */
  pauseRefused: boolean;
}

interface ConfigurationValue extends ConfigurationRead {
  /** Whether agent messages are paused, by the newest fact that the page has. */
  messagesPaused: boolean;
  /** Read again, only after a failed read and while no read runs. */
  retryFailed: () => void;
  /** Hold a pause that a refused send met, and read the answer again now. */
  reportPause: () => void;
}

const ConfigurationContext = createContext<ConfigurationValue | undefined>(
  undefined,
);

/** Whether two settled answers say the same, so a refresh keeps the first. */
function sameAnswer(
  last: Resource<Configuration>,
  next: Resource<Configuration>,
): boolean {
  return (
    last.status === "ready" &&
    next.status === "ready" &&
    JSON.stringify(last.value) === JSON.stringify(next.value)
  );
}

/**
 * Reads the configuration answer once per page load, beside the session read,
 * so sign in, the viewer, its routes and their waits share one answer that
 * has normally settled before they mount. The answer needs no session, and
 * the API builds it in memory.
 *
 * An open tab reads the answer again, as `tab-refresh.ts` says, so it learns
 * of a new notice or a changed switch without a reload. Such a read never
 * turns a settled answer back into a pending one, and a failed one changes
 * nothing.
 *
 * A failed read stays failed, which every surface treats as off, until a
 * surface that uses the answer mounts: that surface reads it again. The
 * failed state stays while that read runs, so a settled answer never turns
 * back into a pending one, and `retrying` says that the read runs.
 *
 * The provider also holds the one fact of whether agent messages are paused.
 * A send that the API refused as paused is newer than the answer, so agent
 * messages are paused from then on, until the first successful read that
 * started after the refusal says what holds now.
 */
export function ConfigurationProvider({
  children,
  readAnswer = readConfiguration,
  schedule = browserTabSchedule,
}: {
  children: ReactNode;
  /** The read of the answer, which a test replaces. */
  readAnswer?: () => Promise<Configuration>;
  /** The tab's visibility, timers and clock, which a test replaces. */
  schedule?: TabSchedule;
}) {
  const [held, setHeld] = useState<HeldConfiguration>({
    state: { status: "loading" },
    retrying: false,
    pauseRefused: false,
  });
  const reading = useRef(false);
  const failed = useRef(false);
  const readAt = useRef(0);
  const queued = useRef(false);
  const refusals = useRef(0);
  const read = useCallback(
    function run(kind: "page" | "refresh"): void {
      // A refresh asked for while a read runs follows that read, because
      // the answer that runs may predate what asked for it.
      if (reading.current) {
        if (kind === "refresh") queued.current = true;
        return;
      }
      reading.current = true;
      const refusalsBefore = refusals.current;
      if (kind === "page" && failed.current)
        setHeld((last) => ({ ...last, retrying: true }));
      void readAnswer()
        .then(
          (value): Resource<Configuration> => ({ status: "ready", value }),
          (caught: unknown): Resource<Configuration> => ({
            status: "error",
            error: asApiError(caught) ?? unexpectedError(),
          }),
        )
        .then((state) => {
          reading.current = false;
          readAt.current = schedule.now();
          // A refresh that fails keeps the answer that the page has.
          if (kind === "page" || state.status === "ready") {
            failed.current = state.status === "error";
            const newest =
              state.status === "ready" && refusals.current === refusalsBefore;
            setHeld((last) => {
              const same = sameAnswer(last.state, state);
              const pauseRefused = last.pauseRefused && !newest;
              return same &&
                !last.retrying &&
                pauseRefused === last.pauseRefused
                ? last
                : {
                    state: same ? last.state : state,
                    retrying: false,
                    pauseRefused,
                  };
            });
          }
          if (queued.current) {
            queued.current = false;
            run("refresh");
          }
        });
    },
    [readAnswer, schedule],
  );
  useEffect(() => read("page"), [read]);
  const refresh = useCallback(() => read("refresh"), [read]);
  useTabRefresh(refresh, readAt, schedule, configurationRefreshMs);
  const retryFailed = useCallback(() => {
    if (failed.current) read("page");
  }, [read]);
  const reportPause = useCallback(() => {
    refusals.current += 1;
    setHeld((last) => ({ ...last, pauseRefused: true }));
    refresh();
  }, [refresh]);
  const value = useMemo(
    () => ({
      state: held.state,
      retrying: held.retrying,
      messagesPaused: held.pauseRefused || agentMessagesPaused(held.state),
      retryFailed,
      reportPause,
    }),
    [held, retryFailed, reportPause],
  );
  return (
    <ConfigurationContext.Provider value={value}>
      {children}
    </ConfigurationContext.Provider>
  );
}

function useConfigurationValue(): ConfigurationValue {
  const value = useContext(ConfigurationContext);
  if (!value) {
    throw new Error(
      "[app/configuration] the configuration answer was read outside ConfigurationProvider",
    );
  }
  return value;
}

/**
 * Whether agent messages are paused, by the newest fact that the page has.
 * Every line and control that a pause changes reads this one answer.
 */
export function useAgentMessagesPaused(): boolean {
  return useConfigurationValue().messagesPaused;
}

/** Report a send that the API refused because agent messages are paused. */
export function useReportPause(): () => void {
  return useConfigurationValue().reportPause;
}

/**
 * The page's configuration answer, and whether a read after a failed read
 * runs. A surface that mounts after a failed read reads the answer again, as
 * each viewer did when it read the answer itself. It starts that read before
 * the browser paints the surface, so a surface that waits for the read never
 * draws the failure first.
 */
export function useConfigurationRead(): ConfigurationRead {
  const { state, retrying, retryFailed } = useConfigurationValue();
  useLayoutEffect(() => retryFailed(), [retryFailed]);
  return { state, retrying };
}

/**
 * The answer that the page holds, for a surface that reads nothing again
 * after a failed read, such as sign up, which never waits for the answer.
 */
export function useHeldConfiguration(): Resource<Configuration> {
  return useConfigurationValue().state;
}

/**
 * The page's configuration answer for a surface that acts on it, which keeps
 * a failure while a read after it runs.
 */
export function useConfiguration(): Resource<Configuration> {
  return useConfigurationRead().state;
}
