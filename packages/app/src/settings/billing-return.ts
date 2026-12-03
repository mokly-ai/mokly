import { removeQueryKeys } from "../navigation/query";
import { validateReturnTo } from "../navigation/return-to";
import {
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../navigation/tab-storage";

/**
 * The page beneath the Billing pane, which a Checkout landing returns to. The
 * API builds every Checkout return address, and it names only the pane, so
 * the tab remembers the page the pane was opened over: each time the pane
 * opens over a product page, its record replaces the one before.
 */

/** The tab's one record of the page beneath the Billing pane. */
const recordKey = "mkc:billing-return";

/** How long a record lives: an hour, the life of a stored Checkout request. */
const billingReturnLifeMs = 60 * 60 * 1000;

/** The query keys that are not the page's own: the dialog's and Checkout's. */
const notThePage = new Set(["settings", "settingsProject", "checkout"]);

interface BillingReturn {
  workspaceId: string;
  page: string;
  expiresAt: number;
}

type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The page an address is beneath the dialog: its path, and its query without
 * the dialog's keys and the Checkout landing's. Every other pair is kept byte
 * for byte.
 */
function pageBeneathBilling(pathname: string, search: string): string {
  const query = removeQueryKeys(search, notThePage);
  return query.length > 0 ? `${pathname}?${query}` : pathname;
}

/**
 * The record a stored value describes, or nothing for a value of another
 * shape. The page must be one the application may return a reader to, so a
 * record changed outside the application never leads anywhere else.
 */
function parseRecord(value: unknown): BillingReturn | undefined {
  if (!isFields(value)) return undefined;
  const { workspaceId, page, expiresAt } = value;
  if (
    typeof workspaceId !== "string" ||
    typeof page !== "string" ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt) ||
    validateReturnTo(page) !== page
  ) {
    return undefined;
  }
  return { workspaceId, page, expiresAt };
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
  writeTabRecord(recordKey, {
    workspaceId,
    page: pageBeneathBilling(pathname, search),
    expiresAt: now + billingReturnLifeMs,
  });
}

/**
 * The page that a Checkout landing for one workspace returns to at `now`,
 * used once: a live record for that workspace answers its page and is
 * removed. A record for another workspace stays for that workspace's landing.
 * A record that has lapsed, or that the tab holds in another shape, is
 * removed and answers nothing.
 */
export function takeBillingReturn(
  workspaceId: string,
  now: number,
): string | undefined {
  const record = parseRecord(readTabRecord(recordKey));
  if (record === undefined || now >= record.expiresAt) {
    removeTabRecord(recordKey);
    return undefined;
  }
  if (record.workspaceId !== workspaceId) return undefined;
  removeTabRecord(recordKey);
  return record.page;
}
