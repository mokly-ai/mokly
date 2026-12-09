import { registerHooks } from "node:module";

import type { ReactElement } from "react";

import { ApiError } from "../../api/errors";
import { draw } from "../server-render";

/**
 * Server rendering for the operator screens' logic tests. On top of
 * `server-render.ts`, which answers each read from `resource-doubles.ts` and
 * takes each press, this resolves the session to `session-doubles.tsx`, so a
 * screen renders for a signed-in reader whom `reader.operator` makes an
 * operator or not. A server render measures no window, so the screens draw
 * their compact layer, whose frame renders in place. Times are read in UTC.
 */
process.env.TZ = "UTC";

const doubles = new URL("./session-doubles.tsx", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context);
    return context.parentURL !== doubles &&
      resolved.url.endsWith("/src/session/context.tsx")
      ? { url: doubles, shortCircuit: true }
      : resolved;
  },
});

/** Render one screen at one address of the app. */
export function drawAt(address: string, screen: ReactElement) {
  const url = new URL(address, "https://app.example.test");
  const location = {
    protocol: url.protocol,
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
  };
  return draw({ location }, screen);
}

/** A refusal the API answers with, carrying its request reference. */
export function refusal(
  reason: "not-found" | "validation-failed" | "unavailable",
): ApiError {
  const statuses = { "not-found": 404, "validation-failed": 400 } as const;
  return new ApiError({
    code:
      reason === "not-found"
        ? "not-found"
        : reason === "validation-failed"
          ? "invalid-argument"
          : "unavailable",
    reason,
    message: "Refused.",
    requestId: "req_operator_" + reason,
    status: reason === "unavailable" ? 503 : statuses[reason],
  });
}

/** The visible texts of a render, tags removed and spacing collapsed. */
export function texts(html: string): string {
  return html
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ")
    .trim();
}

/** Every link of a render, as its address and its text. */
export function links(html: string): [string, string][] {
  return [
    ...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g),
  ].map((match) => [match[1], texts(match[2])]);
}
