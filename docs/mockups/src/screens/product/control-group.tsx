import type { ReactNode } from "react";

/**
 * A row of controls whose labels say an action, such as "Change", but not
 * what it acts on. The row is a group named by the visible words beside it,
 * the element with the id `wordsId`, so a reader who reaches a control by Tab
 * hears those words first.
 */
export function ControlGroup({
  wordsId,
  children,
}: {
  wordsId: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-labelledby={wordsId}>
      {children}
    </div>
  );
}
