/**
 * The compact layout's entry bar of `@mokly/ui/entry-bar`, whose element the
 * shell root keeps, so that the sheet pan places marks below it. In the
 * compact layout it holds the host's `statusEnd` content, which the section's
 * head holds on a wide canvas, where the bar hides.
 */

import type { ComponentProps } from "react";

import { EntryBar } from "@mokly/ui/entry-bar";

import { useCanvasLayout } from "./canvas_layout.js";
import { useShellRoot } from "./root_context.js";
import { useStatusEnd } from "./status_end.js";

export function ShellEntryBar(
  props: Omit<ComponentProps<typeof EntryBar>, "ref" | "slot" | "slotRef">,
) {
  const statusEnd = useStatusEnd();
  const compact = !useCanvasLayout();
  return (
    <EntryBar
      {...props}
      {...(compact ? statusEnd : {})}
      ref={useShellRoot()?.elements.entryBar}
    />
  );
}
