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
}

const ConfigurationContext = createContext<ConfigurationValue | undefined>(
  undefined,
);

/**
 * Reads the configuration answer once per page load, beside the session read,
 * so sign in, the viewer, its routes and their waits share one answer that
 * has normally settled before they mount. The answer needs no session, and
 * the API builds it in memory.
 *
 * A failed read stays failed, which every surface treats as off, until a
 * surface that uses the answer mounts: that surface reads it again. The
 * failed state stays while that read runs, so a settled answer never turns
 * back into a pending one, and `retrying` says that the read runs.
 */
export function ConfigurationProvider({ children }: { children: ReactNode }) {
  const [held, setHeld] = useState<ConfigurationRead>({
    state: { status: "loading" },
    retrying: false,
  });
  const reading = useRef(false);
  const failed = useRef(false);
  const read = useCallback(() => {
    if (reading.current) return;
    reading.current = true;
    if (failed.current) setHeld((last) => ({ ...last, retrying: true }));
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
        failed.current = state.status === "error";
        setHeld({ state, retrying: false });
      });
  }, []);
  useEffect(() => read(), [read]);
  const retryFailed = useCallback(() => {
    if (failed.current) read();
  }, [read]);
  const value = useMemo(() => ({ ...held, retryFailed }), [held, retryFailed]);
  return (
    <ConfigurationContext.Provider value={value}>
      {children}
    </ConfigurationContext.Provider>
  );
}

/**
 * The page's configuration answer, and whether a read after a failed read
 * runs. A surface that mounts after a failed read reads the answer again, as
 * each viewer did when it read the answer itself. It starts that read before
 * the browser paints the surface, so a surface that waits for the read never
 * draws the failure first.
 */
export function useConfigurationRead(): ConfigurationRead {
  const value = useContext(ConfigurationContext);
  if (!value) {
    throw new Error(
      "[app/configuration] the configuration answer was read outside ConfigurationProvider",
    );
  }
  const { state, retrying, retryFailed } = value;
  useLayoutEffect(() => retryFailed(), [retryFailed]);
  return { state, retrying };
}

/**
 * The page's configuration answer for a surface that acts on it, which keeps
 * a failure while a read after it runs.
 */
export function useConfiguration(): Resource<Configuration> {
  return useConfigurationRead().state;
}
