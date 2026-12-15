import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress, undoAddress } from "../navigation/address";
import { settingsPath } from "../navigation/paths";
import { routedEntryId } from "../navigation/traversal";

import { openingRecord, visitOpening } from "./billing-return";
import type { OpeningRecord, RecordedPage } from "./billing-return";
import {
  checkoutPage,
  checkoutRecord,
  endCheckoutReturn,
} from "./checkout-record";
import type { CheckoutRecord, LandingWorkspace } from "./checkout-record";
import type { SurfaceId } from "./panes";
import { landingOf } from "./panes/billing-stripe";
import type { Landing } from "./panes/billing-stripe";
import type { SettingsScope } from "./scope";

/** The page that the bar goes back to, in place of the settings index. */
export interface WayBack {
  /** The page's title, which names the way back. */
  title: string;
  /** The page's address. */
  page: string;
  /** Go back to the page. */
  go: () => void;
}

/** What one visit of a durable settings route knows about Billing's pages. */
export interface BillingVisit {
  /** The Checkout landing the route opened with, if any. */
  landing: Landing | undefined;
  /** The page that landing returns to, from its Checkout record. */
  landingPage: RecordedPage | undefined;
  /** Where the full-screen route's bar goes back to, if not the index. */
  wayBack: WayBack | undefined;
  /** The page this visit of the pane was opened over, now, if any. */
  openedOver: () => RecordedPage | undefined;
  /** End the Checkout return of a workspace for the visit's account. */
  endReturn: (workspaceId: string) => void;
}

/**
 * The records of one account that the visit arrived with, which stay the
 * same for the whole visit of that account.
 */
interface Arrival {
  userId: string;
  opening: OpeningRecord | undefined;
  checkout: CheckoutRecord | undefined;
}

/**
 * The workspace the route's landing is for: the one its scope read, and
 * while the scope is read, the one its address names. A scope that gives no
 * workspace gives the landing none.
 */
function landingWorkspace(
  scope: Resource<SettingsScope>,
  workspaceSlug: string | undefined,
): LandingWorkspace | undefined {
  if (scope.status === "ready") {
    const workspace = scope.value.workspace;
    return workspace ? { id: workspace.id } : undefined;
  }
  return workspaceSlug ? { slug: workspaceSlug } : undefined;
}

/**
 * The visit of the Billing route that a reader is on, and where it returns.
 *
 * A Checkout landing returns through the Checkout record it arrived with, for
 * its workspace, to the page that record holds; its bar goes back there while
 * the confirmation waits. Any other visit came from a page only when the
 * dialog handed it over from that page, which the opening record says by its
 * history entry: its bar then goes back to that page, and a Checkout started
 * there returns to it. Every other visit, such as one from the settings index
 * or a typed address, keeps the way back to the index. A way back names its
 * page by the title the page's control gave, so a page without one keeps the
 * index too.
 *
 * The records are the signed-in account's, so the visit reads them once the
 * session names `userId`, and until then it has no page: the bar keeps the
 * way back to the index while the session is read. They are read once for
 * that account, so the bar stays the same while the route reads its scope
 * and while it leaves. Another account that the session names later reads
 * its own.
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
  const [arrival, setArrival] = useState<Arrival | undefined>(undefined);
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
  const lands = landingWorkspace(scope, workspaceSlug);
  const landingPage =
    landing === undefined || lands === undefined
      ? undefined
      : checkoutPage(current?.checkout, lands);
  const opening =
    current === undefined || landing !== undefined || !workspaceSlug
      ? undefined
      : visitOpening(current.opening, {
          entry: routedEntryId(),
          pathname,
          route: settingsPath({ pane: "billing", workspaceSlug }),
        });
  const latest = useRef(opening);
  latest.current = opening;
  const openedOver = useCallback(() => latest.current, []);
  const account = current?.userId;
  const endReturn = useCallback(
    (workspaceId: string) => {
      if (account !== undefined) {
        endCheckoutReturn(account, workspaceId, Date.now());
      }
    },
    [account],
  );

  const returning = landing === undefined ? opening : landingPage;
  const ends = current?.checkout?.workspaceId;
  const wayBack =
    returning?.title === undefined
      ? undefined
      : {
          title: returning.title,
          page: returning.page,
          // A landing returns to its page in place of itself, and its return
          // ends there. A visit the dialog handed over undoes the entry the
          // page's control pushed, when this document pushed it.
          go: () => {
            if (landing === undefined && undoAddress()) return;
            if (landing !== undefined && ends !== undefined) endReturn(ends);
            replaceAddress(router, returning.page);
          },
        };
  return { landing, landingPage, wayBack, openedOver, endReturn };
}
