import { takeCallbackInput } from "./callback-input";
import { one } from "./provider-query";

/** What this document's code page arrived with, once the page has read it. */
let arrived: { code: string | undefined } | undefined;

/**
 * The one-use code that the code page's document arrived with. The entry took
 * it off the address before the router started; the first read keeps it in
 * memory for every later render of this document, so a repeated or discarded
 * render shows the same code. An address without exactly one code has none.
 */
export function arrivedOAuthCode(): string | undefined {
  arrived ??= { code: one(takeCallbackInput("oauth-code"), "code") };
  return arrived.code;
}
