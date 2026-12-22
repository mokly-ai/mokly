import type { TabStripState } from "./window.js";

/** The calls that the tab strip page makes to the shell. */
export interface TabStripBridge {
  onState(listener: (state: TabStripState) => void): void;
  select(id: number): void;
  close(id: number): void;
  open(): void;
}

/** The strip preload exposes the bridge to the strip page under this name. */
declare global {
  interface Window {
    moklyTabStrip?: TabStripBridge;
  }
}
