import { one } from "./provider-query";

/**
 * The provider values one round trip keeps in its tab: the `state` that the
 * provider returns and the verifier that only the API's callback reads.
 */
export interface FlowRecord {
  state: string;
  codeVerifier: string;
}

/** A validated provider callback, or a local refusal that sends no request. */
export type ProviderCallbackAttempt<Purpose extends string> =
  | {
      status: "valid";
      purpose: Purpose;
      code: string;
      state: string;
      codeVerifier: string;
    }
  | { status: "refused"; purpose: Purpose }
  | { status: "invalid" };

/** The form of every state and verifier that the API issues. */
const credential = /^[0-9a-f]{64}$/;

/** The longest provider code that a callback accepts. */
const longestCode = 1024;

/** Whether a value has the form of a state or a verifier that the API issues. */
export function isFlowCredential(value: string): boolean {
  return credential.test(value);
}

/** This tab's storage, or nothing on a page without one or that refuses it. */
export function flowStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Remove the records under `keys`, and nothing else the tab keeps. */
export function removeFlowRecords(
  storage: Storage,
  keys: readonly string[],
): void {
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // An unavailable browser store is handled as an invalid local flow.
    }
  }
}

/** The record under `key`, when it has the form the API issues. */
export function readFlowRecord(
  storage: Storage,
  key: string,
): FlowRecord | undefined {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return undefined;
  }
  if (raw === null) return undefined;
  try {
    const value = JSON.parse(raw) as Partial<FlowRecord> | null;
    if (
      value === null ||
      typeof value !== "object" ||
      typeof value.state !== "string" ||
      typeof value.codeVerifier !== "string" ||
      !isFlowCredential(value.state) ||
      !isFlowCredential(value.codeVerifier)
    ) {
      return undefined;
    }
    return { state: value.state, codeVerifier: value.codeVerifier };
  } catch {
    return undefined;
  }
}

/**
 * Keep the provider values the API just issued under `key`. A value of another
 * form, or a store that refuses the write, keeps nothing and answers false.
 */
export function writeFlowRecord(
  storage: Storage,
  key: string,
  record: FlowRecord,
): boolean {
  if (!isFlowCredential(record.state) || !isFlowCredential(record.codeVerifier))
    return false;
  try {
    storage.setItem(
      key,
      JSON.stringify({
        state: record.state,
        codeVerifier: record.codeVerifier,
      }),
    );
    return true;
  } catch {
    removeFlowRecords(storage, [key]);
    return false;
  }
}

/**
 * Check one provider return's query, as its landing captured it, against the
 * records the landing just consumed. It needs exactly one well-formed `state`
 * that matches exactly one record. A matching return with a provider `error`
 * or with no `code` is the provider's refusal. A `code` that is duplicate,
 * empty or too long is an invalid flow.
 */
export function matchProviderCallback<Purpose extends string>(
  input: URLSearchParams,
  candidates: readonly { purpose: Purpose; flow: FlowRecord }[],
): ProviderCallbackAttempt<Purpose> {
  const state = one(input, "state");
  if (state === undefined || !isFlowCredential(state)) {
    return { status: "invalid" };
  }
  const matches = candidates.filter(({ flow }) => flow.state === state);
  if (matches.length !== 1) return { status: "invalid" };
  const [{ purpose, flow }] = matches;
  if (input.has("error") || input.getAll("code").length === 0) {
    return { status: "refused", purpose };
  }
  const code = one(input, "code");
  if (code === undefined || code.length > longestCode) {
    return { status: "invalid" };
  }
  return {
    status: "valid",
    purpose,
    code,
    state,
    codeVerifier: flow.codeVerifier,
  };
}
