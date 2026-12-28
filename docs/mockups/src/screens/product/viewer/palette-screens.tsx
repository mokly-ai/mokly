import type { ReactElement } from "react";

import type { Viewport } from "@mokly/mokly";

import type { PaletteTab } from "../../../fixtures/command-palette";

import { PaletteTabScreen } from "./palette-screen";
import type { PaletteState } from "./palette-screen";

/** One drawing of the palette: one tab in one situation, in each view. */
type PaletteScreenComponent = (props: { viewport: Viewport }) => ReactElement;

/**
 * The screen component of one tab in one situation. Each drawing of the
 * palette is its own screen, so each gets its own component, which draws
 * `PaletteTabScreen` with its tab and its situation. All, Threads and Screens
 * also draw a search, and History an older commit and a project's uploads.
 * Actions reads nothing, so it draws no wait and no failure.
 */
function paletteScreen(
  tab: PaletteTab,
  state: PaletteState,
): PaletteScreenComponent {
  return function PaletteDrawing({ viewport }: { viewport: Viewport }) {
    return <PaletteTabScreen tab={tab} state={state} viewport={viewport} />;
  };
}

export const PaletteAllScreen = paletteScreen("all", "default");
export const PaletteAllEmptyScreen = paletteScreen("all", "empty");
export const PaletteAllLoadingScreen = paletteScreen("all", "loading");
export const PaletteAllErrorScreen = paletteScreen("all", "error");
export const PaletteAllSearchScreen = paletteScreen("all", "search");

export const PaletteThreadsScreen = paletteScreen("threads", "default");
export const PaletteThreadsEmptyScreen = paletteScreen("threads", "empty");
export const PaletteThreadsLoadingScreen = paletteScreen("threads", "loading");
export const PaletteThreadsErrorScreen = paletteScreen("threads", "error");
export const PaletteThreadsSearchScreen = paletteScreen("threads", "search");

export const PaletteNoBranchesScreen = paletteScreen("threads", "no-branches");

export const PaletteHistoryScreen = paletteScreen("history", "default");
export const PaletteHistoryEmptyScreen = paletteScreen("history", "empty");
export const PaletteHistoryLoadingScreen = paletteScreen("history", "loading");
export const PaletteHistoryErrorScreen = paletteScreen("history", "error");
export const PaletteHistoryOlderScreen = paletteScreen("history", "older");
export const PaletteHistoryUploadsScreen = paletteScreen("history", "uploads");

export const PaletteScreensScreen = paletteScreen("screens", "default");
export const PaletteScreensEmptyScreen = paletteScreen("screens", "empty");
export const PaletteScreensLoadingScreen = paletteScreen("screens", "loading");
export const PaletteScreensErrorScreen = paletteScreen("screens", "error");
export const PaletteScreensSearchScreen = paletteScreen("screens", "search");

export const PaletteActionsScreen = paletteScreen("actions", "default");
export const PaletteActionsEmptyScreen = paletteScreen("actions", "empty");
