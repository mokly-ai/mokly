import type { ReactNode } from "react";

import { AppLink } from "./app-link";

/**
 * The link exception of the Write failure rule: the cause of a refused write
 * that the same request cannot pass, as one line announced as an alert
 * directly above the control, whose first words link to the way on. It has no
 * reference, because the link is the way on, and the control beneath keeps
 * its own label.
 *
 * It is the same element as the fragment of `write-failure.tsx`, with the
 * control in the same place, so a cause that changes between the two keeps
 * the control's node and the reader's focus.
 */
export function linkCause(input: {
  /** The linked words at the line's start. */
  link: string;
  /** The rest of the line. */
  after: string;
  href: string;
  /** Takes the address's place, for a way on that starts a write first. */
  onPress?: () => void;
  /** The control that made the refused write. */
  control: ReactNode;
}): ReactNode {
  return (
    <div className="fo-write-failure">
      <p className="fo-copy" role="alert">
        <AppLink href={input.href} onPress={input.onPress}>
          {input.link}
        </AppLink>
        {input.after}
      </p>
      {input.control}
    </div>
  );
}
