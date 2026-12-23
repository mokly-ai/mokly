import type { Viewport } from "@mokly/mokly";

import { NoticeBar } from "../notice-bar";

import { StandalonePage } from "./standalone-page";

/**
 * The branch's ready viewer under the operator's notice: the bar stands at
 * the top of the window, above the viewer's own bar, and the viewer takes the
 * bar's height off its own, so the bar covers nothing.
 */
export function ViewerNoticeScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <NoticeBar />
      <StandalonePage
        viewport={viewport}
        state="default"
        screen="app/viewer/branch/notice"
      />
    </>
  );
}
