import type { ReactNode } from "react";

import { writeFailure } from "../../components/write-failure";
import { threadCopy } from "../threads/copy";

import type { ThreadOpening } from "./open-thread";

/**
 * The palette's list around the open of a reference: a refused open stands
 * over the list, and a running one is said to a screen reader.
 */
export function OpeningFrame({
  opening,
  children,
}: {
  opening: ThreadOpening;
  children: ReactNode;
}) {
  return writeFailure(
    opening.cause,
    opening.error,
    <div className="fo-panel-stack">
      <span className="fo-sr-only" role="status">
        {opening.opening !== undefined && threadCopy.opening}
      </span>
      {children}
    </div>,
  );
}
