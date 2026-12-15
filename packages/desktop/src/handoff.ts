import { DESKTOP_ORIGIN } from "./origin.js";

export const DESKTOP_REDIRECT = "mokly://auth/desktop/callback";
export const DESKTOP_LANDING = "/auth/desktop/callback";
export const oauthCodeForm = /^[0-9a-f]{64}$/;

/** A return on the exact registered address, with one code or OAuth error. */
export function readHandoff(address: string) {
  const prefix = DESKTOP_REDIRECT + "?";
  if (
    !address.startsWith(prefix) ||
    /[^!-~]/.test(address) ||
    address.includes("#")
  )
    return;
  const query = address.slice(prefix.length);
  const code = query.slice("code=".length);
  if (query.startsWith("code=") && oauthCodeForm.test(code))
    return { query, code };

  const fields = query.split("&");
  if (
    fields.length > 2 ||
    fields.some((field) => !/^(error|error_description)=[^&]+$/.test(field))
  )
    return;
  try {
    for (const field of fields) {
      const value = decodeURIComponent(
        field.slice(field.indexOf("=") + 1).replaceAll("+", " "),
      );
      if (!/^[\x20-\x21\x23-\x5b\x5d-\x7e]+$/.test(value)) return;
    }
  } catch {
    return;
  }
  const params = new URLSearchParams(query);
  if (params.getAll("error").length === 1) return { query };
}

export interface HandoffWindow {
  load(url: string): Promise<unknown>;
  focus(): void;
  /** Forget the pages before the landing, the blank reset page included. */
  clearHistory(): void;
}

export interface HandoffExchange {
  started(code: string): (() => void) | undefined;
}

interface PendingHandoff {
  phase: "reset" | "loading" | "landing";
  code?: string;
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
    await window.load("about:blank");
    attempt.phase = "loading";
    await window.load(`${DESKTOP_ORIGIN}${callback}`);
    // Back must not return to the blank reset page or to the signed-out pages.
    window.clearHistory();
  };
  return {
    receive(address: string): boolean {
      if (pending) return false;
      const result = readHandoff(address);
      if (!result || (result.code && received.has(result.code))) return false;
      const window = dependencies.window();
      if (result.code) received.add(result.code);
      const callback = DESKTOP_LANDING + "?" + result.query;
      const attempt: PendingHandoff = {
        phase: "reset",
        code: result.code,
      };
      pending = attempt;
      window.focus();
      void load(window, callback, attempt).catch((error) => {
        if (pending === attempt) pending = undefined;
        dependencies.warn(error);
      });
      return true;
    },
    started(code: string): (() => void) | undefined {
      const attempt = pending;
      if (attempt?.phase !== "landing" || attempt.code !== code) return;
      return () => {
        if (pending === attempt) pending = undefined;
      };
    },
    /** The renderer clears the query and stays on the landing during exchange. */
    navigated(address: string): void {
      if (pending?.phase === "reset" || address === "about:blank") return;
      try {
        const landing = new URL(address).pathname === DESKTOP_LANDING;
        if (pending?.phase === "loading") {
          if (landing) pending.phase = "landing";
        } else if (!landing) pending = undefined;
      } catch {
        /* An invalid address cannot finish an exchange. */
      }
    },
  };
}
