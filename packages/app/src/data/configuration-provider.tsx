import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { Configuration } from "../api/types";

import { readConfiguration } from "./auth";
import type { Resource } from "./use-resource";

interface ConfigurationValue {
  state: Resource<Configuration>;
  /** Read again, only after a failed read and while no read runs. */
  retryFailed: () => void;
}

const ConfigurationContext = createContext<ConfigurationValue | undefined>(
  undefined,
);

/**
 * Reads the configuration answer once per page load, beside the session read,
 * so the viewer, its routes and their waits share one answer that has
 * normally settled before the viewer mounts. The answer needs no session, and
 * the API builds it in memory.
 *
 * A failed read stays failed, which every surface treats as off, until a
 * surface that uses the answer mounts: that surface reads it again. The
 * failed state stays while that read runs, so a settled answer never turns
 * back into a pending one.
 */
export function ConfigurationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Resource<Configuration>>({
    status: "loading",
  });
  const reading = useRef(false);
  const failed = useRef(false);
  const read = useCallback(() => {
    if (reading.current) return;
    reading.current = true;
    readConfiguration()
      .then(
        (value) => {
          failed.current = false;
          setState({ status: "ready", value });
        },
        (caught: unknown) => {
          failed.current = true;
          setState({
            status: "error",
            error: asApiError(caught) ?? unexpectedError(),
          });
        },
      )
      .finally(() => {
        reading.current = false;
      });
  }, []);
  useEffect(() => read(), [read]);
  const retryFailed = useCallback(() => {
    if (failed.current) read();
  }, [read]);
  const value = useMemo(() => ({ state, retryFailed }), [state, retryFailed]);
  return (
    <ConfigurationContext.Provider value={value}>
      {children}
    </ConfigurationContext.Provider>
  );
}

/**
 * The page's configuration answer. A surface that mounts after a failed read
 * reads it again, as each viewer did when it read the answer itself.
 */
export function useConfiguration(): Resource<Configuration> {
  const value = useContext(ConfigurationContext);
  if (!value) {
    throw new Error(
      "[app/configuration] useConfiguration used outside ConfigurationProvider",
    );
  }
  const { state, retryFailed } = value;
  useEffect(() => retryFailed(), [retryFailed]);
  return state;
}
