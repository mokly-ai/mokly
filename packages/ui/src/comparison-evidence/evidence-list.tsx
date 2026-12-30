/**
 * A list of the comparison evidence: the changed files, the stylesheets that
 * were examined and excluded, or the selectors of an outcome.
 */

import type { ReactNode } from "react";

import { PlainList } from "../plain-list/plain-list.js";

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
  return <PlainList className={LIST_CLASS[kind]}>{children}</PlainList>;
}
