import { useRouter } from "expo-router";
import { useCallback, useState } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress, undoAddress } from "../navigation/address";
import { settingsPath } from "../navigation/paths";
import { routedEntryId } from "../navigation/traversal";

import { openingRecord, visitOpening } from "./billing-return";
import type { OpeningRecord, RecordedPage, VisitPlace } from "./billing-return";
import {
  checkoutPage,
  checkoutRecord,
  endCheckoutReturn,
} from "./checkout-record";
import type { CheckoutRecord } from "./checkout-record";
import { availablePanes, resolvePane } from "./panes";
import type { SurfaceId } from "./panes";
import { landingOf } from "./panes/billing-stripe";
import type { Landing } from "./panes/billing-stripe";
import type { SettingsScope } from "./scope";

/**
 * What one visit of a durable settings route knows about Billing's pages, and
 * its one return: the page, and the ways to go there.
 */
export interface BillingVisit {
  /** The Checkout landing the route opened with, if any. */
  landing: Landing | undefined;
  /**
   * The page the visit came from, or that its landing returns to, once the
   * session and the scope say that the reader has Billing access there.
   */
  page: RecordedPage | undefined;
  /**
   * Undo the entry that the page's control pushed, when this document pushed
   * it and the visit is the one that the dialog handed over. It is a step back
   * that takes nothing from the record, so it needs no access read. Answers
   * whether there was an entry to undo. `then` runs once the page shows.
   */
  undo: (then?: () => void) => boolean;
  /** Go back to the page, or answer that the visit has none to go to. */
  goBack: () => boolean;
  /** End the Checkout return of a workspace for the visit's account. */
  endReturn: (workspaceId: string) => void;
}

/** The records of one account that a visit arrived with. */
export interface BillingRecords {
  opening: OpeningRecord | undefined;
  checkout: CheckoutRecord | undefined;
}

/**
 * The one decision of which saved page a visit of the Billing route has. A
 * Checkout landing has the page of its Checkout record. Any other visit has
 * the page of the opening record, when the dialog handed the route over from
 * that page. A page has its title when its control gave one.
 *
 * A saved page serves only a reader whom the read scope gives Billing in the
 * record's workspace, because its title and its address can name a private
 * project. So there is no page while the scope is read or after that read
 * failed, nor for a reader whose access ended since the record was made.
 */
export function visitPage(
  { opening, checkout }: BillingRecords,
  landing: Landing | undefined,
  scope: Resource<SettingsScope>,
  at: VisitPlace,
): RecordedPage | undefined {
  const workspace =
    scope.status === "ready" ? scope.value.workspace : undefined;
  if (!workspace) return undefined;
  const panes = availablePanes({
    workspace: true,
    project: false,
    role: workspace.role,
  });
  if (resolvePane("billing", panes) !== "billing") return undefined;
  if (landing !== undefined) return checkoutPage(checkout, workspace);
  const opened = visitOpening(opening, at);
  return opened?.workspaceId === workspace.id ? opened : undefined;
}

/**
 * The visit of the Billing route that a reader is on, and where it returns.
 *
 * `visitPage` decides the visit's one saved page, which the bar, a Checkout
 * started here, the automatic return and the wide hand-over all take. The bar
 * of a Checkout landing goes back there while the confirmation waits. A visit
 * without a page, such as one from the settings index or a typed address,
 * keeps the way back to the index. A way back names its page by the title the
 * page's control gave, so on the bar a page without one keeps the index too.
 * Close and the rail of the wide route's wait take the same return. Before
 * `visitPage` gives the page, that is only the step back to it.
 *
 * The records are the signed-in account's, and the visit reads them once for
 * the account that the session names, so a record that is made while the route
 * leaves changes nothing. Until the session and then the scope are read, the
 * bar keeps the way back to the index. Another account that the session names
 * later reads its own.
 */
export function useBillingVisit({
  requested,
  workspaceSlug,
  scope,
  pathname,
  search,
  userId,
}: {
  requested: SurfaceId;
  workspaceSlug: string | undefined;
  scope: Resource<SettingsScope>;
  pathname: string;
  search: string;
  /** The signed-in account, once the session read names it. */
  userId: string | undefined;
}): BillingVisit {
  const router = useRouter();
  const [landing] = useState(() =>
    requested === "billing" ? landingOf(search) : undefined,
  );
  const [arrival, setArrival] = useState<
    (BillingRecords & { userId: string }) | undefined
  >(undefined);
  const reads = requested === "billing" && userId !== undefined;
  if (reads && arrival?.userId !== userId) {
    const now = Date.now();
    setArrival({
      userId,
      opening: openingRecord(userId, now),
      checkout: checkoutRecord(userId, now),
    });
  }
  const current = reads && arrival?.userId === userId ? arrival : undefined;
  const at = workspaceSlug
    ? {
        entry: routedEntryId(),
        pathname,
        route: settingsPath({ pane: "billing", workspaceSlug }),
      }
    : undefined;
  const page = current && at && visitPage(current, landing, scope, at);
  const handedOver =
    landing === undefined &&
    at !== undefined &&
    visitOpening(current?.opening, at) !== undefined;
  const account = current?.userId;
  const endReturn = useCallback(
    (workspaceId: string) => {
      if (account !== undefined) {
        endCheckoutReturn(account, workspaceId, Date.now());
      }
    },
    [account],
  );

  // The page's control pushed the entry over the page's own, so both have the
  // router's one ID. A step to any other entry shows another page.
  const undo = (then?: () => void) =>
    handedOver &&
    undoAddress(
      then &&
        (() => {
          if (routedEntryId() === at.entry) then();
        }),
    );
  // A landing returns to its page in place of itself, and its return ends
  // there.
  const ends = current?.checkout?.workspaceId;
  const goBack = () => {
    if (undo()) return true;
    if (page === undefined) return false;
    if (landing !== undefined && ends !== undefined) endReturn(ends);
    replaceAddress(router, page.page);
    return true;
  };
  return { landing, page, undo, goBack, endReturn };
}
