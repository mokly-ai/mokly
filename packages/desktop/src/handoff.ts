import { DESKTOP_ORIGIN } from "./origin.js";

/** Accept the exact grant address, with no URL normalization or extra fields. */
export function handoffToken(address: string): string | undefined {
  return /^mokly:\/\/auth\/desktop\/callback#grant=([0-9a-f]{64})$/.exec(
    address,
  )?.[1];
}

export interface HandoffWindow {
  load(url: string): Promise<unknown>;
  focus(): void;
  /** Forget the pages before the landing, the blank reset page included. */
  clearHistory(): void;
}

export interface HandoffExchange {
  started(requestId: number): void;
  settled(requestId: number): void;
}

interface PendingHandoff {
  phase: "reset" | "loading" | "landing";
  landing: string;
  requestId?: number;
}

/** Keep repeated presses inert and keep a running exchange in its document. */
export function createHandoff(dependencies: {
  window(): HandoffWindow;
  warn(error: unknown): void;
}) {
  const received = new Set<string>();
  let pending: PendingHandoff | undefined;
  const load = async (
    window: HandoffWindow,
    callback: string,
    attempt: PendingHandoff,
  ) => {
    // A fragment-only load reuses the old landing and cannot capture a new credential.
    await window.load("about:blank");
    attempt.phase = "loading";
    await window.load(`${DESKTOP_ORIGIN}${callback}`);
    // Back must not return to the blank reset page or to the signed-out pages.
    window.clearHistory();
  };
  return {
    receive(address: string): boolean {
      if (!handoffToken(address) || received.has(address) || pending)
        return false;
      const window = dependencies.window();
      received.add(address);
      const callback = address.replace("mokly://auth", "/auth");
      const attempt: PendingHandoff = {
        phase: "reset",
        landing: callback.split("#")[0],
      };
      pending = attempt;
      window.focus();
      void load(window, callback, attempt).catch((error) => {
        if (pending === attempt) pending = undefined;
        dependencies.warn(error);
      });
      return true;
    },
    started(requestId: number): void {
      if (pending?.phase === "landing") pending.requestId = requestId;
    },
    settled(requestId: number): void {
      if (pending?.phase === "landing" && pending.requestId === requestId)
        pending = undefined;
    },
    /** The renderer clears the fragment immediately, but remains on the landing until settled. */
    navigated(address: string): void {
      if (pending?.phase === "reset" || address === "about:blank") return;
      try {
        const landing = new URL(address).pathname === pending?.landing;
        if (pending?.phase === "loading") {
          if (landing) pending.phase = "landing";
        } else if (!landing) pending = undefined;
      } catch {
        /* An invalid address cannot finish an exchange. */
      }
    },
  };
}

/** A CORS preflight cannot release the guard while its POST is still pending. */
export function exchangeObserver(
  settled: (requestId: number) => void,
): (request: { method: string; id: number }) => void {
  return ({ method, id }) => {
    if (method === "POST") settled(id);
  };
}
