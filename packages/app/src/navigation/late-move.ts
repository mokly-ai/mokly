import { useCallback, useLayoutEffect, useRef } from "react";

/** Make a move while its owner is shown, and say whether it was made. */
export type LateMove = (move: () => void) => boolean;

/**
 * How the viewer follows a write's answer to another page of the application,
 * such as the branch that a start made. The answer can come after the reader
 * left, so the move is made only while the component that calls this hook is
 * mounted. `useLeavePage` holds the same rule for a move to another site.
 *
 * The application renders one route at a time, and the router mounts the
 * viewer screen again for another branch or page and on the way back to it.
 * A change of the selection, the panel or `settings` writes the address
 * outside the router and keeps the screen mounted, so the move is still made.
 * What a move hands to the next page belongs inside `move`, so an answer that
 * moves nobody leaves nothing behind.
 */
export function useLateMove(): LateMove {
  const shown = useRef(false);
  // A layout cleanup runs in the commit that takes the component away, so no
  // answer comes between the two.
  useLayoutEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  return useCallback((move) => {
    if (shown.current) move();
    return shown.current;
  }, []);
}
