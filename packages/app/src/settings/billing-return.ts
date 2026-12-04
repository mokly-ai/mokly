import { removeQueryKeys } from "../navigation/query";
import { validateReturnTo } from "../navigation/return-to";
import {
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../navigation/tab-storage";

import type { SurfaceId } from "./panes";
import { carrySettings, paneQuery, splitDialogQuery } from "./routes";

/**
 * The page beneath the Billing pane, which a Checkout landing returns to. The
 * API builds every Checkout return address, and it names only the pane, so
 * the tab remembers the page the pane was opened over: each time the pane
 * opens over a product page, its record replaces the one before. The
 * dialog's own keys, such as the project that gives the pane its workspace,
 * are kept beside the page, because they address the dialog, not the page.
 */

/** The tab's one record of the page beneath the Billing pane. */
const recordKey = "mkc:billing-return";

/** How long a record lives: an hour, the life of a stored Checkout request. */
const billingReturnLifeMs = 60 * 60 * 1000;

/** The Checkout landing's key, which is never the page's own. */
const checkoutKeys = new Set(["checkout"]);

/** Where a Checkout landing returns: the page and the dialog over it. */
export interface BillingReturn {
  /** The page's path, and its own query without `checkout`. */
  page: string;
  /** The dialog's pairs of the recorded address, such as its project. */
  dialog: string;
}

/** The record as the tab keeps it: whose landing it is for, and until when. */
interface StoredReturn extends BillingReturn {
  workspaceId: string;
  expiresAt: number;
}

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether the application may return a reader to an address as it is. */
function returnable(address: string): boolean {
  return validateReturnTo(address) === address;
}

/**
 * The page an address is beneath the dialog, and the dialog over it: the
 * path with the page's own query without the Checkout landing's key, and
 * the dialog's pairs. Every pair is kept byte for byte.
 */
function returnOf(pathname: string, search: string): BillingReturn {
  const { page: query, dialog } = splitDialogQuery(search);
  const own = removeQueryKeys(query, checkoutKeys);
  return { page: own.length > 0 ? `${pathname}?${own}` : pathname, dialog };
}

/**
 * The record a stored value describes, or nothing for a value of another
 * shape. The page, and the page with the dialog's keys back on it, must each
 * be an address the application may return a reader to, so a record changed
 * outside the application never leads anywhere else.
 */
function parseRecord(value: unknown): StoredReturn | undefined {
  if (!isFields(value)) return undefined;
  const { workspaceId, page, dialog, expiresAt } = value;
  if (
    typeof workspaceId !== "string" ||
    typeof page !== "string" ||
    typeof dialog !== "string" ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt) ||
    !returnable(page) ||
    !returnable(carrySettings(page, dialog))
  ) {
    return undefined;
  }
  return { workspaceId, page, dialog, expiresAt };
}

/**
 * Record the page beneath the Billing pane for the pane's workspace, at `now`
 * in milliseconds since the epoch, in place of any earlier record.
 */
export function recordBillingReturn(
  workspaceId: string,
  pathname: string,
  search: string,
  now: number,
): void {
  const record: StoredReturn = {
    workspaceId,
    ...returnOf(pathname, search),
    expiresAt: now + billingReturnLifeMs,
  };
  writeTabRecord(recordKey, record);
}

/**
 * Where a Checkout landing for one workspace returns at `now`, used once: a
 * live record for that workspace answers its page and dialog and is removed.
 * A record for another workspace stays for that workspace's landing. A
 * record that has lapsed, or that the tab holds in another shape, is removed
 * and answers nothing.
 */
export function takeBillingReturn(
  workspaceId: string,
  now: number,
): BillingReturn | undefined {
  const record = parseRecord(readTabRecord(recordKey));
  if (record === undefined || now >= record.expiresAt) {
    removeTabRecord(recordKey);
    return undefined;
  }
  if (record.workspaceId !== workspaceId) return undefined;
  removeTabRecord(recordKey);
  return { page: record.page, dialog: record.dialog };
}

/**
 * The address a wide Checkout landing reopens the dialog at: the recorded
 * page with the dialog's recorded keys back on it, so the pane reads the
 * workspace whose Checkout ended, then the landing's pane and query.
 */
export function reopenAddress(
  recorded: BillingReturn,
  pane: SurfaceId,
  search: string,
): string {
  return paneQuery(carrySettings(recorded.page, recorded.dialog), pane, search);
}
