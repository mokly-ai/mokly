/**
 * The shell's top bar. This container reads the store, and
 * `@mokly/ui/top-bar` renders the bar. The end control is the standalone
 * Appearance control. An embedded root has no end control because the canvas
 * shows both preview schemes at once. A view that shows one scheme keeps its
 * own preview scheme control in the entry's head, such as a document's Dark
 * preview control. An embedded root passes the containers of its host's
 * top-bar slots, which the bar places in its columns. The bar has no menu:
 * the dock of the compact layout opens the catalogue's sheet. It has no
 * search: the catalogue's column holds it.
 */

import { useMemo } from "react";

import { TopBar as TopBarView, type TopBarHost } from "@mokly/ui/top-bar";

import { AppearanceSelect, type AppearanceState } from "./appearance.js";
import { useShellStore } from "./store_context.js";

/** The shared 48px header of both deliveries. */
export function TopBar(props: {
  appearance?: AppearanceState;
  host?: TopBarHost;
}) {
  const { embedded } = useShellStore().context;
  const { host } = props;
  const ready = props.appearance?.ready ?? false;
  const theme = props.appearance?.theme ?? "auto";
  const onChange = props.appearance?.onChange;
  return useMemo(
    () => (
      <TopBarView
        end={
          embedded ? null : (
            <AppearanceSelect ready={ready} theme={theme} onChange={onChange} />
          )
        }
        host={host}
      />
    ),
    [embedded, host, onChange, ready, theme],
  );
}
