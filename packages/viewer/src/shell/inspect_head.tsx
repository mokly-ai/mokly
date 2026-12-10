/**
 * The entry's head: the routed entry's title, its `Component` tag, its
 * change status and its description, then its Details rows from
 * `inspect_head_rows.tsx`. The index gives the title, the status and its
 * Details rows at once. The description and related docs wait for every
 * route detail. This container reads the catalogue and the route's delivery.
 * `@mokly/ui/inspect-panel` draws the head.
 */

import type { ReactNode } from "react";

import { InspectHead } from "@mokly/ui/inspect-panel";

import type { ShellCatalogueRoutedEntry } from "../catalogue/scoped_types.js";

import type { Catalogue } from "./catalogue.js";
import { useRouteDelivery } from "./data_context.js";
import type { DetailDelivery } from "./data_requests.js";
import { targetHead } from "./head.js";
import { EntryDetailRows } from "./inspect_head_rows.js";
import { useRetryFocus } from "./retry_focus.js";
import type { ChangedView } from "./view_marks.js";

/**
 * The state of the head's text while the route's details have not all
 * arrived. A replaced catalogue brings new details, so the text keeps
 * waiting, as the stage does. A route without details, such as a removed
 * entry that the shell cannot request, has no state: its head shows no line.
 */
function pendingText(
  delivery: DetailDelivery | undefined,
): "failed" | "loading" | undefined {
  if (delivery === undefined || delivery.status === "ready") return undefined;
  return delivery.status === "failed" ? "failed" : "loading";
}

/**
 * The Browse tab's head of the routed entry.
 * `aside` holds what the head adds at its end, such as an embedded root's
 * Dark preview control of a document.
 */
export function EntryInspectHead({
  aside,
  catalogue,
  changedViews,
  entry,
  status,
}: {
  aside?: ReactNode;
  catalogue: Catalogue;
  changedViews?: readonly ChangedView[] | undefined;
  entry: ShellCatalogueRoutedEntry;
  /** The change status beside the title, such as a `ChangeStatus`. */
  status?: ReactNode;
}) {
  const head = targetHead(catalogue, { kind: "entry", entry });
  const delivery = useRouteDelivery();
  // After Try again, focus moves to the waiting line, then to the text.
  const focus = useRetryFocus();
  const pending = pendingText(delivery);
  const text =
    !pending && entry.details.status === "ready"
      ? entry.details.value
      : undefined;
  return (
    <InspectHead
      component={entry.kind === "component"}
      contentRef={focus.content}
      description={text?.description}
      focusRef={focus.status}
      onRetry={
        delivery?.status === "failed" ? focus.retry(delivery.retry) : undefined
      }
      pending={pending}
      status={status}
      title={head.title}
    >
      <EntryDetailRows
        catalogue={catalogue}
        changedViews={changedViews}
        crumbs={head.crumbs}
        entry={entry}
        relatedDocs={text?.relatedDocs ?? []}
      />
      {aside}
    </InspectHead>
  );
}
