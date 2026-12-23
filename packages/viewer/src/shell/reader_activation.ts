/**
 * Whether the reader acted on the page within the browser's activation
 * window. An action inside a frame also activates the page. Without the
 * activation API, the answer is `undefined`.
 */
export function readerActivation(): boolean | undefined {
  return (globalThis.navigator as Partial<Navigator> | undefined)
    ?.userActivation?.isActive;
}
