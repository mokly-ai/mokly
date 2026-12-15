/**
 * A list of the comparison evidence: the changed files, the stylesheets that
 * were examined and excluded, or the selectors of an outcome. The rule of
 * every evidence list removes the markers, and Safari exposes a list without
 * markers as a group, so each evidence list states its list role.
 */

import type { ReactNode } from "react";

/** The class of each evidence list, whose rule sets the list's own layout. */
const LIST_CLASS = {
  excluded: "mbk-evidence-excluded",
  files: "mbk-evidence-files",
  selectors: "mbk-evidence-selectors",
} as const;

/** An evidence list of the given kind, with its items as its children. */
export function EvidenceList({
  children,
  kind,
}: {
  /** The items of the list, each an `li` element. */
  children: ReactNode;
  kind: keyof typeof LIST_CLASS;
}) {
  return (
    <ul
      className={`mbk-evidence-list ${LIST_CLASS[kind]} mbk-reset`}
      role="list"
    >
      {children}
    </ul>
  );
}
