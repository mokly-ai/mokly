/** A scroll to an element beside an element pick or an element highlight. */

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import type { elementHost } from "./frame_element_host_fixture.js";
import { pageMount, settle } from "./frame_element_page_fixture.js";
import { settled } from "./frame_inspection_fixture.js";

export type Owner = "pick" | "highlight";
export type Viewport = "desktop" | "mobile";
export const OWNERS: readonly Owner[] = ["pick", "highlight"];
/** The one error of a scroll whose frame has no element details. */
export const ERROR = {
  code: "frame",
  message: "This element is unavailable in the current view.",
};

/** A page whose lists fail once `lists.fail` says so. */
export function failingPage() {
  const { mounted, page } = pageMount();
  const lists = { fail: false };
  mounted.listElements = async () => {
    if (lists.fail) throw new FrameError("limit");
    return page.layers;
  };
  return { lists, mounted, page };
}

export type Host = Pick<
  Awaited<ReturnType<typeof elementHost>>,
  "element" | "handle" | "mobileElement"
>;

/** Start a scroll in the frame of `viewport`, and read how it settles. */
export async function startScroll(host: Host, viewport: Viewport) {
  let call!: Promise<void>;
  await act(async () => {
    call = host
      .handle()
      .scrollToElement(
        viewport === "desktop" ? host.element : host.mobileElement,
      );
    call.catch(() => undefined);
  });
  await settle();
  return () =>
    settled(call).then(
      (value) => value ?? "resolved",
      (error: { code?: unknown }) => error.code,
    );
}
