import type { Viewport } from "@mokly/mokly";

import type { NoticeColor } from "../../../fixtures/operator-notices";
import { NoticeBar } from "../notice-bar";

import { StandalonePage } from "./standalone-page";

/**
 * The branch's ready viewer under the operator's notice: the bar stands at
 * the top of the window, above the viewer's own bar, and the viewer takes the
 * bar's height off its own, so the bar covers nothing.
 */
function NoticePage({
  viewport,
  color,
  screen,
}: {
  viewport: Viewport;
  color: NoticeColor;
  screen: string;
}) {
  return (
    <>
      <NoticeBar color={color} />
      <StandalonePage viewport={viewport} state="default" screen={screen} />
    </>
  );
}

/** The neutral notice, in the inverted ink of the scheme. */
export function ViewerNoticeScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NoticePage
      viewport={viewport}
      color="neutral"
      screen="app/viewer/branch/notice"
    />
  );
}

/** The blue notice. */
export function ViewerNoticeBlueScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NoticePage
      viewport={viewport}
      color="blue"
      screen="app/viewer/branch/notice/blue"
    />
  );
}

/** The green notice. */
export function ViewerNoticeGreenScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NoticePage
      viewport={viewport}
      color="green"
      screen="app/viewer/branch/notice/green"
    />
  );
}

/** The amber notice. */
export function ViewerNoticeAmberScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NoticePage
      viewport={viewport}
      color="amber"
      screen="app/viewer/branch/notice/amber"
    />
  );
}

/** The red notice, which the reader cannot close. */
export function ViewerNoticeRedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NoticePage
      viewport={viewport}
      color="red"
      screen="app/viewer/branch/notice/red"
    />
  );
}
