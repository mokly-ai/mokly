import type { GoogleConnection } from "../api/types";

import {
  flowStorage,
  matchProviderCallback,
  readFlowRecord,
  removeFlowRecords,
  writeFlowRecord,
} from "./provider-flow";
import type { ProviderCallbackAttempt } from "./provider-flow";

/**
 * The tab-scoped key of the one Google round trip, sign-in. It is apart from
 * the GitHub records, and neither provider reads or replaces the other's.
 */
export const googleFlowKey = "mkc:google-flow:sign-in";

/** A validated Google sign-in return, or a local refusal with no request. */
export type GoogleCallbackAttempt = ProviderCallbackAttempt<"sign-in">;

/**
 * Replace the tab's Google trip with the provider values the API just issued.
 * A caller only leaves for Google after this returns true.
 */
export function storeGoogleFlow(connection: GoogleConnection): boolean {
  const storage = flowStorage();
  if (storage === undefined) return false;
  removeFlowRecords(storage, [googleFlowKey]);
  return writeFlowRecord(storage, googleFlowKey, connection);
}

/**
 * Consume one Google return's query, as the landing captured it, and the tab's
 * Google record. The record goes whatever the input is, so a reload cannot
 * replay it. Invalid or duplicate input never reaches the API.
 */
export function consumeGoogleCallback(
  input: URLSearchParams,
): GoogleCallbackAttempt {
  const storage = flowStorage();
  if (storage === undefined) return { status: "invalid" };
  const flow = readFlowRecord(storage, googleFlowKey);
  removeFlowRecords(storage, [googleFlowKey]);
  return matchProviderCallback(
    input,
    flow === undefined ? [] : [{ purpose: "sign-in", flow }],
  );
}
