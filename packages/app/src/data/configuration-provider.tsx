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

import { browserSchedule } from "./agent-reader";
import { useConfigurationRefresh } from "./configuration-refresh";
import type { ConfigurationSchedule } from "./configuration-refresh";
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

interface ConfigurationValue extends ConfigurationRead {
  /** Read again, only after a failed read and while no read runs. */
  retryFailed: () => void;
  /** Read again now, as a refresh: a failed read changes nothing. */
  refresh: () => void;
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

/** The browser tab's visibility, timers and clock. */
const browserConfigurationSchedule: ConfigurationSchedule = {
  ...browserSchedule,
  now: () => Date.now(),
};

/**
 * Reads the configuration answer once per page load, beside the session read,
 * so sign in, the viewer, its routes and their waits share one answer that
 * has normally settled before they mount. The answer needs no session, and
 * the API builds it in memory.
 *
 * An open tab reads the answer again, as `configuration-refresh.ts` says, so
 * it learns of a new notice or a changed switch without a reload. Such a read
 * never turns a settled answer back into a pending one, and a failed one
 * changes nothing.
 *
 * A failed read stays failed, which every surface treats as off, until a
 * surface that uses the answer mounts: that surface reads it again. The
 * failed state stays while that read runs, so a settled answer never turns
 * back into a pending one, and `retrying` says that the read runs.
 */
export function ConfigurationProvider({
  children,
  schedule = browserConfigurationSchedule,
}: {
  children: ReactNode;
  /** The tab's visibility, timers and clock, which a test replaces. */
  schedule?: ConfigurationSchedule;
}) {
  const [held, setHeld] = useState<ConfigurationRead>({
    state: { status: "loading" },
    retrying: false,
  });
  const reading = useRef(false);
  const failed = useRef(false);
  const readAt = useRef(0);
  const queued = useRef(false);
  const read = useCallback(
    function run(kind: "page" | "refresh"): void {
      // A refresh asked for while a read runs follows that read, because
      // the answer that runs may predate what asked for it.
      if (reading.current) {
        if (kind === "refresh") queued.current = true;
        return;
      }
      reading.current = true;
      if (kind === "page" && failed.current)
        setHeld((last) => ({ ...last, retrying: true }));
      void readConfiguration()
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
            setHeld((last) =>
              sameAnswer(last.state, state) && !last.retrying
                ? last
                : { state, retrying: false },
            );
          }
          if (queued.current) {
            queued.current = false;
            run("refresh");
          }
        });
    },
    [schedule],
  );
  useEffect(() => read("page"), [read]);
  const refresh = useCallback(() => read("refresh"), [read]);
  useConfigurationRefresh(refresh, readAt, schedule);
  const retryFailed = useCallback(() => {
    if (failed.current) read("page");
  }, [read]);
  const value = useMemo(
    () => ({ ...held, retryFailed, refresh }),
    [held, retryFailed, refresh],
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
 * Read the answer again now, for a surface whose write the API refused for a
 * switch that the page's answer does not show yet.
 */
export function useConfigurationRefreshNow(): () => void {
  return useConfigurationValue().refresh;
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
