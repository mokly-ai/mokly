/**
 * The compact layout's entry bar of `@mokly/ui/entry-bar`, whose element the
 * shell root keeps, so that the sheet pan places marks below it.
 */

import type { ComponentProps } from "react";

import { EntryBar } from "@mokly/ui/entry-bar";

import { useShellRoot } from "./root_context.js";

export function ShellEntryBar(
  props: Omit<ComponentProps<typeof EntryBar>, "ref">,
) {
  return <EntryBar {...props} ref={useShellRoot()?.elements.entryBar} />;
}
