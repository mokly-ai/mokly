import {
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../navigation/tab-storage";

import {
  billingRecordLifeMs,
  isFields,
  parseRecordedPage,
} from "./billing-return";
import type { RecordedPage } from "./billing-return";

/**
 * The tab's record of one Checkout, which its landing returns through. The
 * Billing pane makes it in the same step as it sends the reader to Checkout,
 * with the page that this visit of the pane was opened over, or with no page
 * for a visit opened over none, such as one from the compact settings index.
 * A later Checkout's record replaces it, and a landing never makes one. A
 * landing for the record's workspace keeps it until its return ends, so a
 * reload or a change of width during the confirmation keeps the page.
 */

/** The tab's one Checkout record. */
const checkoutKey = "mkc:billing-checkout";

/** The workspace a Checkout is for: its id, and the slug its landing names. */
export interface CheckoutWorkspace {
  id: string;
  slug: string;
}

/** One Checkout's record: whose it is, where it returns, and until when. */
export interface CheckoutRecord {
  workspaceId: string;
  workspaceSlug: string;
  /** The page this visit of the pane was opened over, if it was. */
  openedOver?: RecordedPage;
  expiresAt: number;
}

/** The record a stored value describes, lapsed or live. */
function parseCheckout(value: unknown): CheckoutRecord | undefined {
  if (!isFields(value)) return undefined;
  const { workspaceId, workspaceSlug, openedOver, expiresAt } = value;
  const page = isFields(openedOver) ? parseRecordedPage(openedOver) : undefined;
  if (
    typeof workspaceId !== "string" ||
    typeof workspaceSlug !== "string" ||
    (openedOver !== null && page === undefined) ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt)
  ) {
    return undefined;
  }
  return page === undefined
    ? { workspaceId, workspaceSlug, expiresAt }
    : { workspaceId, workspaceSlug, openedOver: page, expiresAt };
}

/**
 * Record one Checkout of a workspace at `now`, in milliseconds since the
 * epoch, with the page its visit of the pane was opened over, in place of
 * any earlier Checkout's record.
 */
export function recordCheckout(
  workspace: CheckoutWorkspace,
  openedOver: RecordedPage | undefined,
  now: number,
): void {
  writeTabRecord(checkoutKey, {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    openedOver:
      openedOver === undefined
        ? null
        : {
            page: openedOver.page,
            dialog: openedOver.dialog,
            title: openedOver.title,
          },
    expiresAt: now + billingRecordLifeMs,
  });
}

/** The tab's Checkout record while it lives at `now`. Reading keeps it. */
export function checkoutRecord(now: number): CheckoutRecord | undefined {
  const record = parseCheckout(readTabRecord(checkoutKey));
  return record !== undefined && now < record.expiresAt ? record : undefined;
}

/**
 * The workspace a Checkout landing is for: its id once the landing has read
 * it, and before that the slug its address names.
 */
export type LandingWorkspace = { id: string } | { slug: string };

/**
 * The page a Checkout landing returns to, from the record it arrived with:
 * the record's page when the landing is for the record's workspace. A landing
 * for another workspace, or a Checkout whose visit was opened over no page,
 * returns nowhere.
 */
export function checkoutPage(
  record: CheckoutRecord | undefined,
  landing: LandingWorkspace,
): RecordedPage | undefined {
  if (record === undefined) return undefined;
  const ours =
    "id" in landing
      ? record.workspaceId === landing.id
      : record.workspaceSlug === landing.slug;
  return ours ? record.openedOver : undefined;
}

/**
 * End the Checkout return of one workspace, so no later landing returns
 * through its record. The record of another workspace's Checkout stays for
 * that workspace's landing, and a record the tab holds in another shape goes.
 */
export function endCheckoutReturn(workspaceId: string): void {
  const record = parseCheckout(readTabRecord(checkoutKey));
  if (record !== undefined && record.workspaceId !== workspaceId) return;
  removeTabRecord(checkoutKey);
}
