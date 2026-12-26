import { useEffect, useRef } from "react";

import {
  MoklyVersionError,
  VERSION_ERROR_MESSAGE,
} from "../catalogue/version_error.js";
import type { ViewerError, ViewerEvents } from "../host/types.js";

export function useSourceFailure({
  callbacks,
  failure,
  invalidMode,
  key,
  retained,
  retry,
}: {
  callbacks: { current: ViewerEvents };
  failure: { cause: unknown } | undefined;
  invalidMode: boolean;
  key: object | undefined;
  retained: boolean;
  retry(): void;
}) {
  const reported = useRef<{
    key: object | undefined;
    cause: unknown;
    invalid: boolean;
  }>(undefined);
  const version =
    failure?.cause instanceof MoklyVersionError ? failure.cause : undefined;
  useEffect(() => {
    if (!failure && !invalidMode) {
      reported.current = undefined;
      return;
    }
    const cause = failure?.cause;
    const last = reported.current;
    if (
      last &&
      last.key === key &&
      last.cause === cause &&
      last.invalid === invalidMode
    )
      return;
    reported.current = { key, cause, invalid: invalidMode };
    const error: ViewerError = invalidMode
      ? {
          code: "selection",
          message: "Remount the viewer to change how selection is managed.",
        }
      : version
        ? {
            code: "version",
            message: VERSION_ERROR_MESSAGE,
            details: version.message,
          }
        : {
            code: "catalogue",
            message: "The catalogue could not be loaded. Try again.",
          };
    callbacks.current.onError?.(error);
    if (!invalidMode)
      callbacks.current.onSourceChange?.({
        kind: "failed",
        error,
        retained,
        retry,
      });
  }, [callbacks, failure, invalidMode, key, retained, retry, version]);
  return version;
}
